"use client";
// Live locks, opened inside the world so visitors don't lose their place.
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, X } from "lucide-react";
import { timeLeft, useCatalogue, type P } from "../useProducts";
import { Flag } from "./Flag";
import { PLACES, type PlaceId } from "./map";

const FILTER: Partial<Record<PlaceId, (p: P) => boolean>> = {
  dubai: (p) => p.class === "fare",
  chennai: (p) => p.assetId === "fare-maa-dxb-eco" || p.assetId === "usdinr",
  tokyo: (p) => p.class === "crypto",
};

export function LocksDrawer({ city, onClose }: { city: PlaceId; onClose: () => void }) {
  const { data, error } = useCatalogue();
  const list = (data?.products ?? []).filter(FILTER[city] ?? (() => true));
  return (
    <motion.aside initial={{ x: "110%" }} animate={{ x: 0 }} exit={{ x: "110%" }} transition={{ type: "spring", stiffness: 220, damping: 28 }} className="absolute bottom-3 right-3 top-3 z-40 flex w-[min(400px,calc(100%-1.5rem))] flex-col rounded-2xl border-b-4 border-[#d9cdb8] bg-[#fbf7ef] shadow-2xl">
      <header className="flex items-center justify-between gap-3 p-5 pb-3">
        <h2 className="flex items-center gap-2 text-2xl font-bold"><Flag id={city} className="h-5 w-7" />{PLACES[city].name}</h2>
        <button aria-label="Close locks" onClick={onClose} className="rounded-lg p-1.5 hover:bg-[#f0e8d8]"><X size={18} /></button>
      </header>
      <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-5">
        {!data && !error && [0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-[#f0e8d8]" />)}
        {error && <p className="text-rose-700">Could not load locks.</p>}
        {data && list.length === 0 && <p className="text-[#6b6155]">No live lock here right now.</p>}
        {list.map((p, i) => (
          <motion.div key={p.productId} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 * i }}>
            <Link href={`/lock/${p.productId}`} className="group block rounded-xl border border-[#e6dcc8] border-b-4 bg-white/70 p-4 transition hover:-translate-y-0.5 hover:border-lock">
              <div className="flex justify-between gap-2 font-title font-bold"><span>{p.label}</span><ArrowUpRight size={16} className="shrink-0 text-slate-400 group-hover:text-lock" /></div>
              <div className="mt-2 flex h-8 items-end gap-1" aria-hidden>{p.strikes.map((_, k) => <span key={k} className="flex-1 rounded-sm bg-lock/70" style={{ height: 8 + ((k + 1) / p.strikes.length) * 24 }} />)}</div>
              <div className="mono mt-2 flex justify-between text-xs text-[#6b6155]"><span>cap {(p.cap * 100).toFixed(0)}%</span><span>{timeLeft(p.expiryTs)}</span><span>{p.source === "chainlink" ? "Chainlink" : "Signed"}</span></div>
            </Link>
          </motion.div>
        ))}
      </div>
      <Link href="/market" className="mx-5 mb-5 rounded-xl border-b-4 border-black bg-[#2b2620] py-3 text-center font-semibold text-white">Open the full market</Link>
    </motion.aside>
  );
}
