// quoter: deterministic premium + EIP-712 signature (PRD §6.1). The LLM never reaches this code with a price.
import { randomBytes } from "node:crypto";
import type { Hex } from "viem";
import { CONFIG } from "@/config";
import { agentAccount } from "@/lib/chain";
import { ladder, yearsFromSecs, type Ladder } from "@/lib/pricing";
import { toUnits } from "@/lib/units";
import { quoteTypes, vaultDomain } from "@/lib/vault";
import { getProduct, type ProductView } from "@/lib/products";
import { assetSpot, dateOf } from "@/lib/sources/spot";
import { referenceUsd } from "@/lib/sources/adapters/fx-coinbase";
import { logDecision } from "@/lib/hcs";
import { observationGuard } from "@/lib/risk";
import { riskSnapshot, checkCapacity, requiresApproval, requestApproval, approvals } from "./risk";

export type SignedQuote = {
  productId: Hex; notional: string; premium: string; validUntil: string; nonce: string; signature: Hex;
  human: { notional: number; premium: number; premiumPct: number; maxPayout: number; loadBps: number; spot: number; rungNotional: number; strikes: number[] };
};

export type QuoteResult =
  | { status: "ok"; quote: SignedQuote; ladder: Ladder }
  | { status: "pending-approval"; requestId: string }
  | { status: "refused"; reason: string };

export async function spotFor(p: ProductView) {
  return assetSpot(p.asset.id, dateOf(p.expiryTs));
}

export async function priceLock(p: ProductView, notional: number, loadBps: number) {
  const obs = await spotFor(p);
  const T = yearsFromSecs(Math.max(0, p.expiryTs - Date.now() / 1000));
  // price the on-chain strikes at current spot: rung notional × digital(spot, K)
  const n = p.strikes.length;
  const base = ladder({ direction: p.direction, S: obs.price, sigma: p.sigma, T, notional, cap: p.cap, n, loadBps });
  const rungNotional = (notional * p.cap) / n;
  const { digital } = await import("@/lib/pricing");
  const rungs = p.strikes.map((K) => { const d = digital(p.direction, obs.price, K, p.sigma, T); return { strike: K, digital: d, cost: rungNotional * d }; });
  const fair = rungs.reduce((a, r) => a + r.cost, 0);
  const loaded = fair * (1 + loadBps / 10_000);
  const premium = loaded * 1.02;
  return { obs, ladder: { ...base, rungs, fair, loaded, premium, premiumPct: premium / notional } as Ladder };
}

export async function quote(productIdOrSlug: string, notional: number, opts: { buyer?: string; requestId?: string; channel?: string } = {}): Promise<QuoteResult> {
  const p = await getProduct(productIdOrSlug);
  const refuse = async (reason: string, inputs: Record<string, unknown> = {}) => {
    await logDecision({ kind: "refuse", productId: p?.productId ?? productIdOrSlug, inputs: { notional, channel: opts.channel, ...inputs }, why: `quote refused: ${reason}` });
    return { status: "refused" as const, reason };
  };
  if (!p) return refuse("unknown product");
  if (p.settled || p.expiryTs <= Date.now() / 1000 + 30) return refuse("product expired or settled");
  if (!(notional >= p.asset.minNotional && notional <= Math.max(p.asset.maxNotional, CONFIG.humanApprovalAbove * 5)))
    return refuse(`notional ${notional} outside [${p.asset.minNotional}, ${p.asset.maxNotional}]`);

  if (requiresApproval(notional)) {
    const list = await approvals();
    const req = opts.requestId ? list.find((r) => r.requestId === opts.requestId) : undefined;
    if (!req) return { status: "pending-approval", requestId: await requestApproval(p.productId, notional, opts.buyer) };
    if (req.status === "pending") return { status: "pending-approval", requestId: req.requestId };
    if (req.status === "denied") return refuse("operator denied approval");
    if (req.notional !== notional || req.productId !== p.productId) return refuse("approval does not match request");
  }

  const risk = await riskSnapshot();
  if (risk.paused) return refuse("vault paused");
  const cap = checkCapacity(risk, notional * p.cap);
  if (!cap.ok) return refuse(cap.reason, { reserved: risk.reserved, free: risk.free });

  let priced;
  try { priced = await priceLock(p, notional, risk.loadBps); } catch (e) { return refuse(`price source: ${(e as Error).message}`); }
  const { obs, ladder: L } = priced;
  const g = observationGuard({ price: obs.price, conf: obs.conf, publishTime: obs.publishTime, expiryTs: obs.publishTime }, CONFIG.maxConfPct, CONFIG.maxLagSecs);
  if (!g.ok) return refuse(`spot print rejected: ${g.reason}`, { spot: obs.price, conf: obs.conf });
  if (p.sourceKind === "pyth" && Date.now() / 1000 - obs.publishTime > 120) return refuse(`stale spot (${Math.round(Date.now() / 1000 - obs.publishTime)}s old)`);
  if (p.asset.source.kind === "chainlink") {
    // the oracle updates on deviation: refuse to sell while it lags the market, or buyers could front-run it
    let ref: number;
    try { ref = await referenceUsd(p.asset.source.pair); } catch (e) { return refuse(`no reference price: ${(e as Error).message}`); }
    const gap = Math.abs(ref - obs.price) / obs.price;
    if (gap > CONFIG.maxOracleGap) return refuse(`Chainlink lags the market by ${(gap * 100).toFixed(2)}% (limit ${CONFIG.maxOracleGap * 100}%)`, { oracle: obs.price, reference: ref });
  }
  if (L.premiumPct > CONFIG.maxPremiumPct) return refuse(`premium ${(L.premiumPct * 100).toFixed(2)}% > max ${CONFIG.maxPremiumPct * 100}%`);

  const premium = Math.max(L.premium, 0.01);
  const validUntil = BigInt(Math.floor(Date.now() / 1000) + CONFIG.quoteTtlSecs);
  const nonce = BigInt("0x" + randomBytes(16).toString("hex"));
  const msg = { productId: p.productId, notional: toUnits(notional), premium: toUnits(Number(premium.toFixed(6))), validUntil, nonce };
  const signature = await agentAccount().signTypedData({ domain: vaultDomain(), types: quoteTypes, primaryType: "Quote", message: msg });

  await logDecision({
    kind: "quote", productId: p.productId,
    inputs: { notional, spot: obs.price, sigma: p.sigma, loadBps: risk.loadBps, util: Number(risk.utilisation.toFixed(4)), channel: opts.channel },
    decision: { premium: Number(premium.toFixed(4)), pct: Number((L.premiumPct * 100).toFixed(3)), validUntil: Number(validUntil) },
    why: `${p.label}: ${(L.premiumPct * 100).toFixed(2)}% at load ${risk.loadBps}bps (utilisation ${(risk.utilisation * 100).toFixed(1)}%)`,
  });

  return {
    status: "ok",
    ladder: L,
    quote: {
      productId: p.productId, notional: msg.notional.toString(), premium: msg.premium.toString(), validUntil: validUntil.toString(), nonce: nonce.toString(), signature,
      human: { notional, premium: Number(premium.toFixed(6)), premiumPct: L.premiumPct, maxPayout: notional * p.cap, loadBps: risk.loadBps, spot: obs.price, rungNotional: L.rungNotional, strikes: p.strikes },
    },
  };
}
