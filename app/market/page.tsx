"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ConciergeBox } from "@/components/ConciergeBox";
import { MarketCard } from "@/components/MarketCard";
import { useCatalogue } from "@/components/useProducts";
import { useFeed } from "@/components/useFeed";
import { FeedRowCard } from "@/components/FeedRowCard";

const tabs = [["all", "All"], ["live", "Live board"], ["fare", "Flights"], ["fx", "Money home"], ["crypto", "HBAR demo"]] as const;

export default function Market() {
  const { data, error } = useCatalogue();
  const [tab, setTab] = useState<string>("all");
  const feed = useFeed();
  const list = (data?.products ?? []).filter((p) => tab === "all" || p.class === tab);
  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 pt-28">
      <h1 className="text-4xl font-bold">Market</h1>
      <p className="mt-1 text-slate-600">Locks the agent is selling now{data?.products[0]?.discoveredVia === "ens" ? `, found through ${data.ensRoot}` : ""}.</p>
      <div className="mt-5"><ConciergeBox /></div>
      <div className="mt-6 flex gap-1 overflow-x-auto" role="tablist">
        {tabs.map(([k, t]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="relative whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium">
            {tab === k && <motion.span layoutId="tab" className="absolute inset-0 rounded-lg bg-ink" />}
            <span className={`relative ${tab === k ? "text-white" : "text-slate-600"}`}>{t}</span>
          </button>
        ))}
      </div>
      {error && <div className="card mt-4 text-rose-700">Could not load the market. <button className="underline" onClick={() => window.location.reload()}>Try again</button></div>}
      {!data && !error && <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="card h-56 animate-pulse" />)}</div>}
      {tab === "live" && <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{feed.rows.map((r) => <FeedRowCard key={r.id} r={r} history={feed.history} />)}{!feed.at && <div className="card animate-pulse">Connecting…</div>}</div>}
      {tab !== "live" && data && list.length === 0 && <div className="card mt-4">{tab === "fare" ? "No flight lock is on sale. A flight lock needs a real, observed fare for the route, and none has been entered yet. Nothing is shown here until one exists." : "No live locks here yet."}</div>}
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><AnimatePresence mode="popLayout">{list.map((p, i) => <MarketCard key={p.productId} p={p} i={i} />)}</AnimatePresence></div>
    </div>
  );
}
