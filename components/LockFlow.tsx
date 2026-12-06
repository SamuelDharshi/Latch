"use client";
// Quote → buy, usable as a page or inside the island panel. Works without any 3D.
import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import { TxLink } from "./TxLink";
import { timeLeft, type Catalogue, type P } from "./useProducts";
import { PayoutDisclosure } from "./PayoutDisclosure";
import { QuoteBreakdown } from "./QuoteBreakdown";
import { SourceBadge } from "./SourceBadge";
import { buyWithBurner, burnerAddress, connectedAddress, disconnectWallet, type SignedQuote } from "@/lib/burner";
import { yearsFromSecs } from "@/lib/pricing";

type QuoteResp =
  | { status: "ok"; quote: SignedQuote & { human: { premium: number; premiumPct: number; maxPayout: number; loadBps: number; spot: number } } }
  | { status: "pending-approval"; requestId: string }
  | { status: "refused"; reason: string };

const SIGN: Record<string, string> = { INR: "₹", NGN: "₦", JPY: "¥", CNY: "¥", EUR: "€" };

export function LockFlow({ p, data, initial, onLocked }: { p: P; data: Catalogue; initial?: number; onLocked?: (r: { tx: string; fee: number; maxPayout: number; notional: number }) => void }) {
  const [notional, setNotional] = useState<number>(initial || p.minNotional);
  const [q, setQ] = useState<QuoteResp | null>(null);
  const [requestId, setRequestId] = useState<string | undefined>();
  const [status, setStatus] = useState<string | null>(null);
  const [tx, setTx] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [poll, setPoll] = useState(0);
  const [own, setOwn] = useState(false);
  useEffect(() => setOwn(!!connectedAddress()), []);

  useEffect(() => {
    if (!(notional > 0)) return;
    setQ(null);
    const t = setTimeout(async () => {
      try {
        const r = await fetch("/api/quote", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ productId: p.productId, notional, buyer: burnerAddress(), requestId }) });
        const j = (await r.json()) as QuoteResp;
        setQ(j);
        if (j.status === "pending-approval") setRequestId(j.requestId);
      } catch { setQ({ status: "refused", reason: "could not reach the agent" }); }
    }, 400);
    return () => clearTimeout(t);
  }, [p.productId, notional, requestId, poll]);

  useEffect(() => {
    if (q?.status !== "pending-approval") return;
    const t = setInterval(() => setPoll((x) => x + 1), 10_000);
    return () => clearInterval(t);
  }, [q]);

  async function buy() {
    if (q?.status !== "ok") return;
    setErr(null); setStatus("Preparing…");
    try {
      const h = await buyWithBurner(data.vault, data.usd, q.quote, setStatus);
      setTx(h); setStatus(null); onLocked?.({ tx: h, fee: q.quote.human.premium, maxPayout: q.quote.human.maxPayout, notional });
    } catch (e) {
      const m = (e as Error).message;
      if (/not been authorized/i.test(m)) { disconnectWallet(); setErr("Your wallet has not allowed this site. Choose Connect wallet at the top and try again. " + (m.match(/\[step: [a-z]+\]/)?.[0] ?? "")); }
      else setErr(m.split("\n")[0].slice(0, 200));
      setStatus(null);
    }
  }

  const fx = p.class === "fx";
  const spot = q?.status === "ok" ? q.quote.human.spot : p.createdSpot ?? p.strikes[0];
  const premium = q?.status === "ok" ? q.quote.human.premium : null;

  if (tx) return (
    <div className="space-y-3">
      <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring" }} className="card">
        <h2 className="text-2xl">Locked.</h2>
        <p className="mt-1">{p.label}, for {timeLeft(p.expiryTs)}. If it moves against you, Latch pays up to ${(notional * p.cap).toFixed(2)}.</p>
        <div className="mt-2"><TxLink hash={tx} /></div>
      </motion.div>
      {p.route?.origin === "MAA" && <Link href="/?fly=chennai-dubai" className="btn-ghost w-full">Watch Chennai to Dubai</Link>}
      <Link href="/positions" className="btn-primary w-full">See my locks</Link>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2 text-sm"><span>{timeLeft(p.expiryTs)} left</span><SourceBadge source={p.source} evidenceHref={data.hcsTopic ? `https://hashscan.io/testnet/topic/${data.hcsTopic}` : undefined} /></div>
      <div className="card space-y-3">
        <label className="label" htmlFor={`n-${p.slug}`}>{fx ? "USD you're sending" : p.class === "fare" ? "Fare to lock (USD)" : "Amount (USD)"}</label>
        <input id={`n-${p.slug}`} type="number" inputMode="decimal" className="input text-xl" value={notional || ""} min={p.minNotional} max={p.maxNotional} onChange={(e) => { setRequestId(undefined); setNotional(Number(e.target.value)); }} />
        {fx && spot > 0 && <p className="text-lg"><b>{SIGN[p.quoteCcy ?? ""] ?? `${p.quoteCcy} `}{Math.round(notional * spot).toLocaleString()}</b> arrives, guaranteed within {(p.cap * 100).toFixed(0)}% (paid in steps).</p>}
        {p.class === "fare" && <p className="text-sm">If the cheapest {p.route?.origin}→{p.route?.destination} economy fare rises, we pay the difference in cash, up to {(p.cap * 100).toFixed(0)}%.</p>}
        {q?.status === "refused" && <p role="alert" className="rounded-xl bg-rose-50 p-2 text-sm text-rose-900">The agent declined: {q.reason}</p>}
        {q?.status === "pending-approval" && <p className="rounded-xl bg-amber-50 p-2 text-sm text-amber-900">A large lock waits for a human operator (request {q.requestId.slice(0, 8)}). This checks again automatically.</p>}
        <button className="btn-primary w-full py-4 text-xl" disabled={q?.status !== "ok" || !!status} onClick={buy}>{status ?? (premium != null ? `Lock for $${premium.toFixed(2)}` : q ? "Unavailable" : "Getting price…")}</button>
        {q?.status === "ok" && <p className="text-center text-xs">{(q.quote.human.premiumPct * 100).toFixed(2)}% of the amount. The fee is the most you can lose. Valid 2 minutes.</p>}
        {err && <p role="alert" className="rounded-xl bg-rose-50 p-2 text-sm text-rose-900">{err}</p>}
        <p className="text-xs opacity-80">{own ? "Paying from your connected wallet. It will ask you to approve the fee, then the lock." : "No wallet needed: this browser has its own wallet. To pay from your own, choose Connect wallet at the top."}</p>
      </div>
      {notional > 0 && spot > 0 && <PayoutDisclosure direction={p.direction} spot={spot} strikes={p.strikes} notional={notional} cap={p.cap} assetClass={p.class} quoteCcy={p.quoteCcy} />}
      {q?.status === "ok" && <QuoteBreakdown direction={p.direction} spot={spot} strikes={p.strikes} sigma={p.sigma} T={yearsFromSecs(p.expiryTs - Date.now() / 1000)} notional={notional} cap={p.cap} premium={q.quote.human.premium} loadBps={q.quote.human.loadBps} />}
      {p.source === "attested" && <p className="card text-xs"><b>Trusted operator.</b> Settles from our agent&apos;s signed observation of {fx ? "Coinbase's public exchange rate" : "a pinned fare query (route, date, economy, 1 adult, cheapest)"}. The evidence hash is on Hedera Consensus Service.</p>}
      {p.ensName && <p className="text-xs">ENS: <a className="underline" target="_blank" rel="noreferrer" href={`https://sepolia.app.ens.domains/${p.ensName}`}>{p.ensName}</a></p>}
    </div>
  );
}
