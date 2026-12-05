// One place that answers "what is the price now?" for any asset.
import type { Hex } from "viem";
import { assetById } from "@/config/assets";
import { chainlinkSpot } from "./chainlink";
import { pythSource } from "./pyth";
import { attestedSource } from "./attested";
import type { Observation } from "./types";

export async function assetSpot(assetId: string, departureDate = ""): Promise<Observation> {
  const a = assetById(assetId);
  if (a.source.kind === "chainlink") return chainlinkSpot(a.source.feed as Hex);
  if (a.source.kind === "pyth") return pythSource.getSpot(assetId);
  return attestedSource(departureDate).getSpot(assetId);
}
export const dateOf = (ts: number) => new Date(ts * 1000).toISOString().slice(0, 10);
