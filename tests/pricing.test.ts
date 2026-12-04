import { describe, it, expect } from "vitest";
import {
  digUp, digDown, ladder, yearsFromDays, yearsFromSecs, settlementSide, rungsPaid, payout, strikes,
} from "../lib/pricing";
import { toUnits, fromUnits, toPrice8, fromPrice8, pythTo8, tinybarToWeibar } from "../lib/units";
import { loadCurve, rule1, observationGuard } from "../lib/risk";

const D = 1e-6, M = 1e-4;

describe("digital unit checks (§5.6)", () => {
  const cases: [number, number, number, number, number][] = [
    [100, 100, 0.5, 1.0, 0.40129367],
    [100, 90, 0.5, 1.0, 0.48433399],
    [100, 110, 0.5, 1.0, 0.32974393],
    [100, 100, 0.2, 0.019178, 0.49447544],
  ];
  it.each(cases)("dig_up(%d,%d,%d,%d)", (S, K, s, T, want) => {
    expect(Math.abs(digUp(S, K, s, T) - want)).toBeLessThan(D);
  });
  it("dig_down == 1 − dig_up over a sweep", () => {
    for (const S of [0.2, 50, 100, 1500])
      for (const k of [0.8, 0.95, 1, 1.05, 1.3])
        for (const s of [0.05, 0.3, 0.8])
          for (const T of [0, 0.001, 0.05, 1]) {
            if (T === 0) continue;
            expect(digDown(S, S * k, s, T)).toBeCloseTo(1 - digUp(S, S * k, s, T), 12);
          }
  });
  it("T<=0 is the indicator", () => {
    expect(digUp(101, 100, 0.5, 0)).toBe(1);
    expect(digUp(99, 100, 0.5, 0)).toBe(0);
    expect(digDown(99, 100, 0.5, -1)).toBe(1);
    expect(digDown(101, 100, 0.5, 0)).toBe(0);
  });
});

type V = { name: string; dir: "up" | "down"; S: number; sigma: number; T: number; notional: number; cap: number; n: number;
  rn: number; ks?: number[]; digs?: number[]; costs?: number[]; fair: number; loaded?: number; premium: number; pct: number };

const vectors: V[] = [
  { name: "fare DEL-DXB", dir: "up", S: 8000, sigma: 0.35, T: yearsFromDays(14), notional: 8000, cap: 0.25, n: 5, rn: 400,
    ks: [8200, 8600, 9000, 9400, 9800], digs: [0.346604, 0.138004, 0.039838, 0.008494, 0.001373],
    costs: [138.6417, 55.2015, 15.9353, 3.3977, 0.5491], fair: 213.7253, loaded: 267.1566, premium: 272.4997, pct: 0.0341 },
  { name: "USD/NGN", dir: "down", S: 1500, sigma: 0.28, T: yearsFromDays(14), notional: 500, cap: 0.15, n: 5, rn: 15,
    ks: [1477.5, 1432.5, 1387.5, 1342.5, 1297.5], digs: [0.401994, 0.20833, 0.081618, 0.022994, 0.004432],
    costs: [6.0299, 3.125, 1.2243, 0.3449, 0.0665], fair: 10.7905, loaded: 13.4881, premium: 13.7579, pct: 0.0275 },
  { name: "USD/INR 14d", dir: "down", S: 88, sigma: 0.05, T: yearsFromDays(14), notional: 500, cap: 0.04, n: 4, rn: 5,
    ks: [87.56, 86.68, 85.8, 84.92], digs: [0.306082, 0.061961, 0.004932, 0.00014],
    costs: [1.5304, 0.3098, 0.0247, 0.0007], fair: 1.8656, loaded: 2.332, premium: 2.3786, pct: 0.0048 },
  { name: "USD/INR 30d $2000", dir: "down", S: 88, sigma: 0.05, T: yearsFromDays(30), notional: 2000, cap: 0.04, n: 4, rn: 20,
    fair: 11.1875, premium: 14.2641, pct: 0.0071 },
  { name: "SOL math-only", dir: "up", S: 150, sigma: 0.7, T: yearsFromDays(7), notional: 200, cap: 0.2, n: 5, rn: 8,
    ks: [153, 159, 165, 171, 177], digs: [0.400231, 0.25799, 0.151115, 0.080739, 0.039555], fair: 7.437, premium: 9.4822, pct: 0.0474 },
  { name: "SPYx", dir: "up", S: 620, sigma: 0.18, T: yearsFromDays(14), notional: 1000, cap: 0.1, n: 4, rn: 25,
    ks: [627.75, 643.25, 658.75, 674.25], digs: [0.355686, 0.144136, 0.041163, 0.008263], fair: 13.7312, premium: 17.5073, pct: 0.0175 },
  { name: "HBAR 1d", dir: "up", S: 0.2, sigma: 0.8, T: yearsFromDays(1), notional: 100, cap: 0.1, n: 4, rn: 2.5,
    ks: [0.2025, 0.2075, 0.2125, 0.2175], digs: [0.375393, 0.184034, 0.070953, 0.021478], fair: 1.6296, loaded: 2.0371, premium: 2.0778, pct: 0.0208 },
  { name: "HBAR 10m demo", dir: "up", S: 0.2, sigma: 0.8, T: yearsFromSecs(600), notional: 100, cap: 0.02, n: 4, rn: 0.5,
    fair: 0.1264, premium: 0.1612, pct: 0.0016 },
];

