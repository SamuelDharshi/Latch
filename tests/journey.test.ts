import { describe, it, expect } from "vitest";
import { dueTravel, journeyFor, visiblePlaces, type Pos } from "@/components/world/journey";

const NOW = 1_800_000_000;
const lock = (id: number, assetId: string, expiryTs: number, extra: Partial<Pos> = {}): Pos => ({ id, claimed: false, payoutIfNow: null, product: { assetId, label: assetId, expiryTs, settled: false }, ...extra });

describe("flight locks cover the other countries in white", () => {
  it("shows everything when there is no flight lock", () => {
    expect(visiblePlaces([], new Set(), NOW, false)).toBeNull();
    expect(visiblePlaces([lock(1, "usdsgd", NOW + 99)], new Set(), NOW, false)).toBeNull(); // currency locks don't hide anything
  });
  it("keeps only the route of a live flight lock", () => {
    const v = visiblePlaces([lock(1, "fare-maa-dxb-eco", NOW + 14 * 86400)], new Set(), NOW, false)!;
    expect([...v].sort()).toEqual(["chennai", "dubai"]);
  });
  it("uncovers everything once the days are over or the visitor asks", () => {
    const p = [lock(1, "fare-maa-dxb-eco", NOW + 100)];
    expect(visiblePlaces(p, new Set(), NOW + 101, false)).toBeNull();
    expect(visiblePlaces(p, new Set(), NOW, true)).toBeNull();
    expect(visiblePlaces(p, new Set([1]), NOW, false)).toBeNull();
  });
});

describe("the plane takes you when the lock's days are over", () => {
  it("flies only after expiry, once, oldest first", () => {
    const ps = [lock(2, "fare-maa-dxb-eco", NOW - 10), lock(1, "usdinr", NOW - 50), lock(3, "hbar", NOW + 50)];
    expect(dueTravel(ps, new Set(), NOW)?.id).toBe(1);
    expect(dueTravel(ps, new Set([1]), NOW)?.id).toBe(2);
    expect(dueTravel(ps, new Set([1, 2]), NOW)).toBeNull();
  });
  it("routes each lock to its country", () => {
    expect(journeyFor("fare-maa-dxb-eco")).toEqual({ from: "chennai", to: "dubai" });
    expect(journeyFor("usdngn").to).toBe("lagos");
    expect(journeyFor("hbar").to).toBe("tokyo");
  });
});
