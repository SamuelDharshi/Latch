"use client";
// All thirteen places, always in reach. One click flies you there.
import { Home, Plane } from "lucide-react";
import { useFeed, fmtRate, shortName } from "../useFeed";
import { Flag } from "./Flag";
import { IDS, MARKETS, PLACES, type PlaceId } from "./map";

export const HOME: PlaceId = "chennai";

export function PlacesBar({ here, flyingTo, seen, onPick }: { here: PlaceId; flyingTo: PlaceId | null; seen: Set<PlaceId>; onPick: (id: PlaceId) => void }) {
  const { rows } = useFeed();
  const order = [HOME, ...IDS.filter((i) => i !== HOME)];
  return (
    <nav aria-label="Places" className="absolute z-30 flex border border-ink/10 bg-surface shadow-xl max-md:inset-x-2 max-md:bottom-2 max-md:rounded-2xl md:bottom-4 md:left-4 md:top-20 md:w-64 md:flex-col md:rounded-[20px]">
      <div className="hidden items-center justify-between px-4 pb-2 pt-3 md:flex">
        <h2 className="text-base">Places</h2>
        <span className="mono text-xs text-clay">{seen.size}/{IDS.length} visited</span>
      </div>
      <ul className="flex flex-1 gap-1 overflow-auto p-2 md:flex-col">
        {order.map((id) => {
          const rate = MARKETS[id].map((m) => rows.find((r) => r.id === m)).find((r) => r?.price != null);
          const current = id === here && !flyingTo;
          return (
            <li key={id} className="shrink-0">
              <button onClick={() => onPick(id)} aria-current={current ? "location" : undefined} className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2 text-left transition hover:bg-white ${current ? "bg-lock-soft" : ""} ${flyingTo === id ? "animate-pulse bg-lock-soft" : ""}`}>
                <Flag id={id} className="h-5 w-7 shrink-0" />
                <span className="min-w-0 flex-1">
                  <span className="block whitespace-nowrap text-sm font-semibold">{PLACES[id].name}</span>
                  <span className="mono block whitespace-nowrap text-[10px] text-clay">{current ? "You are here" : rate ? `${shortName(rate)} ${fmtRate(rate.price!)}` : "Fly here"}</span>
                </span>
                {id === HOME ? <Home size={15} className="shrink-0 text-lock" /> : <Plane size={15} className={`shrink-0 ${seen.has(id) ? "text-lock" : "text-clay/60"}`} />}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
