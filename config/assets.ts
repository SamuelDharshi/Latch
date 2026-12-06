// Each underlying is one config row (PRD §4). Feed IDs verified live (docs/VERIFIED.md).
import type { Direction } from "@/lib/pricing";

export type AssetConfig = {
  id: string;
  label: string;
  class: "fare" | "fx" | "crypto" | "equity";
  direction: Direction;
  source: { kind: "pyth"; feedId: `0x${string}` } | { kind: "chainlink"; feed: `0x${string}`; pair: string } | { kind: "attested"; adapter: "fare-v1" | "fx-coinbase" };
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

// Chainlink HBAR/USD proxy on Hedera testnet (Chainlink feed directory; read on-chain, docs/VERIFIED.md)
export const CHAINLINK_HBAR_USD = "0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a" as const;

export const ASSETS: AssetConfig[] = [
  {
    id: "fare-maa-dxb-eco", label: "Chennai → Dubai, economy", class: "fare", direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: 0.35, cap: 0.25, rungCount: 5, tenorsDays: [7, 14], minNotional: 5, maxNotional: 1000,
    tier: "primary", route: { origin: "MAA", destination: "DXB", cabin: "economy" },
  },
  {
    id: "fare-maa-jfk-eco", label: "Chennai → New York, economy", class: "fare", direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: 0.35, cap: 0.25, rungCount: 5, tenorsDays: [7, 14], minNotional: 5, maxNotional: 1000,
    tier: "primary", route: { origin: "MAA", destination: "JFK", cabin: "economy" },
  },
  {
    id: "fare-del-dxb-eco", label: "Delhi → Dubai, economy", class: "fare", direction: "up",
    source: { kind: "attested", adapter: "fare-v1" },
    sigma: 0.35, cap: 0.25, rungCount: 5, tenorsDays: [7, 14], minNotional: 5, maxNotional: 1000,
    tier: "primary", route: { origin: "DEL", destination: "DXB", cabin: "economy" },
  },
  {
    id: "usdngn", label: "Naira your family receives", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.28, cap: 0.15, rungCount: 5, tenorsDays: [14, 30], minNotional: 5, maxNotional: 5000,
    tier: "primary", quoteCcy: "NGN",
  },
  {
    id: "usdinr", label: "Rupees your family receives", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.065, cap: 0.04, rungCount: 4, tenorsDays: [14, 30, 90], minNotional: 5, maxNotional: 50000,
    tier: "primary", quoteCcy: "INR",
  },
  // one corridor per city on the map; sigma is a configured assumption (README), the rule still gates listing
  {
    id: "usdaed", label: "Dirhams your family receives", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.005, cap: 0.02, rungCount: 4, tenorsDays: [30], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "AED",
  },
  {
    id: "usdsgd", label: "Singapore dollars received", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.05, cap: 0.04, rungCount: 4, tenorsDays: [30], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "SGD",
  },
  {
    id: "usdmyr", label: "Ringgit your family receives", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.07, cap: 0.05, rungCount: 4, tenorsDays: [30], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "MYR",
  },
  {
    id: "usdjpy", label: "Yen your family receives", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.1, cap: 0.08, rungCount: 4, tenorsDays: [30], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "JPY",
  },
  {
    id: "usdcny", label: "Yuan your family receives", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.035, cap: 0.03, rungCount: 4, tenorsDays: [90], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "CNY",
  },
  {
    id: "usdeur", label: "Euros your family receives", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.07, cap: 0.05, rungCount: 4, tenorsDays: [30], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "EUR",
  },
  {
    id: "usdtwd", label: "Taiwan dollars received", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.06, cap: 0.05, rungCount: 4, tenorsDays: [30], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "TWD",
  },
  {
    id: "usdvnd", label: "Dong your family receives", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.035, cap: 0.03, rungCount: 4, tenorsDays: [90], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "VND",
  },
  {
    id: "usdaud", label: "Australian dollars received", class: "fx", direction: "down",
    source: { kind: "attested", adapter: "fx-coinbase" },
    sigma: 0.1, cap: 0.08, rungCount: 4, tenorsDays: [30], minNotional: 5, maxNotional: 5000,
    tier: "secondary", quoteCcy: "AUD",
  },
  {
    id: "hbar", label: "HBAR", class: "crypto", direction: "up",
    source: { kind: "chainlink", feed: CHAINLINK_HBAR_USD, pair: "HBAR" },
    sigma: 0.8, cap: 0.1, rungCount: 4, tenorsDays: [1], demoTenorSecs: 600, demoCap: 0.02,
    minNotional: 5, maxNotional: 200,
    hedge: { venue: "saucerswap", pair: "WHBAR/USDC" }, tier: "harness",
  },
];

export const assetById = (id: string) => {
  const a = ASSETS.find((x) => x.id === id);
  if (!a) throw new Error(`unknown asset ${id}`);
  return a;
};
