// lister: spot → ladder → Rule 1 + guards → createProduct → ENS subname → HCS (PRD §6.1, §6.3).
import { CONFIG } from "@/config";
import { assetById, ASSETS, type AssetConfig } from "@/config/assets";
import { agentHederaWallet, waitTx } from "@/lib/chain";
import { ladder, yearsFromDays, yearsFromSecs } from "@/lib/pricing";
import { rule1, observationGuard } from "@/lib/risk";
import { toPrice8 } from "@/lib/units";
import { assetIdOf, productIdOf, vaultAbi, vaultAddress } from "@/lib/vault";
import { logDecision } from "@/lib/hcs";
import { assetSpot } from "@/lib/sources/spot";
import { publishProduct, setLiveList } from "@/lib/ens";
import { listProducts, invalidateProducts } from "@/lib/products";
import { riskSnapshot } from "./risk";

const feedWord = (a: AssetConfig): `0x${string}` =>
  a.source.kind === "pyth" ? a.source.feedId : a.source.kind === "chainlink" ? (`0x${a.source.feed.slice(2).toLowerCase().padStart(64, "0")}`) : `0x${"0".repeat(64)}`;

const ymd = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10).replaceAll("-", "");

export function slugFor(a: AssetConfig, expiryTs: number, tenor: { days?: number; secs?: number }, departure?: string) {
  if (a.class === "fare") return `${a.id.replace("fare-", "")}-${departure!.replaceAll("-", "")}-${tenor.days}d`;
  if (tenor.secs) return `${a.id}-${Math.round(tenor.secs / 60)}m-${expiryTs}`;
  return `${a.id}-${tenor.days}d-${ymd(expiryTs)}`;
}

export type ListRequest = { assetId: string; tenorDays?: number; demoSecs?: number; departureDate?: string; proposedBy?: "lister" | "llm" };

