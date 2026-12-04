// Pure pricing engine (PRD §5). No network, no chain, no randomness.
// The LLM never calls into anything here with its own numbers (PRD §6.2).

export type Direction = "up" | "down";

export const SECONDS_PER_YEAR = 31_536_000;
export const DEFAULT_LOAD_BPS = 2500;
export const PROTOCOL_FEE = 0.02; // 2% → the 1.02 multiplier in §5.3

/**
 * erf to ~1e-15. PRD §5.1 suggests Abramowitz–Stegun 7.1.26, but its 1.5e-7 error,
 * multiplied by an $8,000 fare ladder, breaks the PRD's own 1e-4 premium tolerance
 * (272.49980 vs 272.4997). The §5.6 vectors were generated with an exact Φ. See docs/VERIFIED.md.
 * |x| < 3: Maclaurin series. Otherwise: erfc continued fraction (Lentz).
 */
export function erf(x: number): number {
  const ax = Math.abs(x);
  if (ax < 3) {
    let sum = 0, term = x, n = 0;
    while (Math.abs(term) > 1e-17 * Math.max(1, Math.abs(sum)) && n < 300) {
      sum += term / (2 * n + 1);
      n++;
      term *= (-x * x) / n;
    }
    return (2 / Math.sqrt(Math.PI)) * sum;
  }
  // erfc(z) = exp(-z²)/√π · 1/(z + 1/2/(z + 1/(z + 3/2/(z + ...))))
  const z = ax;
  let f = z, C = z, Dd = 0;
  for (let i = 1; i < 200; i++) {
    const a = i / 2;
    Dd = z + a * Dd; Dd = Dd === 0 ? 1e-300 : Dd; Dd = 1 / Dd;
    C = z + a / C; C = C === 0 ? 1e-300 : C;
    const delta = C * Dd;
    f *= delta;
    if (Math.abs(delta - 1) < 1e-16) break;
  }
  const erfc = Math.exp(-z * z) / Math.sqrt(Math.PI) / f;
  return x < 0 ? erfc - 1 : 1 - erfc;
}

/** Standard normal CDF. */
export function Phi(x: number): number {
  return 0.5 * (1 + erf(x / Math.SQRT2));
}

/** Standard normal pdf (used by the hedger for delta). */
export function phi(x: number): number {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

export function d2(S: number, K: number, sigma: number, T: number): number {
  return (Math.log(S / K) - 0.5 * sigma * sigma * T) / (sigma * Math.sqrt(T));
}

/** P(S_T > K) */
export function digUp(S: number, K: number, sigma: number, T: number): number {
  if (T <= 0) return S > K ? 1 : 0;
  return Phi(d2(S, K, sigma, T));
}

/** P(S_T < K) — defined as 1 − dig_up so the identity holds exactly. */
export function digDown(S: number, K: number, sigma: number, T: number): number {
  if (T <= 0) return S < K ? 1 : 0;
  return 1 - digUp(S, K, sigma, T);
}

export function digital(direction: Direction, S: number, K: number, sigma: number, T: number): number {
  return direction === "up" ? digUp(S, K, sigma, T) : digDown(S, K, sigma, T);
}

/** ∂digital/∂S, per unit of rung notional. */
export function digitalDelta(direction: Direction, S: number, K: number, sigma: number, T: number): number {
  if (T <= 0) return 0;
  const g = phi(d2(S, K, sigma, T)) / (S * sigma * Math.sqrt(T));
  return direction === "up" ? g : -g;
}

export function yearsFromDays(days: number): number {
  return days / 365;
}
export function yearsFromSecs(secs: number): number {
  return secs / SECONDS_PER_YEAR;
}

/** Midpoint-rule strikes (§5.2). The +0.5 is mandatory. */
export function strikes(direction: Direction, S: number, cap: number, n: number): number[] {
  const step = cap / n;
  return Array.from({ length: n }, (_, i) =>
    direction === "up" ? S * (1 + step * (i + 0.5)) : S * (1 - step * (i + 0.5)),
  );
}

export type LadderInput = {
  direction: Direction;
  S: number;
  sigma: number;
  T: number; // years
  notional: number;
  cap: number;
  n: number;
  loadBps?: number;
};

export type Rung = { strike: number; digital: number; cost: number };

export type Ladder = {
  rungNotional: number;
  rungs: Rung[];
  fair: number;
  loaded: number;
  premium: number; // quoted, with fee
  premiumPct: number;
  loadBps: number;
  maxPayout: number;
};

export function ladder(inp: LadderInput): Ladder {
  const loadBps = inp.loadBps ?? DEFAULT_LOAD_BPS;
  if (loadBps < DEFAULT_LOAD_BPS) throw new Error("load below floor");
  const rungNotional = (inp.notional * inp.cap) / inp.n;
  const rungs = strikes(inp.direction, inp.S, inp.cap, inp.n).map((K) => {
    const d = digital(inp.direction, inp.S, K, inp.sigma, inp.T);
    return { strike: K, digital: d, cost: rungNotional * d };
  });
  const fair = rungs.reduce((a, r) => a + r.cost, 0);
  const loaded = fair * (1 + loadBps / 10_000);
  const premium = loaded * (1 + PROTOCOL_FEE);
  return {
    rungNotional,
    rungs,
    fair,
    loaded,
    premium,
    premiumPct: premium / inp.notional,
    loadBps,
    maxPayout: inp.notional * inp.cap,
  };
}

/** §5.5 — the single comparison that decides every payout. */
export function settlementSide(direction: Direction, settle: number, strike: number): "yes" | "no" {
  return (direction === "up" ? settle > strike : settle < strike) ? "yes" : "no";
}

/** §5.4 */
export function rungsPaid(direction: Direction, settle: number, ks: number[]): number {
  return ks.filter((k) => settlementSide(direction, settle, k) === "yes").length;
}

export function payout(direction: Direction, settle: number, ks: number[], rungNotional: number): number {
  return rungsPaid(direction, settle, ks) * rungNotional;
}

/** Net delta (in USD per unit underlying × S = USD exposure) of a set of locks, from the seller's side. */
export function ladderDeltaUsd(direction: Direction, S: number, ks: number[], sigma: number, T: number, rungNotional: number): number {
  // buyer is long digitals: Σ rungNotional·∂dig/∂S; dollar delta = that × S
  return ks.reduce((a, K) => a + rungNotional * digitalDelta(direction, S, K, sigma, T), 0) * S;
}

/** Realised vol floored at the configured value (§5.7). */
export function realisedVol(prices: number[], periodsPerYear: number, floor: number): number {
  if (prices.length < 3) return floor;
  const r = prices.slice(1).map((p, i) => Math.log(p / prices[i]));
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  const v = r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1);
  return Math.max(floor, Math.sqrt(v) * Math.sqrt(periodsPerYear));
}
