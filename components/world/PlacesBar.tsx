"use client";
// All thirteen places, always in reach. One click flies you there.
import { useState } from "react";
import { EyeOff, Home, MapPinned, Plane, X } from "lucide-react";
import { useFeed, fmtRate, shortName } from "../useFeed";
import { Flag } from "./Flag";
import { IDS, MARKETS, PLACES, type PlaceId } from "./map";

export const HOME: PlaceId = "chennai";

export function PlacesBar({ here, flyingTo, seen, onPick, visible, onReveal }: { here: PlaceId; flyingTo: PlaceId | null; seen: Set<PlaceId>; onPick: (id: PlaceId) => void; visible: Set<PlaceId> | null; onReveal: () => void }) {
  const { rows } = useFeed();
  const [open, setOpen] = useState(true);
  const order = [HOME, ...IDS.filter((i) => i !== HOME)];
  if (!open) return <button aria-label="Show places" onClick={() => setOpen(true)} className="absolute z-30 flex items-center gap-2 rounded-2xl border border-ink/10 bg-surface px-4 py-2.5 text-sm font-semibold shadow-xl max-md:bottom-2 max-md:left-2 md:left-4 md:top-20"><MapPinned size={16} />Places</button>;
  return (
    <nav aria-label="Places" className="absolute z-30 flex border border-ink/10 bg-surface shadow-xl max-md:inset-x-2 max-md:bottom-2 max-md:rounded-2xl md:bottom-4 md:left-4 md:top-20 md:w-64 md:flex-col md:rounded-[20px]">
      <div className="hidden items-center justify-between px-4 pb-2 pt-3 md:flex">
        <h2 className="text-base">Places</h2>
        <span className="mono ml-auto mr-2 text-xs text-clay">{seen.size}/{IDS.length} visited</span>
        <button aria-label="Close places" onClick={() => setOpen(false)} className="rounded-lg p-1 text-clay hover:bg-white"><X size={16} /></button>
      </div>
      {visible && <button onClick={onReveal} className="mx-2 mb-1 hidden items-center gap-2 rounded-xl bg-white px-3 py-2 text-left text-xs font-semibold md:flex"><EyeOff size={14} />Other countries are hidden while your flight lock is live. Show all</button>}
      <ul className="flex flex-1 gap-1 overflow-auto p-2 md:flex-col">
        {order.map((id) => {
          const rate = MARKETS[id].map((m) => rows.find((r) => r.id === m)).find((r) => r?.price != null);
          const current = id === here && !flyingTo;
          const covered = !!visible && !visible.has(id);
          return (
            <li key={id} className="shrink-0">
              <button disabled={covered} onClick={() => onPick(id)} aria-current={current ? "location" : undefined} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-white disabled:opacity-40 disabled:hover:bg-transparent ${current ? "bg-lock-soft" : ""} ${flyingTo === id ? "animate-pulse bg-lock-soft" : ""}`}>
                <Flag id={id} className="h-5 w-7 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block whitespace-nowrap text-sm font-semibold">{PLACES[id].name}</span>
                  <span className="mono block whitespace-nowrap text-[10px] text-clay">{covered ? "Hidden" : current ? "You are here" : rate ? `${shortName(rate)} ${fmtRate(rate.price!)}` : "Fly here"}</span>
                </span>
                {covered ? <EyeOff size={15} className="shrink-0 text-clay/60" /> : id === HOME ? <Home size={15} className="shrink-0 text-lock" /> : <Plane size={15} className={`shrink-0 ${seen.has(id) ? "text-lock" : "text-clay/60"}`} />}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
