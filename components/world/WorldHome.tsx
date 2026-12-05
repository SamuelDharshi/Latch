"use client";
/* eslint-disable @next/next/no-img-element */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Minus, Plus, Stamp, X } from "lucide-react";
import { Logo } from "../Logo";
import { PLACES, islandAt, route, type PlaceId, type V } from "./map";
import type { WorldState } from "./World";

const World = dynamic(() => import("./World"), { ssr: false, loading: () => <div className="grid h-full place-items-center bg-[#6f9d9c]"><Logo className="h-20 w-20 animate-pulse text-white" /></div> });
const chip = "rounded-2xl border-b-4 border-[#d9cdb8] bg-[#fbf7ef] shadow-lg";

export function WorldHome() {
  const state = useRef<WorldState>({ path: [], pos: [1.5, 2.5], goal: null });
  const [zoom, setZoom] = useState(28);
  const [card, setCard] = useState<PlaceId | "intro" | null>("intro");
  const [seen, setSeen] = useState<Set<PlaceId>>(new Set());
  const [webgl, setWebgl] = useState(true);
  useEffect(() => { if (!document.createElement("canvas").getContext("webgl2")) setWebgl(false); }, []);
  const arrive = useCallback((p: PlaceId) => { setCard(p); setSeen((s) => new Set(s).add(p)); }, []);
  const go = useCallback((p: PlaceId) => { setCard(null); state.current.goal = p; state.current.path = route(state.current.pos, PLACES[p].spot); if (!state.current.path.length) arrive(p); }, [arrive]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const d: Record<string, V> = { ArrowUp: [-1, -1], w: [-1, -1], ArrowDown: [1, 1], s: [1, 1], ArrowLeft: [-1, 1], a: [-1, 1], ArrowRight: [1, -1], d: [1, -1] };
      const v = d[e.key];
      if (!v) return;
      e.preventDefault();
      const [x, z] = state.current.pos, to: V = [x + v[0], z + v[1]];
      if (islandAt(to) && islandAt(to) === islandAt(state.current.pos)) { state.current.goal = null; state.current.path = [to]; setCard(null); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const place = card && card !== "intro" ? PLACES[card] : null;
  return (
    <div className="fixed inset-0 overflow-hidden bg-[#6f9d9c] text-[#2b2620]">
      {webgl ? <World state={state} zoom={zoom} onArrive={arrive} onGo={go} seen={seen} /> : <div className="grid h-full place-items-center p-6 text-center"><div className={`${chip} p-6`}>This browser can&apos;t draw the 3D harbour. <Link className="underline" href="/market">Open the market</Link></div></div>}
      <button onClick={() => setCard("intro")} className={`${chip} absolute left-4 top-4 z-30 flex items-center gap-2 px-4 py-3 font-title font-bold`}><Logo className="h-5 w-5 text-lock" />Latch</button>
      <nav className={`${chip} absolute right-4 top-4 z-30 flex items-center gap-1 px-2 py-1.5 text-sm font-semibold max-sm:top-20`}>
        {([["/market", "Market"], ["/positions", "My locks"], ["/agent", "Agent"], ["/stats", "Books"], ["/about", "About"]] as const).map(([h, t]) => <Link key={h} href={h} className="rounded-lg px-2.5 py-1.5 hover:bg-[#f0e8d8]">{t}</Link>)}
      </nav>
      <AnimatePresence mode="wait">
        {card && <motion.div key={card} initial={{ opacity: 0, y: 24, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} className={`${chip} absolute bottom-24 left-4 right-4 z-30 p-6 sm:bottom-auto sm:left-auto sm:right-[8%] sm:top-1/3 sm:w-[340px]`}>
          <button aria-label="Close" onClick={() => setCard(null)} className="absolute right-3 top-3 rounded-lg p-1 hover:bg-[#f0e8d8]"><X size={16} /></button>
          <h1 className={card === "intro" ? "pr-6 text-3xl leading-tight" : "pr-6 text-2xl font-bold"} style={card === "intro" ? { fontFamily: "var(--font-hero)" } : undefined}>{place ? place.title : "Lock today's price."}</h1>
          <p className="mt-2 text-[#6b6155]">{place ? place.text : "Pay a small fee. If the price moves against you, Latch pays you."}</p>
          {!place && <p className="mt-2 text-sm text-[#8d8274]">Click the ground to walk. Pins are places to visit.</p>}
          <div className="mt-4 flex gap-2">
            {!place && <button onClick={() => setCard(null)} className="rounded-xl border-b-4 border-[#d9cdb8] bg-[#efe6d5] px-4 py-2.5 font-semibold">Look around</button>}
            <Link href={place ? place.href : "/market"} className="rounded-xl border-b-4 border-black bg-[#2b2620] px-4 py-2.5 font-semibold text-white">{place ? place.cta : "Open market"}</Link>
          </div>
        </motion.div>}
      </AnimatePresence>
      <div className={`${chip} absolute bottom-12 left-4 z-30 flex items-center gap-2 px-3 py-2.5 text-sm font-bold sm:bottom-4`} title="Places visited"><Stamp size={18} className="text-[#c4553a]" /><span className="mono">{seen.size}/4</span></div>
      <div className="absolute bottom-24 right-4 z-20 flex flex-col gap-2">
        <button aria-label="Zoom in" onClick={() => setZoom((z) => Math.min(70, z + 8))} className={`${chip} p-3`}><Plus size={18} /></button>
        <button aria-label="Zoom out" onClick={() => setZoom((z) => Math.max(18, z - 6))} className={`${chip} p-3`}><Minus size={18} /></button>
      </div>
      <div className={`${chip} absolute bottom-4 right-4 z-30 hidden items-center gap-3 px-3 py-2 sm:flex`}>
        {[["Hedera", "/logos/hedera.svg"], ["ENS", "/logos/ens.svg"], ["Pyth", "/logos/pyth.jpg"], ["SaucerSwap", "/logos/saucerswap.jpg"], ["USDC", "/logos/usdc.svg"]].map(([n, s]) => <img key={n} src={s} alt={n} title={n} className="h-6 w-6 rounded object-contain" />)}
      </div>
    </div>
  );
}
