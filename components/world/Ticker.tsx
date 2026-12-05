"use client";
import { useFeed, fmtRate, shortName } from "../useFeed";

export function Ticker() {
  const { rows } = useFeed();
  const live = rows.filter((r) => r.price != null);
  if (!live.length) return null;
  const line = live.map((r) => <span key={r.id} className="mx-4 inline-flex items-center gap-1.5"><b>{shortName(r)}</b><span className="mono">{fmtRate(r.price!)}</span><span className={`h-1.5 w-1.5 rounded-full ${r.status === "on-sale" ? "bg-emerald-500" : r.status === "refused" ? "bg-rose-500" : "bg-slate-400"}`} /></span>);
  return (
    <div className="absolute left-36 right-[470px] top-5 z-20 hidden overflow-hidden rounded-xl border-b-4 border-[#d9cdb8] bg-[#fbf7ef] py-2 text-xs shadow-lg lg:block" aria-label="Live market rates">
      <div className="ticker flex w-max whitespace-nowrap"><div>{line}</div><div aria-hidden>{line}</div></div>
    </div>
  );
}
