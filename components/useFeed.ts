"use client";
// One shared poller for the whole app. History is what this visit has observed, nothing invented.
import { useEffect, useState } from "react";
import type { FeedRow } from "@/lib/feed";

export type Feed = { at: number; rows: FeedRow[]; history: Record<string, number[]> };
let state: Feed = { at: 0, rows: [], history: {} };
const subs = new Set<(f: Feed) => void>();
let timer: ReturnType<typeof setInterval> | null = null;

async function poll() {
  const j = await fetch("/api/feed", { cache: "no-store" }).then((r) => r.json()).catch(() => null);
  if (!j?.rows) return;
  const history = { ...state.history };
  for (const r of j.rows as FeedRow[]) if (r.price != null) history[r.id] = [...(history[r.id] ?? []), r.price].slice(-40);
  state = { at: j.at, rows: j.rows, history };
  subs.forEach((s) => s(state));
}

export function useFeed() {
  const [feed, setFeed] = useState(state);
  useEffect(() => {
    subs.add(setFeed);
    if (!timer) { poll(); timer = setInterval(poll, 12_000); } else setFeed(state);
    return () => { subs.delete(setFeed); if (!subs.size && timer) { clearInterval(timer); timer = null; } };
  }, []);
  return feed;
}

export const fmtRate = (v: number) => (v >= 1000 ? Math.round(v).toLocaleString("en-US") : v >= 10 ? v.toFixed(2) : v.toPrecision(4));
export const shortName = (r: FeedRow) => (r.kind === "fare" ? r.label.split(",")[0] : r.kind === "crypto" ? "HBAR/USD" : `USD/${r.ccy}`);
