"use client";
/* eslint-disable @next/next/no-img-element */
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Cloud, HelpCircle, LocateFixed, Map as MapIcon, Maximize, Minus, Moon, Plane, Plus, RotateCcw, RotateCw, Stamp, Sun, X } from "lucide-react";
import { Flag } from "./Flag";
import { useRouter } from "next/navigation";
import { LocksDrawer, type Receipt } from "./LocksDrawer";
import { HOME, PlacesBar } from "./PlacesBar";
import { WalletButton } from "../WalletButton";
import { ReceiptCard, type Travel } from "./ReceiptCard";
import { dueTravel, journeyFor, readTravelled, saveTravelled, visiblePlaces, type Pos } from "./journey";
import { burnerAddress } from "@/lib/burner";
import { Ticker } from "./Ticker";
import { tripSeconds } from "./Flight";
import { Logo } from "../Logo";
import { IDS, PLACES, islandAt, cityAt, route, spotOf, type PlaceId, type V } from "./map";
import type { WorldState } from "./World";

const World = dynamic(() => import("./World"), { ssr: false, loading: () => <div className="grid h-full place-items-center bg-[#7fa5b0]"><Logo className="h-20 w-20 animate-pulse text-white" /></div> });
const chip = "rounded-2xl border-b-4 border-[#d5c4a8] bg-[#f4ece0] shadow-lg";

/** Follows the plane itself, so it waits while the world is still loading. */
function TripBar({ state }: { state: React.RefObject<WorldState> }) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const tick = () => { if (bar.current) bar.current.style.width = `${(state.current.trip?.t ?? 1) * 100}%`; id = requestAnimationFrame(tick); };
    tick();
    return () => cancelAnimationFrame(id);
  }, [state]);
  return <div ref={bar} className="h-full w-0 bg-lock" />;
}

