"use client";
import { useEffect, useState } from "react";

export type P = {
  productId: `0x${string}`; slug: string; ensName?: string; label: string; assetId: string; class: string; direction: "up" | "down";
  source: "pyth" | "attested" | "chainlink"; expiryTs: number; strikes: number[]; cap: number; sigma: number; rungCount: number; demo: boolean;
  settled: boolean; settlementPrice: number; tier: string; minNotional: number; maxNotional: number; quoteCcy?: string;
  discoveredVia: string; createdSpot?: number; route?: { origin: string; destination: string };
};
export type Catalogue = { products: P[]; vault: `0x${string}`; usd: `0x${string}`; hcsTopic: string; ensRoot: string; underwriter: { name: string; records: Record<string, string> } | null };

export function useCatalogue(all = false) {
  const [data, setData] = useState<Catalogue | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    fetch(`/api/products${all ? "?all=1" : ""}`, { cache: "no-store" }).then((r) => r.json()).then(setData).catch((e) => setError(String(e)));
  }, [all]);
  return { data, error };
}

export function timeLeft(ts: number) {
  const s = Math.max(0, Math.floor(ts - Date.now() / 1000));
  if (s >= 86400) return `${Math.round(s / 86400)} days`;
  if (s >= 3600) return `${Math.round(s / 3600)} h`;
  return `${Math.floor(s / 60)}m ${s % 60}s`;
}
