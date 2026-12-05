"use client";
// A city's live market feed, opened inside the world.
import Link from "next/link";
import { motion } from "motion/react";
import { X } from "lucide-react";
import { useFeed } from "../useFeed";
import { FeedRowCard } from "../FeedRowCard";
import { Flag } from "./Flag";
import { MARKETS, PLACES, type PlaceId } from "./map";

export function LocksDrawer({ city, onClose }: { city: PlaceId; onClose: () => void }) {
  const feed = useFeed();
  const rows = MARKETS[city].flatMap((id) => feed.rows.filter((r) => r.id === id));
  const inr = feed.rows.find((r) => r.id === "usdinr")?.price, aed = feed.rows.find((r) => r.id === "usdaed")?.price;
  return (
    <motion.aside initial={{ x: "110%" }} animate={{ x: 0 }} exit={{ x: "110%" }} transition={{ type: "spring", stiffness: 220, damping: 28 }} className="absolute bottom-3 right-3 top-3 z-40 flex w-[min(400px,calc(100%-1.5rem))] flex-col rounded-2xl border-b-4 border-[#d9cdb8] bg-[#fbf7ef] shadow-2xl">
      <header className="flex items-center justify-between gap-3 p-5 pb-2">
        <h2 className="flex items-center gap-2 text-2xl font-bold"><Flag id={city} className="h-5 w-7" />{PLACES[city].name}</h2>
        <button aria-label="Close market" onClick={onClose} className="rounded-lg p-1.5 hover:bg-[#f0e8d8]"><X size={18} /></button>
      </header>
      <p className="flex items-center gap-2 px-5 pb-3 text-xs text-[#8d8274]"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />{feed.at ? `Live, updated ${new Date(feed.at * 1000).toLocaleTimeString()}` : "Connecting…"}</p>
      <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-5">
        {(city === "chennai" || city === "dubai") && inr && aed && <div className="mono rounded-xl bg-lock-soft p-3 text-sm">Chennai → Dubai: ₹1000 = AED {((aed / inr) * 1000).toFixed(2)}</div>}
        {!feed.at && [0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-[#f0e8d8]" />)}
        {rows.map((r, i) => <motion.div key={r.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.07 * i }}><FeedRowCard r={r} history={feed.history} /></motion.div>)}
      </div>
      <Link href="/market" className="mx-5 mb-5 rounded-xl border-b-4 border-black bg-[#2b2620] py-3 text-center font-semibold text-white">Open the full market</Link>
    </motion.aside>
  );
}
