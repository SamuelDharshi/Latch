import { Vignette } from "@/components/island/StaticIsland";
import { computeStats } from "@/agent/ledger";
import { TxLink } from "@/components/TxLink";
export const dynamic = "force-dynamic";

const tx = (h?: string) => (h ? <TxLink hash={h} /> : null);

export default async function Stats() {
  let s;
  try { s = await computeStats(); } catch (e) { return <div className="page">Stats unavailable: {(e as Error).message}</div>; }
  return (
    <div className="page space-y-4">
      <Vignette show={["agent","money"]} />
      <h1 className="text-2xl font-bold">Books</h1>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card"><div className="label">Revenue</div><div className="text-2xl font-bold">{s.revenue.premiums.toFixed(2)}</div><div className="text-xs text-slate-500">USDC premiums · {s.revenue.x402Count} paid x402 quotes ({s.revenue.x402Outside} from outside)</div></div>
        <div className="card"><div className="label">Costs + payouts</div><div className="text-2xl font-bold">{(s.costs.total + s.payouts).toFixed(2)}</div><div className="text-xs text-slate-500">payouts {s.payouts.toFixed(2)} · inputs {s.costs.total.toFixed(4)}</div></div>
        <div className="card"><div className="label">Net</div><div className={`text-2xl font-bold ${s.net >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{s.net.toFixed(2)}</div><div className="text-xs text-slate-500">incl. hedge P&L {s.hedgePnl.toFixed(4)}</div></div>
      </div>
      <div className="card">
        <div className="label">Who bought</div>
        <p className="text-sm">{s.locks.sold} locks · {s.locks.wallets} wallets · <b>{s.locks.outsideWallets} outside</b> vs {s.locks.teamWallets} team (from data/team-wallets.json). Outside premiums: <b>{s.revenue.outsidePremiums.toFixed(2)} USDC</b>. We never count our own test volume as organic.</p>
      </div>
      <div className="card text-sm">
        <div className="label mb-2">Ledger lines</div>
        <ul className="space-y-1">
          {s.lines.buys.map((b) => <li key={b.tx}>+{b.premium.toFixed(4)} premium from <span className="mono">{b.owner.slice(0, 8)}</span> {b.outside ? <b className="text-emerald-700">outside</b> : <span className="text-slate-400">team</span>} {tx(b.tx)}</li>)}
          {s.lines.x402.map((x, i) => <li key={`x${i}`}>+{x.amount} {x.unit} x402 fee {x.outside ? <b className="text-emerald-700">outside</b> : <span className="opacity-60">team</span>}: {x.memo} {tx(x.tx)}</li>)}
          {s.lines.claims.map((c) => <li key={c.tx}>−{c.payout.toFixed(4)} payout to <span className="mono">{c.owner.slice(0, 8)}</span> {tx(c.tx)}</li>)}
          {s.lines.costs.map((c, i) => <li key={`c${i}`}>−{c.usd.toFixed(5)} {c.kind}: {c.memo} {tx(c.tx)}</li>)}
          {s.lines.costPayments.map((c, i) => <li key={`p${i}`}>paid {c.usd.toFixed(4)} accrued costs from treasury {tx(c.tx)}</li>)}
          {s.lines.hedges.map((h, i) => <li key={`h${i}`}>hedge: {h.why} {tx(h.tx)}</li>)}
        </ul>
      </div>
      <div className="flex flex-wrap gap-3 text-xs">
        {s.links.agent && <a className="underline" href={s.links.agent}>agent account</a>}
        {s.links.vault && <a className="underline" href={s.links.vault}>vault</a>}
        {s.links.topic && <a className="underline" href={s.links.topic}>HCS topic</a>}
      </div>
    </div>
  );
}
