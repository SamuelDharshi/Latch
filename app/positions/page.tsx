"use client";
import { Vignette } from "@/components/island/StaticIsland";
import { useEffect, useState } from "react";
import Link from "next/link";
import { burnerAddress, claimWithBurner } from "@/lib/burner";
import { timeLeft } from "@/components/useProducts";

type Pos = { id: number; notional: number; premium: number; reserved: number; claimed: boolean; live: number | null; payoutIfNow: number | null;
  product: { slug: string; label: string; direction: "up" | "down"; expiryTs: number; strikes: number[]; settled: boolean; cap: number; createdSpot?: number; assetId: string; quoteCcy?: string } | null };

export default function Positions() {
  const [list, setList] = useState<Pos[] | null>(null);
  const [vault, setVault] = useState<`0x${string}` | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [, tick] = useState(0);
  const [msg, setMsg] = useState<string | null>(null);
  async function load() {
    const [p, c] = await Promise.all([
      fetch(`/api/positions?owner=${burnerAddress()}`, { cache: "no-store" }).then((r) => r.json()),
      fetch("/api/products", { cache: "no-store" }).then((r) => r.json()),
    ]);
    setList(p.positions ?? []); setVault(c.vault);
  }
  useEffect(() => { load(); const a = setInterval(load, 15000); const b = setInterval(() => tick((x) => x + 1), 1000); return () => { clearInterval(a); clearInterval(b); }; }, []);
  async function claim(id: number) {
    if (!vault) return;
    setBusy(id); setMsg(null);
    try { const tx = await claimWithBurner(vault, id); setMsg(`Claimed. tx ${tx.slice(0, 10)}…`); await load(); } catch (e) { setMsg((e as Error).message.split("\n")[0]); } finally { setBusy(null); }
  }
  return (
    <div className="page space-y-3">
      <Vignette show={["airport","money"]} />
      <h1 className="text-2xl font-bold">My locks</h1>
      {msg && <div className="card text-sm">{msg}</div>}
      {!list && <div className="card animate-pulse text-slate-400">Loading…</div>}
      {list?.length === 0 && <div className="card">No locks yet. <Link href="/" className="underline">Lock a price</Link></div>}
      {list?.map((p) => (
        <div key={p.id} className="card space-y-1">
          <div className="flex items-center justify-between"><b>{p.product?.label ?? "Lock"} #{p.id}</b>
            <span className="text-xs text-slate-500">{p.product?.settled ? "settled" : p.product ? `${timeLeft(p.product.expiryTs)} left` : ""}</span></div>
          <div className="text-sm text-slate-600">Amount ${p.notional.toFixed(2)} · fee ${p.premium.toFixed(2)} · max payout ${p.reserved.toFixed(2)}</div>
          {p.product && p.live != null && <div className="text-sm">Locked at ~{(p.product.createdSpot ?? 0).toPrecision(6)} · {p.product.settled ? "settled at" : "live"} {p.live.toPrecision(6)} → payout {p.product.settled ? "" : "if settled now "}<b>${(p.payoutIfNow ?? 0).toFixed(2)}</b></div>}
          {p.claimed ? <div className="text-sm text-emerald-700">Paid out ✓</div> :
            p.product?.settled ? <button className="btn-primary w-full" disabled={busy === p.id} onClick={() => claim(p.id)}>{busy === p.id ? "Claiming…" : `Claim $${(p.payoutIfNow ?? 0).toFixed(2)}`}</button> : null}
        </div>
      ))}
    </div>
  );
}
