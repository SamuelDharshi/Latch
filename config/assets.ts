// Each underlying is one config row (PRD §4). Feed IDs verified live (docs/VERIFIED.md).
import type { Direction } from "@/lib/pricing";

export type AssetConfig = {
  id: string;
  label: string;
  class: "fare" | "fx" | "crypto" | "equity";
  direction: Direction;
  source: { kind: "pyth"; feedId: `0x${string}` } | { kind: "attested"; adapter: string };
  sigma: number;
  cap: number;
  rungCount: number;
  tenorsDays: number[];
  demoTenorSecs?: number;
  demoCap?: number;
  minNotional: number;
  maxNotional: number;
  hedge?: { venue: "saucerswap"; pair: string };
  tier: "primary" | "secondary" | "harness";
  // UI framing
  quoteCcy?: string; // what the family receives, for FX
  route?: { origin: string; destination: string; cabin: string };
};

export const FEEDS = {
  HBAR_USD: "0x3728e591097635310e6341af53db8b7ee42da9b3a8d918f9463ce9cca886dfbd",
  USD_INR: "0x0ac0f9a2886fc2dd708bc66cc2cea359052ce89d324f45d95fadbc6c4fcf1809",
  USD_TRY: "0x032a2eba1c2635bf973e95fb62b2c0705c1be2603b9572cc8d5edeaf8744e058",
} as const;

export const ASSETS: AssetConfig[] = [
  {
    id: "fare-del-dxb-eco", label: "Delhi → Dubai, economy", class: "fare", direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: 0.35, cap: 0.25, rungCount: 5, tenorsDays: [7, 14], minNotional: 50, maxNotional: 1000,
    tier: "primary", route: { origin: "DEL", destination: "DXB", cabin: "economy" },
  },
  {
    // PRD's USD/NGN is not listed by Pyth → most volatile listed remittance corridor (VERIFIED.md §2e)
    id: "usdtry", label: "Lira your family receives", class: "fx", direction: "down",
    source: { kind: "pyth", feedId: FEEDS.USD_TRY },
    sigma: 0.15, cap: 0.08, rungCount: 4, tenorsDays: [14, 30], minNotional: 50, maxNotional: 5000,
    tier: "primary", quoteCcy: "TRY",
  },
  {
    id: "usdinr", label: "Rupees your family receives", class: "fx", direction: "down",
    source: { kind: "pyth", feedId: FEEDS.USD_INR },
    sigma: 0.05, cap: 0.04, rungCount: 4, tenorsDays: [14, 30, 90], minNotional: 50, maxNotional: 50000,
    tier: "primary", quoteCcy: "INR",
  },
  {
    id: "hbar", label: "HBAR", class: "crypto", direction: "up",
    source: { kind: "pyth", feedId: FEEDS.HBAR_USD },
    sigma: 0.8, cap: 0.1, rungCount: 4, tenorsDays: [1], demoTenorSecs: 600, demoCap: 0.02,
    minNotional: 10, maxNotional: 200,
    hedge: { venue: "saucerswap", pair: "WHBAR/USDC" }, tier: "harness",
  },
];

export const assetById = (id: string) => {
  const a = ASSETS.find((x) => x.id === id);
  if (!a) throw new Error(`unknown asset ${id}`);
  return a;
};
