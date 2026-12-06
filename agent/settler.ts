// settler: at expiry, fetch the observation, apply §8.5 guards, settle on-chain, then release/pay positions.
import type { Hex } from "viem";
import { CONFIG } from "@/config";
import { agentAccount, agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { observationGuard } from "@/lib/risk";
import { payout as calcPayout } from "@/lib/pricing";
import { toPrice8, tinybarToWeibar } from "@/lib/units";
import { observationTypes, readPositions, vaultAbi, vaultAddress, vaultDomain } from "@/lib/vault";
import { logDecision } from "@/lib/hcs";
import { pythAtByFeed } from "@/lib/sources";
import { firstRoundAfter } from "@/lib/sources/chainlink";
import { assetById } from "@/config/assets";
import { attestedSource, verifyArchived, readArchived } from "@/lib/sources/attested";
import { listProducts, invalidateProducts, type ProductView } from "@/lib/products";
import { setTexts } from "@/lib/ens";
import { refreshLiveList } from "./lister";

const firstFail = new Map<string, number>();
const waiting = new Set<string>();
const lastRefuseLog = new Map<string, number>();
const CLAIM_GRACE_SECS = Number(process.env.CLAIM_GRACE_SECS ?? "300");

async function refuse(p: ProductView, reason: string, inputs: Record<string, unknown>) {
  const first = firstFail.get(p.productId) ?? Date.now();
  firstFail.set(p.productId, first);
  const alert = Date.now() - first > 10 * 60_000;
  if ((lastRefuseLog.get(p.productId) ?? 0) > Date.now() - 55_000) return;
  lastRefuseLog.set(p.productId, Date.now());
  await logDecision({ kind: "refuse", productId: p.productId, inputs, why: `${alert ? "ALERT (>10 min) " : ""}not settling ${p.slug}: ${reason}; retry in 60s` });
}

export async function settleProduct(p: ProductView): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  if (p.settled || now < p.expiryTs) return false; // never before expiry
  const wallet = agentHederaWallet();

  if (p.sourceKind === "chainlink") {
    const src = assetById(p.asset.id).source;
    if (src.kind !== "chainlink") return false;
    try {
      const r = await firstRoundAfter(src.feed, p.expiryTs);
      if (!r) { if (!waiting.has(p.productId)) { waiting.add(p.productId); await refuse(p, "waiting for the first Chainlink update after expiry", {}); } return false; }
      const tx = await wallet.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "settleChainlink", args: [p.productId, r.roundId] });
      await waitTx(tx);
      const rungs = p.strikes.filter((k) => (p.direction === "up" ? r.price > k : r.price < k)).length;
      await logDecision({ kind: "settle", productId: p.productId, tx, inputs: { price: r.price, roundId: r.roundId.toString(), publishTime: r.publishTime, expiryTs: p.expiryTs, source: "chainlink" }, decision: { rungsPaid: rungs, of: p.strikes.length }, why: `${p.slug} settled from Chainlink at ${r.price.toPrecision(6)}, ${r.publishTime - p.expiryTs}s after expiry (${rungs}/${p.strikes.length} rungs pay)` });
    } catch (e) { await refuse(p, `chainlink settlement failed: ${(e as Error).message.slice(0, 160)}`, {}); return false; }
  } else if (p.sourceKind === "pyth") {
    let obs;
    try { obs = await pythAtByFeed(p.pythFeedId, p.expiryTs); } catch (e) { await refuse(p, `hermes: ${(e as Error).message}`, {}); return false; }
    const g = observationGuard({ ...obs, expiryTs: p.expiryTs }, CONFIG.maxConfPct, CONFIG.maxLagSecs);
    if (!g.ok) { await refuse(p, g.reason, { price: obs.price, conf: obs.conf, publishTime: obs.publishTime }); return false; }
    try {
      const updateData = obs.updateData!;
      const fee = await hederaPublic.readContract({ address: CONFIG.pyth, abi: [{ type: "function", name: "getUpdateFee", stateMutability: "view", inputs: [{ type: "bytes[]" }], outputs: [{ type: "uint256" }] }] as const, functionName: "getUpdateFee", args: [updateData] });
      const tx = await wallet.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "settlePyth", args: [p.productId, updateData], value: tinybarToWeibar(fee) + tinybarToWeibar(1n) });
      await waitTx(tx);
      const rungs = p.strikes.filter((k) => (p.direction === "up" ? obs.price > k : obs.price < k)).length;
      await logDecision({
        kind: "settle", productId: p.productId, tx,
        inputs: { price: obs.price, conf: obs.conf, publishTime: obs.publishTime, expiryTs: p.expiryTs, source: "pyth" },
        decision: { rungsPaid: rungs, of: p.strikes.length },
        why: `${p.slug} settled from Pyth at ${obs.price.toPrecision(6)} (${rungs}/${p.strikes.length} rungs pay, ${p.direction})`,
      });
    } catch (e) { await refuse(p, `settlePyth tx failed: ${(e as Error).message.slice(0, 160)}`, {}); return false; }
  } else {
    let obs;
    try { obs = await attestedSource(new Date(p.expiryTs * 1000).toISOString().slice(0, 10)).getSettlement(p.asset.id, p.expiryTs); } catch (e) { await refuse(p, (e as Error).message, {}); return false; }
    const g = observationGuard({ ...obs, expiryTs: p.expiryTs }, CONFIG.maxConfPct, CONFIG.maxLagSecs);
    if (!g.ok) { await refuse(p, g.reason, { price: obs.price, publishTime: obs.publishTime }); return false; }
    const v = verifyArchived(p.asset.id, obs.publishTime, obs.evidence!);
    if (!v.ok || Math.abs((v.price ?? 0) - obs.price) > 1e-9) { await refuse(p, `evidence check: ${v.reason ?? "price mismatch"}`, { evidence: obs.evidence }); return false; }
    const evidenceHash = ("0x" + obs.evidence!.replace("sha256:", "")) as Hex;
    const price8 = toPrice8(obs.price);
    const sig = await agentAccount().signTypedData({ domain: vaultDomain(), types: observationTypes, primaryType: "Observation", message: { productId: p.productId, price: price8, publishTime: BigInt(obs.publishTime), evidenceHash } });
    try {
      const tx = await wallet.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "settleAttested", args: [p.productId, price8, BigInt(obs.publishTime), evidenceHash, sig] });
      await waitTx(tx);
      await logDecision({
        kind: "settle", productId: p.productId, tx, evidence: obs.evidence,
        // the signed payload itself goes on HCS (when it fits), so anyone can re-hash it without trusting this machine's disk
        inputs: { price: obs.price, publishTime: obs.publishTime, query: obs.query, source: "attested (trusted operator)", ...evidencePayload(p.asset.id, obs.publishTime) },
        why: `${p.slug} settled from signed attested observation ${obs.price}; raw payload archived, hash on HCS`,
      });
    } catch (e) { await refuse(p, `settleAttested failed: ${(e as Error).message.slice(0, 160)}`, {}); return false; }
  }
  firstFail.delete(p.productId);
  invalidateProducts();
  if (p.ensName) { try { await setTexts(p.ensName, { "latch.status": "settled" }); await refreshLiveList(); } catch { /* best effort */ } }
  return true;
}

