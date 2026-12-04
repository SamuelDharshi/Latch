// risk: exposure tracking, load curve, caps, human-approval queue (PRD §6.3).
import { randomUUID } from "node:crypto";
import { CONFIG } from "@/config";
import { loadCurve, exposureGate, needsHumanApproval, LOAD_MAX } from "@/lib/risk";
import { vaultState } from "@/lib/vault";
import { logDecision, readAllDecisions } from "@/lib/hcs";

export type RiskSnapshot = {
  balance: number; reserved: number; free: number; utilisation: number; loadBps: number;
  lowTreasury: boolean; paused: boolean;
};

export async function riskSnapshot(): Promise<RiskSnapshot> {
  const v = await vaultState();
  let loadBps = loadCurve(v.reserved, v.balance);
  const lowTreasury = v.free < CONFIG.treasuryFloor;
  // ledger floor: raise load when the treasury runs low (graceful shutdown, PRD §6.1)
  if (lowTreasury) loadBps = LOAD_MAX;
  return { ...v, utilisation: v.balance > 0 ? v.reserved / v.balance : 1, loadBps, lowTreasury };
}

export function checkCapacity(s: RiskSnapshot, addReserve: number) {
  const g = exposureGate(s.reserved, addReserve, CONFIG.maxTotalExposure);
  if (!g.ok) return g;
  if (addReserve > s.free) return { ok: false as const, reason: `reserve ${addReserve.toFixed(2)} exceeds free collateral ${s.free.toFixed(2)}` };
  return { ok: true as const };
}

export const requiresApproval = (notional: number) => needsHumanApproval(notional, CONFIG.humanApprovalAbove);

// ── approval queue, persisted on HCS (works across the agent process and serverless routes) ──
export type ApprovalRequest = { requestId: string; productId: string; notional: number; buyer?: string; ts: number; status: "pending" | "approved" | "denied" };

export async function requestApproval(productId: string, notional: number, buyer?: string) {
  const requestId = randomUUID();
  await logDecision({
    kind: "approval-request", productId, inputs: { requestId, notional, buyer },
    decision: { queued: true }, why: `notional ${notional} > ${CONFIG.humanApprovalAbove} mUSD: queued for operator approval`,
  });
  return requestId;
}

export async function decideApproval(requestId: string, approved: boolean, by: string) {
  return logDecision({ kind: "approval", inputs: { requestId, by }, decision: { approved }, why: `operator ${approved ? "approved" : "denied"} request ${requestId.slice(0, 8)}` });
}

export async function approvals(): Promise<ApprovalRequest[]> {
  const all = await readAllDecisions();
  const reqs = new Map<string, ApprovalRequest>();
  for (const d of all) {
    if (d.kind === "approval-request" && d.inputs?.requestId) {
      reqs.set(String(d.inputs.requestId), {
        requestId: String(d.inputs.requestId), productId: d.productId ?? "", notional: Number(d.inputs.notional),
        buyer: d.inputs.buyer as string | undefined, ts: d.ts, status: "pending",
      });
    }
    if (d.kind === "approval" && d.inputs?.requestId) {
      const r = reqs.get(String(d.inputs.requestId));
      if (r) r.status = d.decision?.approved ? "approved" : "denied";
    }
  }
  return [...reqs.values()].sort((a, b) => b.ts - a.ts);
}