describe("ladder vectors (§5.6)", () => {
  for (const v of vectors) {
    it(v.name, () => {
      const L = ladder({ direction: v.dir, S: v.S, sigma: v.sigma, T: v.T, notional: v.notional, cap: v.cap, n: v.n });
      expect(Math.abs(L.rungNotional - v.rn)).toBeLessThan(M);
      v.ks?.forEach((k, i) => expect(Math.abs(L.rungs[i].strike - k)).toBeLessThan(M));
      v.digs?.forEach((d, i) => expect(Math.abs(L.rungs[i].digital - d)).toBeLessThan(D));
      v.costs?.forEach((c, i) => expect(Math.abs(L.rungs[i].cost - c)).toBeLessThan(M));
      expect(Math.abs(L.fair - v.fair)).toBeLessThan(M);
      if (v.loaded) expect(Math.abs(L.loaded - v.loaded)).toBeLessThan(M);
      expect(Math.abs(L.premium - v.premium)).toBeLessThan(M);
      expect(Math.round(L.premiumPct * 10000) / 10000).toBe(v.pct);
    });
  }
});

describe("payout tables", () => {
  const ksDown = strikes("down", 88, 0.04, 4);
  const rows: [number, number, number][] = [[0, 0, 0], [-0.005, 0, 0], [-0.015, 1, 5], [-0.025, 2, 10], [-0.035, 3, 15], [-0.06, 4, 20]];
  it.each(rows)("down: move %d → %d rungs, $%d", (mv, n, usd) => {
    const S_T = 88 * (1 + mv);
    expect(rungsPaid("down", S_T, ksDown)).toBe(n);
    expect(payout("down", S_T, ksDown, 5)).toBeCloseTo(usd, 9);
  });
  const ksUp = strikes("up", 88, 0.04, 4);
  it.each(rows.map(([m, n, u]) => [-m, n, u] as [number, number, number]))("up: move %d → %d rungs, $%d", (mv, n, usd) => {
    const S_T = 88 * (1 + mv);
    expect(rungsPaid("up", S_T, ksUp)).toBe(n);
    expect(payout("up", S_T, ksUp, 5)).toBeCloseTo(usd, 9);
  });
  it("adverse move in the wrong direction pays nothing", () => {
    expect(rungsPaid("down", 88 * 1.06, ksDown)).toBe(0);
    expect(rungsPaid("up", 88 * 0.94, ksUp)).toBe(0);
  });
});

