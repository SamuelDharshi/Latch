"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function ConciergeBox() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();
  async function go(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await fetch("/api/concierge", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) });
      const j = await r.json();
      if (!j.ok) { setMsg(j.reason ?? "Couldn't understand that."); return; }
      if (!j.product) { setMsg(`${j.proposal.explanation} No live product matches yet: the agent lists new ones each cycle.`); return; }
      setMsg(`${j.proposal.explanation} (${j.via === "llm" ? "understood by the concierge" : "matched by rules"})`);
      router.push(`/lock/${j.product.productId}?notional=${j.proposal.notional}`);
    } finally { setBusy(false); }
  }
  return (
    <form onSubmit={go} className="card space-y-2">
      <label className="label" htmlFor="c">Where are you flying, or where are you sending money?</label>
      <div className="flex gap-2">
        <input id="c" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="flying Delhi to Dubai on 14 Jan" />
        <button className="btn-primary" disabled={busy || text.length < 3}>{busy ? "…" : "Go"}</button>
      </div>
      {msg && <p className="text-sm text-slate-600">{msg}</p>}
      <p className="text-[11px] text-slate-400">The AI only picks the product. Prices come from deterministic code.</p>
    </form>
  );
}
