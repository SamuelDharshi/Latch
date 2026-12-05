// Where a lock "flies" on the map, and what to tell the buyer afterwards.
import type { PlaceId } from "./map";

const FX: Record<string, PlaceId> = { usdinr: "chennai", usdngn: "lagos", usdaed: "dubai", usdsgd: "singapore", usdmyr: "malaysia", usdjpy: "tokyo", usdcny: "china", usdeur: "cannes", usdtwd: "taiwan", usdvnd: "vietnam", usdaud: "australia" };

export function journeyFor(assetId: string): { from: PlaceId; to: PlaceId } {
  if (assetId.startsWith("fare-")) return { from: "chennai", to: "dubai" };
  if (assetId === "hbar") return { from: "newyork", to: "tokyo" };
  return { from: "newyork", to: FX[assetId] ?? "singapore" };
}

export function meaning(assetId: string) {
  if (assetId.startsWith("fare-")) return "If the fare is higher when your window ends, the vault pays you the difference in steps.";
  if (assetId === "hbar") return "If HBAR is higher when the window ends, the vault pays you for each step it crossed.";
  return "If fewer units arrive per dollar when your window ends, the vault pays you the difference in steps.";
}
