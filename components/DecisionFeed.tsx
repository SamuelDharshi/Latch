"use client";
import { useEffect, useState } from "react";

type D = { kind: string; why: string; ts: number; tx?: string; productId?: string; evidence?: string; seq?: number; decision?: Record<string, unknown>; inputs?: Record<string, unknown> };
const color: Record<string, string> = { quote: "bg-teal-50 text-teal-800", refuse: "bg-rose-50 text-rose-800", list: "bg-indigo-50 text-indigo-800", hedge: "bg-violet-50 text-violet-800", settle: "bg-emerald-50 text-emerald-800", payout: "bg-emerald-50 text-emerald-800", ledger: "bg-slate-100 text-slate-700", "approval-request": "bg-amber-50 text-amber-800", approval: "bg-amber-50 text-amber-800", attest: "bg-amber-50 text-amber-800", proposal: "bg-sky-50 text-sky-800" };

export function DecisionFeed({ initial, topic }: { initial: D[]; topic?: string }) {
  const [items, setItems] = useState(initial);
  const [filter, setFilter] = useState<string>("all");
  useEffect(() => {
    const t = setInterval(async () => {
      const r = await fetch("/api/decisions", { cache: "no-store" }).then((x) => x.json()).catch(() => null);
      if (r?.decisions) setItems(r.decisions);
    }, 8000);
    return () => clearInterval(t);
  }, []);
  const kinds = ["all", "quote", "refuse", "list", "hedge", "settle", "payout", "ledger"];
  const shown = items.filter((d) => filter === "all" || d.kind === filter);
  return (
    <div className="card">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="label">Decision log {topic ? <a className="underline" target="_blank" rel="noreferrer" href={`https://hashscan.io/testnet/topic/${topic}`}>HCS {topic}</a> : "(local mirror)"}</div>
        <div className="flex flex-wrap gap-1">{kinds.map((k) => <button key={k} onClick={() => setFilter(k)} className={`rounded-full px-2 py-0.5 text-xs ${filter === k ? "bg-ink text-white" : "bg-slate-100"}`}>{k}</button>)}</div>
      </div>
      <ul className="space-y-2">
        {shown.length === 0 && <li className="text-sm text-slate-500">No decisions yet.</li>}
        {shown.map((d, i) => (
          <li key={`${d.seq ?? i}-${d.ts}`} className="rounded-xl border border-slate-100 p-2 text-sm">
            <div className="flex items-center gap-2">
              <span className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${color[d.kind] ?? "bg-slate-100"}`}>{d.kind}</span>
              <span className="text-xs text-slate-500">{new Date(d.ts * 1000).toLocaleString()}</span>
              {d.seq != null && <span className="text-[11px] text-slate-400">#{d.seq}</span>}
            </div>
            <div className="mt-1">{d.why}</div>
            <div className="mt-1 flex flex-wrap gap-3 text-xs">
              {d.tx && <a className="text-lock underline" target="_blank" rel="noreferrer" href={d.tx.startsWith("0x") ? `https://hashscan.io/testnet/transaction/${d.tx}` : `https://hashscan.io/testnet/transaction/${d.tx}`}>tx ↗</a>}
              {d.evidence && <span className="mono text-slate-400">{d.evidence.slice(0, 22)}…</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
