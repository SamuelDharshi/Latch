"use client";
import Link from "next/link";
import { fmtRate, shortName, type Feed } from "./useFeed";
import type { FeedRow } from "@/lib/feed";

const chip = { "on-sale": "bg-emerald-100 text-emerald-800", listable: "bg-sky-100 text-sky-800", refused: "bg-rose-100 text-rose-800", waiting: "bg-amber-100 text-amber-800", unavailable: "bg-slate-100 text-slate-600" };
const word = { "on-sale": "On sale", listable: "Not listed", refused: "Agent refused", waiting: "Waiting", unavailable: "No feed" };

function Spark({ v }: { v: number[] }) {
  if (v.length < 2) return <div className="h-6 text-[11px] text-[#8d8274]">collecting live ticks…</div>;
  const lo = Math.min(...v), hi = Math.max(...v), span = hi - lo || 1;
  const pts = v.map((x, i) => `${(i / (v.length - 1)) * 100},${hi === lo ? 12 : 22 - ((x - lo) / span) * 20}`).join(" ");
  return <svg viewBox="0 0 100 24" preserveAspectRatio="none" className="h-6 w-full text-lock" aria-hidden><polyline points={pts} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" /></svg>;
}

export function FeedRowCard({ r, history, onLock, onPreview }: { r: FeedRow; history: Feed["history"]; onLock?: (productId: string) => void; onPreview?: () => void }) {
  const h = history[r.id] ?? [];
  const change = h.length > 1 ? ((h[h.length - 1] - h[0]) / h[0]) * 100 : 0;
  return (
    <div className="rounded-xl border border-[#e6dcc8] border-b-4 bg-white/70 p-4">
      <div className="flex items-center justify-between gap-2"><span className="font-title font-bold">{shortName(r)}</span><span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${chip[r.status]}`}>{word[r.status]}</span></div>
      <div className="mono mt-1 flex items-baseline justify-between"><span className="text-xl">{r.price != null ? fmtRate(r.price) : "—"}</span>{h.length > 1 && <span className={`text-xs ${change < 0 ? "text-rose-700" : "text-emerald-700"}`}>{change >= 0 ? "+" : ""}{change.toFixed(3)}% this visit</span>}</div>
      {r.price != null && <Spark v={h} />}
      <div className="mt-1 text-xs text-[#6b6155]">{r.feePct != null ? `${r.tenorDays}-day fee ${r.feePct.toFixed(2)}%${r.status === "refused" ? ": outside the 0.5–4% rule" : ""}` : r.note}</div>
      {r.status === "on-sale" && r.productId && (onLock ? <button onClick={() => onLock(r.productId!)} className="mt-2 block rounded-lg border-b-4 border-[#6b351f] bg-lock py-2 text-center text-sm font-semibold text-white w-full">Lock it</button> : <Link href={`/lock/${r.productId}`} className="mt-2 block rounded-lg border-b-4 border-[#6b351f] bg-lock py-2 text-center text-sm font-semibold text-white">Lock it</Link>)}
      {r.kind === "fare" && r.status !== "on-sale" && onPreview && <button onClick={onPreview} className="mt-2 w-full rounded-lg border border-[#d5c4a8] bg-white py-2 text-sm font-semibold">Preview the flight (nothing is bought)</button>}
    </div>
  );
}