export function WorldHome() {
  const state = useRef<WorldState>({ path: [], pos: spotOf(HOME), goal: null, trip: null, pan: [0, 0], turn: 0 });
  const [zoom, setZoom] = useState(34);
  const [overview, setOverview] = useState(false);
  const [here, setHere] = useState<PlaceId>(HOME);
  const [passport, setPassport] = useState(false);
  const [night, setNight] = useState(false);
  const router = useRouter();
  const [counts, setCounts] = useState<Partial<Record<PlaceId, number>>>({});
  const [drop, setDrop] = useState<{ city: PlaceId; born: number } | null>(null);
  const [result, setResult] = useState<{ receipt: Receipt | null; preview: string | null } | null>(null);
  const pending = useRef<{ receipt: Receipt | null; preview: string | null; to: PlaceId; travel?: Travel; positionId?: number } | null>(null);
  const [positions, setPositions] = useState<Pos[]>([]);
  const [travelled, setTravelled] = useState<Set<number>>(new Set());
  const [revealAll, setRevealAll] = useState(false);
  const [travel, setTravel] = useState<Travel | null>(null);
  const loadCounts = useCallback(async () => {
    const j = await fetch(`/api/positions?owner=${burnerAddress()}`).then((r) => r.json()).catch(() => null);
    if (!j?.positions) return;
    setPositions(j.positions);
    const m: Partial<Record<PlaceId, number>> = {};
    for (const p of j.positions) if (p.product && !p.claimed) { const c = journeyFor(String(p.product.assetId)).to; m[c] = (m[c] ?? 0) + 1; }
    setCounts(m);
  }, []);
  useEffect(() => setTravelled(readTravelled()), []);
  useEffect(() => { loadCounts(); const t = setInterval(loadCounts, 15_000); return () => clearInterval(t); }, [loadCounts]);
  const [drawer, setDrawer] = useState<PlaceId | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const turn = (by: number) => { state.current.turn += by; };
  const onDrag = (e: React.PointerEvent) => {
    if (!drag.current || !(e.target instanceof HTMLCanvasElement)) return;
    const k = 1 / (zoom * 1), dx = (e.clientX - drag.current.x) * k, dy = (e.clientY - drag.current.y) * k * 1.8;
    drag.current = { x: e.clientX, y: e.clientY };
    const a = state.current.turn * (Math.PI / 2), c = Math.cos(a), s = Math.sin(a), r = Math.SQRT1_2;
    const px = -dx * r - dy * r, pz = dx * r - dy * r; // screen → ground at the default angle
    state.current.pan = [state.current.pan[0] + px * c + pz * s, state.current.pan[1] - px * s + pz * c];
  };
  const [mode, setMode] = useState<"walk" | "fly">("walk");
  const [flying, setFlying] = useState<{ from: PlaceId; to: PlaceId } | null>(null);
  const [card, setCard] = useState<PlaceId | "intro" | null>("intro");
  const [seen, setSeen] = useState<Set<PlaceId>>(new Set());
  const [webgl, setWebgl] = useState(true);
  useEffect(() => { try { setSeen(new Set(JSON.parse(localStorage.getItem("latch.seen") ?? "[]"))); } catch { /* first visit */ } }, []);
  useEffect(() => { if (seen.size) localStorage.setItem("latch.seen", JSON.stringify([...seen])); }, [seen]);
  const arrive = useCallback((p: PlaceId) => {
    setHere(p);
    setZoom(34);
    setFlying(null);
    setSeen((s) => new Set(s).add(p));
    const done = pending.current;
    if (!done || done.to !== p) { setCard(p); return; }
    pending.current = null;
    setCard(null);
    if (done.travel) {
      setTravel(done.travel);
      setTravelled((t) => { const n = new Set(t).add(done.positionId!); saveTravelled(n); return n; });
      return;
    }
    setResult({ receipt: done.receipt, preview: done.preview });
    if (done.receipt) { setDrop({ city: p, born: performance.now() }); loadCounts(); }
  }, [loadCounts]);
  const fly = useCallback((from: PlaceId, to: PlaceId) => {
    if (from === to || state.current.trip) return;
    setCard(null); setOverview(false); setPassport(false); setFlying({ from, to });
    state.current.path = []; state.current.goal = null;
    state.current.trip = { from, to, t: 0, dur: tripSeconds(from, to) };
  }, []);
  const journey = useCallback((assetId: string, receipt: Receipt | null) => {
    const { from, to } = journeyFor(assetId);
    pending.current = { receipt, to, preview: receipt ? null : "Chennai → Dubai" };
    setDrawer(null);
    setResult(null);
    fly(from, to);
  }, [fly]);
  // when a lock's days are over, the plane takes you there by itself
  const flyOnExpiry = useCallback(() => {
    if (pending.current || state.current.trip) return;
    const due = dueTravel(positions, travelled, Math.floor(Date.now() / 1000));
    if (!due?.product) return;
    const { from, to } = journeyFor(due.product.assetId);
    pending.current = { receipt: null, preview: null, to, positionId: due.id, travel: { label: due.product.label, to: PLACES[to].name, settled: due.product.settled, payout: due.payoutIfNow } };
    setDrawer(null); setResult(null); setTravel(null);
    fly(from, to);
  }, [positions, travelled, fly]);
  useEffect(() => { flyOnExpiry(); const t = setInterval(flyOnExpiry, 5_000); return () => clearInterval(t); }, [flyOnExpiry]);
  // a live flight lock pins the world to its route; otherwise only where you are (and where you fly) is open
  const lockRoute = visiblePlaces(positions, travelled, Math.floor(Date.now() / 1000), revealAll);
  const visible: Set<PlaceId> | null = revealAll ? null : lockRoute ?? new Set<PlaceId>([here, ...(flying ? [flying.to] : [])]);
  const go = useCallback((p: PlaceId) => { if (state.current.trip) return; const here = cityAt(state.current.pos); if (here !== p) { fly(here, p); return; } setCard(null); setOverview(false); setPassport(false); state.current.goal = p; state.current.path = route(state.current.pos, spotOf(p)); }, [fly, arrive]);
  useEffect(() => {
    if (!document.createElement("canvas").getContext("webgl2")) setWebgl(false);
    const q = new URLSearchParams(window.location.search);
    if (q.has("map")) setCard(null);
    const [from, to] = (q.get("fly") ?? "").split("-") as PlaceId[];
    if (IDS.includes(from) && IDS.includes(to)) fly(from, to);
  }, [fly]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const d: Record<string, V> = { ArrowUp: [-1, -1], w: [-1, -1], ArrowDown: [1, 1], s: [1, 1], ArrowLeft: [-1, 1], a: [-1, 1], ArrowRight: [1, -1], d: [1, -1] };
      const v = d[e.key];
      if (e.key === "Escape") { setDrawer(null); setCard(null); return; }
      if (e.key === "[" || e.key === "]") { turn(e.key === "[" ? -1 : 1); return; }
      if ((e.key === "e" || e.key === "E") && !e.metaKey && !e.ctrlKey && document.activeElement === document.body && !state.current.trip) { setCard(null); setDrawer(cityAt(state.current.pos)); return; }
      if (e.key === "Enter" && document.activeElement === document.body) { document.querySelector<HTMLElement>("[data-primary]")?.click(); return; }
      if (!v || state.current.trip) return;
      e.preventDefault();
      const [x, z] = state.current.pos, to: V = [x + v[0], z + v[1]];
      if (islandAt(to) && islandAt(to) === islandAt(state.current.pos)) { state.current.goal = null; state.current.path = [to]; setCard(null); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const place = card && card !== "intro" ? PLACES[card] : null;
  return (
    <div className="fixed inset-x-0 bottom-0 top-6 touch-none overflow-hidden bg-[#7fa5b0] text-[#2b2320]"
      onPointerDown={(e) => { if (e.target instanceof HTMLCanvasElement) drag.current = { x: e.clientX, y: e.clientY }; }}
      onPointerMove={onDrag} onPointerUp={() => { drag.current = null; }} onPointerLeave={() => { drag.current = null; }}
      onWheel={(e) => { if (e.target instanceof HTMLCanvasElement) { setOverview(false); setZoom((z) => Math.min(70, Math.max(8, z * (e.deltaY > 0 ? 0.9 : 1.1)))); } }}>
      {webgl ? <World visible={visible} paused={drawer !== null} counts={counts} drop={drop} onAgent={() => router.push("/agent")} night={night} state={state} zoom={zoom} overview={overview} onArrive={arrive} onGo={go} seen={seen} /> : <div className="grid h-full place-items-center p-6 text-center"><div className={`${chip} p-6`}>This browser can&apos;t draw the 3D world. <Link className="underline" href="/market">Open the market</Link></div></div>}
      <button onClick={() => setCard("intro")} className={`${chip} absolute left-4 top-3 z-30 flex w-64 items-center gap-2 px-4 py-3 font-title text-xl font-bold max-md:w-auto`}><Logo className="h-6 w-6 text-lock" />Latch</button>
      <nav className={`${chip} absolute right-4 top-4 z-30 flex items-center gap-1 px-2 py-1.5 text-sm font-semibold max-sm:top-20`}>
        {([["/market", "Market"], ["/positions", "My locks"], ["/agent", "Agent"], ["/stats", "Books"], ["/proof", "Proof"], ["/island", "Island"]] as const).map(([h, t]) => <Link key={h} href={h} className="rounded-lg px-2.5 py-1.5 hover:bg-[#f0e8d8]">{t}</Link>)}
        <WalletButton className="ml-1" />
      </nav>
      {!flying && !drawer && !card && !result && !travel && <button onClick={() => setDrawer(here)} className={`${chip} absolute bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 px-4 py-2.5 text-sm font-semibold max-md:hidden md:left-[calc(50%+8rem)]`}><kbd className="grid h-6 w-6 place-items-center rounded-md bg-ink text-xs text-surface">E</kbd>Open {PLACES[here].name} market</button>}
      {lockRoute && !flying && <div className={`${chip} pointer-events-none absolute left-1/2 top-16 z-20 max-w-sm -translate-x-1/2 px-4 py-2 text-center text-xs font-semibold md:left-[calc(50%+8rem)]`}>Your flight lock is live. The plane takes you when its days are over.</div>}
      <AnimatePresence>{result && <ReceiptCard receipt={result.receipt} preview={result.preview} onClose={() => setResult(null)} />}{travel && <ReceiptCard receipt={null} preview={null} travel={travel} onClose={() => setTravel(null)} />}</AnimatePresence>
      {!flying && !result && !travel && <Ticker />}
      <AnimatePresence>{drawer && <LocksDrawer key={drawer} city={drawer} onClose={() => setDrawer(null)} onLocked={(r) => { setDrawer(null); setResult({ receipt: r, preview: null }); setDrop({ city: here, born: performance.now() }); loadCounts(); }} onPreview={(id) => journey(id, null)} />}</AnimatePresence>
      <AnimatePresence mode="wait">
        {card && <motion.div key={card} initial={{ opacity: 0, y: 24, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }} className={`${chip} absolute left-4 right-4 z-30 p-6 max-md:bottom-24 md:left-auto md:right-24 md:top-1/3 md:w-[380px]`}>
          <button aria-label="Close" onClick={() => setCard(null)} className="absolute right-3 top-3 rounded-lg p-1 hover:bg-[#f0e8d8]"><X size={16} /></button>
          <h1 className={card === "intro" ? "pr-6 text-3xl leading-tight" : "pr-6 text-2xl font-bold"} style={card === "intro" ? { fontFamily: "var(--font-hero)" } : undefined}>{card && card !== "intro" && <Flag id={card} className="mr-2 inline-block h-5 w-7 align-middle" />}{place ? place.title : "You're home in Chennai."}</h1>
          <p className="mt-2 text-[#6b6155]">{place ? place.text : "The rest of the world is under cloud. Pick a place and fly there: the clouds open when you land."}</p>
          {!place && <p className="mt-2 text-sm text-[#8d8274]">Latch locks fares and rates. It doesn't sell tickets.</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {!place && <button onClick={() => fly(here, "dubai")} className="inline-flex items-center gap-1.5 rounded-xl border-b-4 border-[#6b351f] bg-lock px-4 py-2.5 font-semibold text-white"><Plane size={16} />Fly to Dubai</button>}
            {!place && <button onClick={() => setCard(null)} className="rounded-xl border-b-4 border-[#d5c4a8] bg-[#efe6d5] px-4 py-2.5 font-semibold">Look around</button>}
            {(card === "chennai" || card === "dubai") && <button onClick={() => fly(card, card === "chennai" ? "dubai" : "chennai")} className="inline-flex items-center gap-1.5 rounded-xl border-b-4 border-[#6b351f] bg-lock px-4 py-2.5 font-semibold text-white"><Plane size={16} />Fly to {card === "chennai" ? "Dubai" : "Chennai"}</button>}
            {card && card !== "intro" && place && place.href !== "/market" && <button onClick={() => { setDrawer(card); setCard(null); }} className="rounded-xl border-b-4 border-[#d5c4a8] bg-[#efe6d5] px-4 py-2.5 font-semibold">Live market</button>}
            {(place ? place.href : "/market") === "/market"
              ? <button data-primary onClick={() => { setDrawer(card && card !== "intro" ? card : here); setCard(null); }} className="inline-flex items-center gap-2 rounded-xl border-b-4 border-black bg-[#2b2320] px-4 py-2.5 font-semibold text-white">{place ? place.cta : "See live locks"}<kbd className="rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] max-sm:hidden">Enter</kbd></button>
              : <Link data-primary href={place!.href} className="inline-flex items-center gap-2 rounded-xl border-b-4 border-black bg-[#2b2320] px-4 py-2.5 font-semibold text-white">{place ? place.cta : "Open market"}<kbd className="rounded-md bg-white/15 px-1.5 py-0.5 text-[11px] max-sm:hidden">Enter</kbd></Link>}
          </div>
        </motion.div>}
      </AnimatePresence>
      <PlacesBar visible={lockRoute} onReveal={() => setRevealAll(true)} here={here} flyingTo={flying?.to ?? null} seen={seen} onPick={(id) => { setDrawer(null); setResult(null); if (id === here && !state.current.trip) { setOverview(false); setCard(id); } else go(id); }} />
      <button aria-label="How to play" onClick={() => setCard("intro")} className={`${chip} absolute right-4 top-20 z-20 p-3 max-sm:hidden`}><HelpCircle size={18} /></button>
      {flying && <div className={`${chip} absolute left-1/2 top-24 z-30 w-[min(360px,calc(100%-2rem))] -translate-x-1/2 p-4 sm:top-5`}>
        <div className="flex items-center justify-between font-title font-bold"><span>{PLACES[flying.from].name}</span><Plane size={18} className="rotate-45 text-lock" /><span>{PLACES[flying.to].name}</span></div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#e6dcc8]"><TripBar state={state} /></div>
        <p className="mt-2 text-xs text-[#8d8274]">Lock period over: check your payout. Latch pays cash if the price moved against you. It doesn&apos;t sell tickets or hold a seat.</p>
      </div>}
      <div className="absolute bottom-24 right-4 z-20 flex max-h-[calc(100%-14rem)] max-md:hidden flex-col flex-wrap-reverse gap-2">
        <button aria-label={revealAll ? "Cover the world in clouds" : "Remove the clouds"} aria-pressed={!revealAll} onClick={() => setRevealAll((v) => !v)} className={`${chip} p-3`}><Cloud size={18} /></button>
        <button aria-label={night ? "Day" : "Night"} aria-pressed={night} onClick={() => setNight((v) => !v)} className={`${chip} p-3`}>{night ? <Sun size={18} /> : <Moon size={18} />}</button>
        <button aria-label="Rotate left" onClick={() => turn(-1)} className={`${chip} p-3 max-sm:hidden`}><RotateCcw size={18} /></button>
        <button aria-label="Rotate right" onClick={() => turn(1)} className={`${chip} p-3 max-sm:hidden`}><RotateCw size={18} /></button>
        <button aria-label="Fullscreen" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())} className={`${chip} p-3 max-sm:hidden`}><Maximize size={18} /></button>
        <button aria-label="Back to the courier" onClick={() => { setOverview(false); setZoom(34); state.current.pan = [0, 0]; state.current.turn = 0; }} className={`${chip} p-3`}><LocateFixed size={18} /></button>
        <button aria-label="Whole map" aria-pressed={overview} onClick={() => { setOverview((v) => !v); setCard(null); }} className={`${chip} p-3 ${overview ? "text-lock" : ""}`}><MapIcon size={18} /></button>
        <button aria-label="Zoom in" onClick={() => { setOverview(false); setZoom((z) => Math.min(70, z + 6)); }} className={`${chip} p-3`}><Plus size={18} /></button>
        <button aria-label="Zoom out" onClick={() => { setOverview(false); setZoom((z) => Math.max(9, z - 4)); }} className={`${chip} p-3`}><Minus size={18} /></button>
      </div>
      <div className={`${chip} absolute bottom-4 right-4 z-30 hidden items-center gap-3 px-3 py-2 lg:flex`}>
        {[["Hedera", "/logos/hedera.svg"], ["ENS", "/logos/ens.svg"], ["Chainlink", "/logos/chainlink.svg"], ["SaucerSwap", "/logos/saucerswap.jpg"], ["USDC", "/logos/usdc.svg"]].map(([n, s]) => <img key={n} src={s} alt={n} title={n} className="h-6 w-6 rounded object-contain" />)}
      </div>
    </div>
  );
}