export async function listProduct(req: ListRequest): Promise<{ ok: boolean; reason?: string; productId?: string; slug?: string; tx?: string }> {
  const a = assetById(req.assetId);
  const demo = !!req.demoSecs;
  const now = Math.floor(Date.now() / 1000);
  let expiryTs: number;
  if (demo) expiryTs = now + req.demoSecs!;
  else if (a.class === "fare") {
    if (!req.departureDate) return { ok: false, reason: "fare product needs a departure date" };
    const tenor = req.tenorDays ?? a.tenorsDays.at(-1)!;
    expiryTs = now + tenor * 86_400;
    const dep = Date.parse(req.departureDate + "T00:00:00Z") / 1000;
    if (dep <= expiryTs) return refuse(a, "departure is before the lock would expire", req);
  } else expiryTs = now + (req.tenorDays ?? a.tenorsDays[0]) * 86_400;

  const cap = demo ? a.demoCap ?? a.cap : a.cap;
  const T = demo ? yearsFromSecs(req.demoSecs!) : yearsFromDays(req.tenorDays ?? a.tenorsDays[0]);
  const slug = slugFor(a, expiryTs, demo ? { secs: req.demoSecs } : { days: req.tenorDays ?? a.tenorsDays[0] }, req.departureDate);

  let obs;
  try {
    obs = await assetSpot(a.id, req.departureDate);
  } catch (e) {
    return refuse(a, `price source unavailable: ${(e as Error).message}`, req);
  }
  const g = observationGuard({ price: obs.price, conf: obs.conf, publishTime: obs.publishTime, expiryTs: obs.publishTime }, CONFIG.maxConfPct, CONFIG.maxLagSecs);
  if (!g.ok) return refuse(a, `spot rejected: ${g.reason}`, req);
  if (obs.cost) {
    const { recordCost } = await import("./ledger");
    await recordCost("fare-data", obs.cost.amount, `fare query ${JSON.stringify(obs.query)}`, obs.evidence);
  }

  const risk = await riskSnapshot();
  if (risk.lowTreasury && !demo) return refuse(a, `treasury below floor (${risk.free.toFixed(2)} < ${CONFIG.treasuryFloor}): not listing new products`, req);
  const L = ladder({ direction: a.direction, S: obs.price, sigma: a.sigma, T, notional: 100, cap, n: a.rungCount, loadBps: risk.loadBps });
  const band = rule1(L.premiumPct, demo);
  if (!band.ok) return refuse(a, `Rule 1: ${band.reason}`, req, { premiumPct: L.premiumPct, spot: obs.price });

  const productId = productIdOf(slug);
  const strikes = L.rungs.map((r) => toPrice8(Number(r.strike.toFixed(8))));
  const wallet = agentHederaWallet();
  let tx: string;
  try {
    tx = await wallet.writeContract({
      address: vaultAddress(), abi: vaultAbi, functionName: "createProduct",
      args: [productId, assetIdOf(a.id), a.direction === "up" ? 0 : 1, { pyth: 0, attested: 1, chainlink: 2 }[a.source.kind],
        feedWord(a), BigInt(expiryTs), strikes, Math.round(cap * 10_000), demo],
    });
    await waitTx(tx as `0x${string}`);
  } catch (e) {
    return refuse(a, `createProduct failed: ${(e as Error).message.slice(0, 160)}`, req);
  }

  await logDecision({
    kind: "list", productId, tx,
    inputs: { asset: a.id, spot: obs.price, sigma: a.sigma, T: Number(T.toFixed(6)), cap, n: a.rungCount, proposedBy: req.proposedBy ?? "lister", query: obs.query },
    decision: { slug, expiryTs, premiumPct: Number((L.premiumPct * 100).toFixed(3)), demo, strikes: L.rungs.map((r) => Number(r.strike.toPrecision(8))) },
    evidence: obs.evidence,
    why: `${a.label}${demo ? " [DEMO]" : ""}: ${(L.premiumPct * 100).toFixed(2)}% ${demo ? "(demo-flagged, exempt from 0.5–4% band)" : "is inside the 0.5–4% band"}`,
  });

  // ENS: expiring subname + records, then refresh the live list
  if (process.env.ENS_LOCKS_REGISTRY) {
    try {
      const { name, txs } = await publishProduct(slug, expiryTs, {
        "latch.asset": a.id, "latch.direction": a.direction, "latch.expiry": String(expiryTs), "latch.cap": String(cap),
        "latch.sigma": String(a.sigma), "latch.strikes": L.rungs.map((r) => r.strike.toPrecision(8)).join(","),
        "latch.source": a.source.kind === "pyth" ? `pyth:${a.source.feedId}` : a.source.kind === "chainlink" ? `chainlink:${a.source.feed}` : `attested:${a.source.adapter}`,
        "latch.evidence": obs.evidence ?? "", "latch.productId": productId, "latch.status": "open",
        "latch.label": a.label, "latch.demo": String(demo), "latch.spot": String(obs.price), "latch.vault": vaultAddress(),
      });
      await refreshLiveList([slug]);
      console.log(`[ens] ${name} ${txs.join(" ")}`);
    } catch (e) {
      console.error("[ens] publish failed:", (e as Error).message.slice(0, 200));
    }
  }
  invalidateProducts();
  return { ok: true, productId, slug, tx };
}

async function refuse(a: AssetConfig, reason: string, req: ListRequest, extra: Record<string, unknown> = {}) {
  await logDecision({ kind: "refuse", inputs: { asset: a.id, ...req, ...extra }, why: `not listing ${a.label}: ${reason}` });
  return { ok: false, reason };
}

export async function refreshLiveList(add: string[] = []) {
  const live = await listProducts({ fresh: true });
  const slugs = [...new Set([...live.filter((p) => p.discoveredVia === "ens").map((p) => p.slug), ...add])];
  await setLiveList(slugs);
}

const refusedAt = new Map<string, number>();

/** Each cycle: keep one live product per (asset, tenor) for Pyth assets. Fares are listed on demand. */
export async function listerCycle() {
  const live = await listProducts({ fresh: true });
  for (const a of ASSETS) {
    if (a.class !== "fx") continue; // fares are listed from a real observation; the HBAR demo on demand
    for (const days of a.tenorsDays) {
      const has = live.some((p) => p.asset.id === a.id && !p.demo && Math.abs(p.expiryTs - Date.now() / 1000 - days * 86_400) < days * 86_400 * 0.5);
      const key = `${a.id}:${days}`;
      if (has || (refusedAt.get(key) ?? 0) > Date.now() - 6 * 3600_000) continue;
      const r = await listProduct({ assetId: a.id, tenorDays: days });
      if (!r.ok) refusedAt.set(key, Date.now());
    }
  }
}
