// PythSource (PRD §8.1): Hermes for reads, binary updates for on-chain settlement.
// Hermes requires an API key since the 2026-08-26 Pyth Core upgrade (docs/VERIFIED.md §2b).
import { CONFIG } from "@/config";
import { assetById } from "@/config/assets";
import type { Observation, PriceSource } from "./types";

type HermesParsed = { id: string; price: { price: string; conf: string; expo: number; publish_time: number } };
type HermesResp = { binary: { encoding: string; data: string[] }; parsed: HermesParsed[] };

async function hermes(path: string): Promise<HermesResp> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (CONFIG.pythApiKey) headers.authorization = `Bearer ${CONFIG.pythApiKey}`;
  const r = await fetch(`${CONFIG.hermesUrl}${path}`, { headers, cache: "no-store" });
  if (r.status === 401) throw new Error("Hermes 401: set PYTH_API_KEY (Pyth Terminal)");
  if (!r.ok) throw new Error(`Hermes ${r.status}: ${(await r.text()).slice(0, 200)}`);
  return (await r.json()) as HermesResp;
}

function toObs(j: HermesResp): Observation {
  const p = j.parsed[0];
  const scale = 10 ** p.price.expo;
  return {
    price: Number(p.price.price) * scale,
    conf: Number(p.price.conf) * scale,
    publishTime: p.price.publish_time,
    sourceKind: "pyth",
    updateData: j.binary.data.map((d) => `0x${d}` as `0x${string}`),
  };
}

function feedOf(assetId: string): string {
  const a = assetById(assetId);
  if (a.source.kind !== "pyth") throw new Error(`${assetId} is not a pyth asset`);
  return a.source.feedId;
}

export const pythSource: PriceSource = {
  kind: "pyth",
  async getSpot(assetId) {
    return toObs(await hermes(`/v2/updates/price/latest?ids[]=${feedOf(assetId)}&parsed=true&encoding=hex`));
  },
  async getSettlement(assetId, atTs) {
    return toObs(await hermes(`/v2/updates/price/${atTs}?ids[]=${feedOf(assetId)}&parsed=true&encoding=hex`));
  },
};

/** Spot by raw feed id (for products read from chain). */
export async function pythSpotByFeed(feedId: string): Promise<Observation> {
  return toObs(await hermes(`/v2/updates/price/latest?ids[]=${feedId}&parsed=true&encoding=hex`));
}
export async function pythAtByFeed(feedId: string, atTs: number): Promise<Observation> {
  return toObs(await hermes(`/v2/updates/price/${atTs}?ids[]=${feedId}&parsed=true&encoding=hex`));
}