/** The archived payload for an observation if it is small enough to travel in one HCS message. */
function evidencePayload(assetId: string, ts: number): { payload?: string } {
  const raw = readArchived(assetId, ts);
  return raw && raw.length <= 480 ? { payload: raw } : {};
}

/** After a grace period, the agent triggers claim() for unclaimed positions: funds always go to the owner. */
export async function releaseClaims() {
  const products = await listProducts({ includeExpired: true, fresh: true });
  const settled = new Map(products.filter((p) => p.settled).map((p) => [p.productId.toLowerCase(), p]));
  const wallet = agentHederaWallet();
  for (const pos of await readPositions()) {
    const p = settled.get(pos.productId.toLowerCase());
    if (!p || pos.claimed || Date.now() / 1000 < p.expiryTs + CLAIM_GRACE_SECS) continue;
    try {
      const tx = await wallet.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "claim", args: [BigInt(pos.id)] });
      await waitTx(tx);
      const paid = calcPayout(p.direction, p.settlementPrice, p.strikes, (pos.notional * p.cap) / p.strikes.length);
      await logDecision({ kind: "payout", productId: p.productId, tx, inputs: { positionId: pos.id, owner: pos.owner }, decision: { payout: Number(paid.toFixed(6)) }, why: `position #${pos.id}: paid ${paid.toFixed(2)} USDC to owner, released ${(pos.reserved - paid).toFixed(2)} reserve` });
    } catch (e) { console.error("[settler] claim failed", pos.id, (e as Error).message.slice(0, 120)); }
  }
}

export async function settlerCycle() {
  const now = Date.now() / 1000;
  const due = (await listProducts({ includeExpired: true, fresh: true })).filter((p) => !p.settled && p.expiryTs <= now);
  for (const p of due) await settleProduct(p);
  await releaseClaims();
}
