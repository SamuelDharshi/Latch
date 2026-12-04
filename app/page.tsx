"use client";
import Link from "next/link";
import { ConciergeBox } from "@/components/ConciergeBox";
import { useCatalogue, timeLeft, type P } from "@/components/useProducts";

function Card({ p }: { p: P }) {
  const fx = p.class === "fx";
  return (
    <Link href={`/lock/${p.productId}`} className="card block transition hover:border-lock">
      <div className="flex items-center justify-between">
        <div className="font-semibold">{p.label}{p.demo && <span className="ml-2 rounded bg-amber-100 px-1.5 text-[11px] text-amber-800">DEMO</span>}</div>
        <span className="text-xs text-slate-500">{timeLeft(p.expiryTs)} window</span>
      </div>
      <div className="mt-1 text-sm text-slate-600">
        {p.class === "fare" && "Pays you cash if the fare rises before you book."}
        {fx && `Guarantees what arrives in ${p.quoteCcy}, up to ${(p.cap * 100).toFixed(0)}%.`}
        {p.class === "crypto" && `Pays if HBAR rises, up to ${(p.cap * 100).toFixed(0)}%.`}
      </div>
      <div className="mt-2 text-xs text-slate-400">{p.ensName ?? p.slug}</div>
    </Link>
  );
}

export default function Home() {
  const { data, error } = useCatalogue();
  const prods = data?.products ?? [];
  const primary = prods.filter((p) => p.tier === "primary");
  const demo = prods.filter((p) => p.tier === "harness");
  return (
    <div className="space-y-5">
      <section className="pt-4">
        <h1 className="text-3xl font-extrabold leading-tight">Lock today&apos;s price.<br />Pay a little. Buy later.</h1>
        <p className="mt-2 text-slate-600">A flight you haven&apos;t booked, or the money your family receives next payday. If the price moves against you, Latch pays the difference.</p>
      </section>
      <ConciergeBox />
      {error && <div className="card text-rose-700">Couldn&apos;t load products: {error}</div>}
      {!data && !error && <div className="card animate-pulse text-slate-400">Reading the catalogue from ENS…</div>}
      {data && (
        <>
          <section className="space-y-3">
            <div className="label">Flight fares & money home</div>
            {primary.length === 0 && <div className="card text-sm text-slate-500">No live locks right now. The agent lists them each cycle.</div>}
            {primary.map((p) => <Card key={p.productId} p={p} />)}
          </section>
          <section className="space-y-3">
            <div className="flex items-center gap-2"><div className="h-px flex-1 bg-slate-200" /><span className="label">Live demo</span><div className="h-px flex-1 bg-slate-200" /></div>
            {demo.map((p) => <Card key={p.productId} p={p} />)}
            {demo.length === 0 && <div className="text-xs text-slate-400">No HBAR demo product live.</div>}
          </section>
          <p className="text-xs text-slate-400">Catalogue discovered via {prods[0]?.discoveredVia === "ens" ? `ENS (${data.ensRoot})` : "vault events (ENS not configured)"}.</p>
        </>
      )}
    </div>
  );
}
