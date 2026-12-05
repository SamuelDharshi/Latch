"use client";
// A city's live market, and buying, without leaving the world.
import Link from "next/link";
import { useState } from "react";
import { motion } from "motion/react";
import { ArrowLeft, X } from "lucide-react";
import { useFeed } from "../useFeed";
import { FeedRowCard } from "../FeedRowCard";
import { useCatalogue } from "../useProducts";
import { LockFlow } from "../LockFlow";
import { Flag } from "./Flag";
import { MARKETS, PLACES, type PlaceId } from "./map";

export type Receipt = { assetId: string; label: string; tx: string; fee: number; maxPayout: number; notional: number };

export function LocksDrawer({ city, onClose, onLocked, onPreview }: { city: PlaceId; onClose: () => void; onLocked: (r: Receipt) => void; onPreview: (assetId: string) => void }) {
  const feed = useFeed();
  const { data } = useCatalogue();
  const [chosen, setChosen] = useState<string | null>(null);
  const product = data?.products.find((p) => p.productId === chosen);
  const rows = MARKETS[city].flatMap((id) => feed.rows.filter((r) => r.id === id));
  const inr = feed.rows.find((r) => r.id === "usdinr")?.price, aed = feed.rows.find((r) => r.id === "usdaed")?.price;
  return (
    <motion.aside role="dialog" aria-label={`${PLACES[city].name} market`} initial={{ x: "110%" }} animate={{ x: 0 }} exit={{ x: "110%" }} transition={{ type: "spring", stiffness: 220, damping: 28 }} className="absolute bottom-3 right-3 top-3 z-40 flex w-[min(420px,calc(100%-1.5rem))] flex-col rounded-[20px] border border-ink/10 bg-surface text-ink shadow-2xl">
      <header className="flex items-center justify-between gap-3 p-5 pb-2">
        <h2 className="flex items-center gap-2 text-2xl"><Flag id={city} className="h-5 w-7" />{PLACES[city].name}</h2>
        <button aria-label="Close market" onClick={onClose} className="rounded-lg p-1.5 hover:bg-ink/5"><X size={18} /></button>
      </header>
      <p className="flex items-center gap-2 px-5 pb-3 text-xs"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-600" />{feed.at ? `Live, updated ${new Date(feed.at * 1000).toLocaleTimeString()}` : "Connecting…"}</p>
      <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-5">
        {chosen ? (
          <>
            <button onClick={() => setChosen(null)} className="inline-flex items-center gap-1 text-sm font-semibold"><ArrowLeft size={14} />Back to {PLACES[city].name}</button>
            {data && product ? <><div className="font-semibold">{product.label}</div><LockFlow key={product.slug} p={product} data={data} onLocked={(r) => onLocked({ ...r, assetId: product.assetId, label: product.label })} /></> : <div className="h-40 animate-pulse rounded-2xl bg-ink/5" />}
          </>
        ) : (
          <>
            {(city === "chennai" || city === "dubai") && inr && aed && <div className="mono rounded-xl bg-lock-soft p-3 text-sm">Chennai → Dubai: ₹1000 = AED {((aed / inr) * 1000).toFixed(2)}</div>}
            {!feed.at && [0, 1].map((i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-ink/5" />)}
            {feed.at > 0 && rows.length === 0 && <p>No market for this city yet.</p>}
            {rows.map((r, i) => <motion.div key={r.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.07 * i }}><FeedRowCard r={r} history={feed.history} onLock={setChosen} onPreview={() => onPreview(r.id)} /></motion.div>)}
          </>
        )}
      </div>
      {!chosen && <Link href="/market" className="mx-5 mb-5 rounded-2xl bg-ink py-3 text-center font-semibold text-surface">Open the full market</Link>}
    </motion.aside>
  );
}
