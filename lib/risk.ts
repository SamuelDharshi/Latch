// Deterministic decision rules (PRD §6.3). Pure.

export const LOAD_MIN = 2500;
export const LOAD_MAX = 7500;
export const BAND_MIN = 0.005;
export const BAND_MAX = 0.04;

/** loadBps = 2500 + 5000·u², clamped to [2500, 7500]. */
export function loadCurve(reserved: number, vaultBalance: number): number {
  const u = vaultBalance <= 0 ? 1 : Math.min(1, Math.max(0, reserved / vaultBalance));
  return Math.min(LOAD_MAX, Math.max(LOAD_MIN, Math.round(LOAD_MIN + 5000 * u * u)));
}

export type GateResult = { ok: true } | { ok: false; reason: string };

/** Rule 1: 0.5% ≤ premiumPct ≤ 4%, demo-flagged products exempt. */
export function rule1(premiumPct: number, demo: boolean): GateResult {
  if (demo) return { ok: true };
  if (premiumPct < BAND_MIN) return { ok: false, reason: `premium ${(premiumPct * 100).toFixed(2)}% below 0.5% band` };
  if (premiumPct > BAND_MAX) return { ok: false, reason: `premium ${(premiumPct * 100).toFixed(2)}% above 4% band` };
  return { ok: true };
}

export function exposureGate(totalExposure: number, add: number, max: number): GateResult {
  return totalExposure + add <= max
    ? { ok: true }
    : { ok: false, reason: `exposure ${totalExposure + add} would exceed cap ${max}` };
}

export function needsHumanApproval(notional: number, threshold: number): boolean {
  return notional > threshold;
}

export type ObsGuardInput = { price: number; conf: number; publishTime: number; expiryTs: number };
/** §8.5 guards for settlement prints. */
export function observationGuard(o: ObsGuardInput, maxConfPct: number, maxLagSecs: number): GateResult {
  if (!(o.price > 0)) return { ok: false, reason: "non-positive price" };
  if (o.conf / o.price > maxConfPct) return { ok: false, reason: `conf ${((o.conf / o.price) * 100).toFixed(3)}% > ${(maxConfPct * 100).toFixed(2)}%` };
  if (Math.abs(o.publishTime - o.expiryTs) > maxLagSecs) return { ok: false, reason: `publishTime off expiry by ${Math.abs(o.publishTime - o.expiryTs)}s > ${maxLagSecs}s` };
  return { ok: true };
}
