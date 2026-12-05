// ledger: revenue vs costs (PRD §6.1). Costs are logged to HCS as they occur, then paid on-chain out of
// the vault's FREE balance (withdrawTreasury), which is how the agent pays its own way.
import { CONFIG, hashscan } from "@/config";
import { agentHederaWallet, waitTx } from "@/lib/chain";
import { toUnits } from "@/lib/units";
import { vaultAbi, vaultAddress, vaultEvents } from "@/lib/vault";
import { logDecision, readAllDecisions, type LoggedDecision } from "@/lib/hcs";
import { vaultState } from "@/lib/vault";
import teamWallets from "@/data/team-wallets.json";

export type CostKind = "llm-inference" | "market-data" | "fare-data" | "hcs" | "gas" | "hedge" | "other";

export async function recordCost(kind: CostKind, usd: number, memo: string, evidence?: string, tx?: string) {
  return logDecision({ kind: "ledger", inputs: { entry: "cost", costKind: kind, memo: memo.slice(0, 200) }, decision: { usd: Number(usd.toFixed(6)), paid: false }, evidence, tx, why: `cost: ${kind} ${usd.toFixed(4)} USD (${memo.slice(0, 80)})` });
}

export async function recordRevenue(kind: "x402-fee", amount: number, unit: string, memo: string, tx?: string) {
  return logDecision({ kind: "ledger", inputs: { entry: "revenue", revKind: kind, memo, unit }, decision: { amount }, tx, why: `revenue: ${kind} ${amount} ${unit}` });
}

function unpaidCosts(all: LoggedDecision[]) {
  let lastSettleIdx = -1;
  all.forEach((d, i) => { if (d.kind === "ledger" && d.inputs?.entry === "settle-costs") lastSettleIdx = i; });
  return all.slice(lastSettleIdx + 1).filter((d) => d.kind === "ledger" && d.inputs?.entry === "cost");
}

/** Pay accrued costs from the vault's free balance (on-chain, HashScan-visible). */
export async function settleCosts(minUsd = 0.05) {
  const all = await readAllDecisions();
  const due = unpaidCosts(all).reduce((a, d) => a + Number(d.decision?.usd ?? 0), 0);
  if (due < minUsd) return null;
  const v = await vaultState();
  if (v.free < due) {
    await logDecision({ kind: "refuse", inputs: { due, free: v.free }, why: `cannot pay ${due.toFixed(4)} costs: free balance too low` });
    return null;
  }
  const tx = await agentHederaWallet().writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "withdrawTreasury", args: [toUnits(Number(due.toFixed(6)))] });
  await waitTx(tx);
  await logDecision({ kind: "ledger", tx, inputs: { entry: "settle-costs" }, decision: { usd: Number(due.toFixed(6)) }, why: `paid ${due.toFixed(4)} USD of accrued costs (inference, data) from treasury free balance` });
  return tx;
}

export type Stats = Awaited<ReturnType<typeof computeStats>>;

export async function computeStats() {
  const team = new Set((teamWallets as { wallets: string[] }).wallets.map((w) => w.toLowerCase()));
  const [events, decisions, v] = await Promise.all([vaultEvents(100), readAllDecisions(), vaultState().catch(() => null)]);
  const buys = events.filter((e) => e.name === "LockBought").map((e) => ({
    owner: String(e.args.owner), premium: Number(e.args.premium) / 1e6, notional: Number(e.args.notional) / 1e6, tx: e.tx, ts: e.ts,
    outside: !team.has(String(e.args.owner).toLowerCase()),
  }));
  const claims = events.filter((e) => e.name === "Claimed").map((e) => ({ owner: String(e.args.owner), payout: Number(e.args.payout) / 1e6, tx: e.tx }));
  const ledger = decisions.filter((d) => d.kind === "ledger");
  const costs = ledger.filter((d) => d.inputs?.entry === "cost").map((d) => ({ kind: String(d.inputs?.costKind), usd: Number(d.decision?.usd ?? 0), memo: String(d.inputs?.memo ?? ""), ts: d.ts, tx: d.tx }));
  const teamIds = new Set((teamWallets as { accounts?: string[] }).accounts ?? []);
  const x402 = ledger.filter((d) => d.inputs?.entry === "revenue").map((d) => ({ outside: ![...teamIds].some((a) => String(d.inputs?.memo ?? "").endsWith(a)), amount: Number(d.decision?.amount ?? 0), unit: String(d.inputs?.unit), tx: d.tx, ts: d.ts, memo: String(d.inputs?.memo ?? "") }));
  const costPayments = ledger.filter((d) => d.inputs?.entry === "settle-costs").map((d) => ({ usd: Number(d.decision?.usd ?? 0), tx: d.tx }));
  const hedges = decisions.filter((d) => d.kind === "hedge").map((d) => ({ why: d.why, tx: d.tx, ts: d.ts, pnl: Number(d.decision?.pnlUsd ?? 0) }));

  const premiums = buys.reduce((a, b) => a + b.premium, 0);
  const payouts = claims.reduce((a, c) => a + c.payout, 0);
  const costTotal = costs.reduce((a, c) => a + c.usd, 0);
  const hedgePnl = hedges.reduce((a, h) => a + h.pnl, 0);
  const wallets = new Set(buys.map((b) => b.owner.toLowerCase()));
  const outsideWallets = new Set(buys.filter((b) => b.outside).map((b) => b.owner.toLowerCase()));
  return {
    revenue: { premiums, outsidePremiums: buys.filter((b) => b.outside).reduce((a, b) => a + b.premium, 0), x402Count: x402.length, x402Outside: x402.filter((x) => x.outside).length },
    costs: { total: costTotal, byKind: costs.reduce<Record<string, number>>((m, c) => ((m[c.kind] = (m[c.kind] ?? 0) + c.usd), m), {}) },
    payouts, hedgePnl,
    net: premiums - payouts - costTotal + hedgePnl,
    locks: { sold: buys.length, wallets: wallets.size, outsideWallets: outsideWallets.size, teamWallets: wallets.size - outsideWallets.size },
    vault: v,
    lines: { buys, claims, costs, x402, costPayments, hedges },
    links: { vault: CONFIG.vault ? hashscan.contract(CONFIG.vault) : null, agent: CONFIG.agentAccountId ? hashscan.account(CONFIG.agentAccountId) : null, topic: CONFIG.hcsTopic ? hashscan.topic(CONFIG.hcsTopic) : null },
  };
}

export async function dailySummary() {
  const s = await computeStats();
  return logDecision({ kind: "ledger", inputs: { entry: "summary" }, decision: { premiums: s.revenue.premiums, payouts: s.payouts, costs: s.costs.total, hedgePnl: s.hedgePnl, net: s.net, locks: s.locks.sold, outsideWallets: s.locks.outsideWallets }, why: `daily P&L: net ${s.net.toFixed(2)} USDC over ${s.locks.sold} locks` });
}
