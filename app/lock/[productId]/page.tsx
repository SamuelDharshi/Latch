"use client";
import { use, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import { TxLink } from "@/components/TxLink";
import { useCatalogue, timeLeft } from "@/components/useProducts";
import { PayoutDisclosure } from "@/components/PayoutDisclosure";
import { QuoteBreakdown } from "@/components/QuoteBreakdown";
import { SourceBadge } from "@/components/SourceBadge";
import { buyWithBurner, burnerAddress, type SignedQuote } from "@/lib/burner";
import { yearsFromSecs } from "@/lib/pricing";

type QuoteResp =
  | { status: "ok"; quote: SignedQuote & { human: { premium: number; premiumPct: number; maxPayout: number; loadBps: number; spot: number } } }
  | { status: "pending-approval"; requestId: string }
  | { status: "refused"; reason: string };

export default function LockPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = use(params);
  const sp = useSearchParams();
  const { data } = useCatalogue();
  const p = useMemo(() => data?.products.find((x) => x.productId.toLowerCase() === productId.toLowerCase() || x.slug === productId), [data, productId]);
  const [notional, setNotional] = useState<number>(Number(sp.get("notional")) || 0);
  const [q, setQ] = useState<QuoteResp | null>(null);
  const [requestId, setRequestId] = useState<string | undefined>();
  const [status, setStatus] = useState<string | null>(null);
  const [tx, setTx] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [poll, setPoll] = useState(0);
  const [step, setStep] = useState<"amount" | "review">("amount");

  useEffect(() => { if (p && !notional) setNotional(p.class === "fx" ? 20 : p.class === "fare" ? 10 : 20); }, [p, notional]);

  useEffect(() => {
    if (!p || !(notional > 0)) return;
    setQ(null);
    const t = setTimeout(async () => {
      const r = await fetch("/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: p.productId, notional, buyer: burnerAddress(), requestId }) });
      const j = (await r.json()) as QuoteResp;
      setQ(j);
      if (j.status === "pending-approval") setRequestId(j.requestId);
    }, 400);
    return () => clearTimeout(t);
  }, [p, notional, requestId, poll]);

  // poll while waiting for operator approval
  useEffect(() => {
    if (q?.status !== "pending-approval") return;
    const t = setInterval(() => setPoll((x) => x + 1), 10_000);
    return () => clearInterval(t);
  }, [q]);

  async function buy() {
    if (!data || q?.status !== "ok") return;
    setErr(null); setStatus("Preparing…");
    try {
      const h = await buyWithBurner(data.vault, data.usd, q.quote, setStatus);
      setTx(h); setStatus(null);
    } catch (e) {
      setErr((e as Error).message.split("\n")[0].slice(0, 200)); setStatus(null);
    }
  }

  if (!data) return <div className="page"><div className="card animate-pulse text-slate-400">Loading…</div></div>;
  if (!p) return <div className="page"><div className="card">This lock is no longer live. <Link className="underline" href="/market">Open market</Link></div></div>;

  const fx = p.class === "fx";
  const spot = q?.status === "ok" ? q.quote.human.spot : p.createdSpot ?? p.strikes[0];
  const premium = q?.status === "ok" ? q.quote.human.premium : null;

  if (tx) return (
    <div className="page space-y-3">
      <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring" }} className="card border-lock bg-lock-soft">
        <h1 className="text-3xl font-bold">Locked.</h1>
        <p className="mt-1">{p.label}, for {timeLeft(p.expiryTs)}. If it moves against you, Latch pays up to ${(notional * p.cap).toFixed(2)}.</p>
        <div className="mt-2"><TxLink hash={tx} /></div>
      </motion.div>
      {p.route?.origin === "MAA" && <Link href="/?fly=chennai-dubai" className="btn-ghost w-full">Watch Chennai to Dubai</Link>}
      <Link href="/positions" className="btn-primary w-full">See my locks</Link>
    </div>
  );

  return (
    <div className="page space-y-4">
      <div>
        <h1 className="text-2xl font-bold">{p.label}{p.demo && <span className="ml-2 rounded bg-amber-100 px-2 text-sm text-amber-800">DEMO product</span>}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <span>Window: {timeLeft(p.expiryTs)}</span>
          <SourceBadge source={p.source} evidenceHref={data.hcsTopic ? `https://hashscan.io/testnet/topic/${data.hcsTopic}` : undefined} />
        </div>
      </div>

      <div className="flex gap-1 text-sm" role="tablist">
        {(["amount", "review"] as const).map((s, i) => <button key={s} role="tab" aria-selected={step === s} onClick={() => setStep(s)} className={`rounded-lg px-3 py-1.5 font-medium capitalize ${step === s ? "bg-ink text-white" : "text-slate-600"}`}>{i + 1}. {s}</button>)}
      </div>

      {step === "amount" && <div className="card space-y-3">
        <label className="label" htmlFor="n">{fx ? "USD you're sending" : p.class === "fare" ? "Fare you want to lock (USD)" : "Amount (USD)"}</label>
        <input id="n" type="number" inputMode="decimal" className="input text-xl" value={notional || ""} min={p.minNotional} max={p.maxNotional} onChange={(e) => { setRequestId(undefined); setNotional(Number(e.target.value)); }} />
        {fx && spot > 0 && (
          <p className="text-lg"><b>{p.quoteCcy === "INR" ? "₹" : p.quoteCcy === "NGN" ? "₦" : ""}{Math.round(notional * spot).toLocaleString()}</b> arrives, guaranteed within {(p.cap * 100).toFixed(0)}% (paid in steps).</p>
        )}
        {p.class === "fare" && <p className="text-sm text-slate-600">If the cheapest {p.route?.origin}→{p.route?.destination} economy fare rises, we pay you the difference in cash, up to {(p.cap * 100).toFixed(0)}%.</p>}
        {q?.status === "refused" && <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-800">The agent declined: {q.reason}</p>}
        {q?.status === "pending-approval" && <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-800">This is a large lock, so a human operator must approve it first (request {q.requestId.slice(0, 8)}). This page checks again automatically.</p>}
        {step === "amount" && <button className="btn-primary w-full text-lg" disabled={q?.status !== "ok"} onClick={() => setStep("review")}>{premium != null ? `Review: fee ${premium.toFixed(2)}` : q ? "Unavailable" : "Getting price…"}</button>}
      </div>}

      {step === "review" && <div className="card space-y-3">
        {q?.status !== "ok" && <p className="text-sm text-slate-600">Waiting for a quote…</p>}
        <button className="btn-primary w-full text-lg" disabled={q?.status !== "ok" || !!status} onClick={buy}>
          {status ?? (premium != null ? `Lock for $${premium.toFixed(2)}` : q ? "Unavailable" : "Getting price…")}
        </button>
        {q?.status === "ok" && <p className="text-center text-xs text-slate-500">{(q.quote.human.premiumPct * 100).toFixed(2)}% of the amount. This fee is the most you can lose. The quote is valid for 2 minutes.</p>}
        {err && <p className="rounded-lg bg-rose-50 p-2 text-sm text-rose-800">{err}</p>}
        <p className="text-[11px] text-slate-400">No wallet needed: a testnet wallet in this browser is funded with a little testnet HBAR and USDC.</p>
      </div>}

      {step === "review" && notional > 0 && spot > 0 && <PayoutDisclosure direction={p.direction} spot={spot} strikes={p.strikes} notional={notional} cap={p.cap} assetClass={p.class} quoteCcy={p.quoteCcy} />}
      {step === "review" && q?.status === "ok" && <QuoteBreakdown direction={p.direction} spot={spot} strikes={p.strikes} sigma={p.sigma} T={yearsFromSecs(p.expiryTs - Date.now() / 1000)} notional={notional} cap={p.cap} premium={q.quote.human.premium} loadBps={q.quote.human.loadBps} />}
      {p.source === "attested" && (
        <p className="card text-xs text-slate-600">
          <b>Trusted operator.</b> This lock settles from our agent&apos;s signed observation of {p.class === "fx" ? "Coinbase's public exchange rate" : "a pinned fare query (route, date, economy, 1 adult, cheapest)"}. The evidence hash is on Hedera Consensus Service.
        </p>
      )}
      {p.ensName && <p className="text-xs text-slate-400">ENS: <a className="underline" target="_blank" rel="noreferrer" href={`https://sepolia.app.ens.domains/${p.ensName}`}>{p.ensName}</a> (expires with the lock)</p>}
    </div>
  );
}
