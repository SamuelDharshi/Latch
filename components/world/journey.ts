// Where a lock "flies" on the map, which countries stay visible while a flight lock is live, and when
// the plane takes you automatically.
import type { PlaceId } from "./map";

const FX: Record<string, PlaceId> = { usdinr: "chennai", usdngn: "lagos", usdaed: "dubai", usdsgd: "singapore", usdmyr: "malaysia", usdjpy: "tokyo", usdcny: "china", usdeur: "cannes", usdtwd: "taiwan", usdvnd: "vietnam", usdaud: "australia" };

export function journeyFor(assetId: string): { from: PlaceId; to: PlaceId } {
  if (assetId.includes("-jfk-")) return { from: "chennai", to: "newyork" };
  if (assetId.startsWith("fare-")) return { from: "chennai", to: "dubai" };
  if (assetId === "hbar") return { from: "newyork", to: "tokyo" };
  return { from: "newyork", to: FX[assetId] ?? "singapore" };
}

export function meaning(assetId: string) {
  if (assetId.startsWith("fare-")) return "If the fare is higher when your window ends, the vault pays you the difference in steps.";
  if (assetId === "hbar") return "If HBAR is higher when the window ends, the vault pays you for each step it crossed.";
  return "If fewer units arrive per dollar when your window ends, the vault pays you the difference in steps.";
}

/** The part of /api/positions this logic needs. */
export type Pos = {
  id: number;
  claimed: boolean;
  payoutIfNow: number | null;
  product: { assetId: string; label: string; expiryTs: number; settled: boolean } | null;
};

export const TRAVELLED_KEY = "latch.travelled.v1";
export const readTravelled = (): Set<number> => {
  try { return new Set(JSON.parse(localStorage.getItem(TRAVELLED_KEY) ?? "[]")); } catch { return new Set(); }
};
export const saveTravelled = (s: Set<number>) => localStorage.setItem(TRAVELLED_KEY, JSON.stringify([...s]));

/** A lock whose days are over and whose flight hasn't happened yet. Oldest first. */
export function dueTravel(positions: Pos[], travelled: Set<number>, nowSec: number): Pos | null {
  return positions
    .filter((p) => p.product && !travelled.has(p.id) && p.product.expiryTs <= nowSec)
    .sort((a, b) => a.product!.expiryTs - b.product!.expiryTs)[0] ?? null;
}

/**
 * While a flight lock is live (days not over), only its route stays visible and every other country is
 * covered in white. `null` means nothing is hidden.
 */
export function visiblePlaces(positions: Pos[], travelled: Set<number>, nowSec: number, revealAll: boolean): Set<PlaceId> | null {
  if (revealAll) return null;
  const live = positions.filter((p) => p.product && p.product.assetId.startsWith("fare-") && !p.claimed && !travelled.has(p.id) && p.product.expiryTs > nowSec);
  if (!live.length) return null;
  const keep = new Set<PlaceId>();
  for (const p of live) { const j = journeyFor(p.product!.assetId); keep.add(j.from); keep.add(j.to); }
  return keep;
}
