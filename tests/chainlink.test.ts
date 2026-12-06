import { describe, expect, it } from "vitest";
import { firstRoundAtOrAfter } from "@/lib/sources/chainlink";

// A synthetic, time-ordered history: round i is published at t = 1000 + i*300 + (i % 7) * 40.
const history = (n: number) => Array.from({ length: n }, (_, i) => [BigInt(i + 1), 100n + BigInt(i), 0n, BigInt(1000 + i * 300 + (i % 7) * 40), BigInt(i + 1)] as const);

describe("first round at or after expiry", () => {
  const rounds = history(600);
  const mk = () => { let reads = 0; return { read: async (id: bigint) => { reads++; const r = rounds[Number(id) - 1]; if (!r) throw new Error("no round"); return r; }, count: () => reads }; };
  const latest = rounds.at(-1)!;

  it("matches a linear scan for many expiries and uses few reads", async () => {
    for (const expiry of [1001, 1300, 5000, 90000, 150000, 1000 + 599 * 300]) {
      const linear = rounds.find((r) => Number(r[3]) >= expiry);
      const m = mk();
      const got = await firstRoundAtOrAfter(m.read, latest, expiry);
      expect(got?.[0]).toBe(linear?.[0]);
      expect(m.count()).toBeLessThan(30);
    }
  });
  it("returns null when expiry is after the latest round", async () => {
    expect(await firstRoundAtOrAfter(mk().read, latest, 10 ** 9)).toBeNull();
  });
  it("fails clearly when history ends before expiry", async () => {
    await expect(firstRoundAtOrAfter(mk().read, latest, 500)).rejects.toThrow(/history ends/);
  });
});