describe("settlement side in isolation (§5.5)", () => {
  it("up", () => {
    expect(settlementSide("up", 101, 100)).toBe("yes");
    expect(settlementSide("up", 100, 100)).toBe("no");
    expect(settlementSide("up", 99, 100)).toBe("no");
  });
  it("down", () => {
    expect(settlementSide("down", 99, 100)).toBe("yes");
    expect(settlementSide("down", 100, 100)).toBe("no");
    expect(settlementSide("down", 101, 100)).toBe("no");
  });
});

describe("units", () => {
  it("6dp round-trip", () => {
    for (const x of [0, 0.000001, 1, 13.757936, 272.4997, 50000, 123456789.123456]) expect(fromUnits(toUnits(x))).toBe(Number(x.toFixed(6)));
    expect(toUnits(1)).toBe(1_000_000n);
  });
  it("1e8 round-trip", () => {
    for (const x of [0.2025, 87.56, 1297.5, 8200, 0.00000001]) expect(fromPrice8(toPrice8(x))).toBe(x);
    expect(toPrice8(1)).toBe(100_000_000n);
  });
  it("pyth expo", () => {
    expect(pythTo8(20000000n, -8)).toBe(20000000n);
    expect(pythTo8(8800000n, -5)).toBe(8800000000n);
    expect(pythTo8(123456789012n, -10)).toBe(1234567890n);
  });
  it("tinybar→weibar", () => expect(tinybarToWeibar(1n)).toBe(10_000_000_000n));
  it("rejects negative / NaN", () => {
    expect(() => toUnits(-1)).toThrow();
    expect(() => toUnits(NaN)).toThrow();
  });
});

describe("risk rules", () => {
  it("load curve monotonic and clamped", () => {
    let prev = 0;
    for (let u = 0; u <= 1.5; u += 0.05) {
      const l = loadCurve(u * 1000, 1000);
      expect(l).toBeGreaterThanOrEqual(prev);
      expect(l).toBeGreaterThanOrEqual(2500);
      expect(l).toBeLessThanOrEqual(7500);
      prev = l;
    }
    expect(loadCurve(0, 1000)).toBe(2500);
    expect(loadCurve(1000, 1000)).toBe(7500);
    expect(loadCurve(1, 0)).toBe(7500);
  });
  it("loaded premium never below floor", () => {
    expect(() => ladder({ direction: "up", S: 1, sigma: 0.5, T: 0.1, notional: 100, cap: 0.1, n: 4, loadBps: 2000 })).toThrow();
  });
  it("rule 1 band", () => {
    expect(rule1(0.0016, false).ok).toBe(false);
    expect(rule1(0.0016, true).ok).toBe(true);
    expect(rule1(0.0341, false).ok).toBe(true);
    expect(rule1(0.0474, false).ok).toBe(false);
  });
  it("observation guard (§8.5)", () => {
    expect(observationGuard({ price: 100, conf: 0.1, publishTime: 1000, expiryTs: 1000 }, 0.005, 120).ok).toBe(true);
    expect(observationGuard({ price: 100, conf: 0.6, publishTime: 1000, expiryTs: 1000 }, 0.005, 120).ok).toBe(false);
    expect(observationGuard({ price: 100, conf: 0.1, publishTime: 1200, expiryTs: 1000 }, 0.005, 120).ok).toBe(false);
  });
});

import { erf } from "../lib/pricing";
describe("erf accuracy", () => {
  it("known values", () => {
    expect(erf(0)).toBe(0);
    expect(erf(0.5)).toBeCloseTo(0.5204998778130465, 13);
    expect(erf(1)).toBeCloseTo(0.8427007929497149, 13);
    expect(erf(2.9)).toBeCloseTo(0.9999589021219005, 13);
    expect(erf(3.5)).toBeCloseTo(0.9999992569016276, 13);
    expect(erf(-4)).toBeCloseTo(-0.9999999845827421, 13);
  });
});
