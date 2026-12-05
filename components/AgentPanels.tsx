"use client";
import { useEffect, useState } from "react";

type Risk = { balance: number; reserved: number; free: number; utilisation: number; loadBps: number; lowTreasury: boolean; paused: boolean };
type Appr = { requestId: string; productId: string; notional: number; buyer?: string; ts: number };

export function AgentPanels() {
  const [d, setD] = useState<{ risk: Risk | null; approvals: Appr[]; config: { maxTotalExposure: number; humanApprovalAbove: number; hedgeThreshold: number } } | null>(null);
  const [stats, setStats] = useState<{ revenue: { premiums: number }; costs: { total: number }; payouts: number; hedgePnl: number; net: number } | null>(null);
  const [token, setToken] = useState("");
  const [fare, setFare] = useState({ route: "fare-maa-dxb-eco", date: "", price: "", sha: "" });
  const [msg, setMsg] = useState<string | null>(null);
  async function load() {
    setD(await fetch("/api/decisions", { cache: "no-store" }).then((r) => r.json()).catch(() => null));
    setStats(await fetch("/api/stats", { cache: "no-store" }).then((r) => r.json()).catch(() => null));
  }
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, []);
  async function decide(requestId: string, approved: boolean) {
    const r = await fetch("/api/approve", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ requestId, approved, token }) });
    setMsg(r.ok ? `Request ${requestId.slice(0, 8)} ${approved ? "approved" : "denied"}.` : (await r.json()).error); load();
  }
  async function attest(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/attest", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, assetId: fare.route, departureDate: fare.date, price: Number(fare.price), screenshotSha256: fare.sha.toLowerCase() }) });
    const j = await r.json(); setMsg(r.ok ? `Attested ${j.observation.price} USD, evidence ${j.observation.evidence.slice(0, 20)}…` : j.error);
  }
  const r = d?.risk;
  const util = r ? Math.min(1, r.utilisation) : 0;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div className="card">
        <div className="label">Exposure</div>
        {r ? <>
          <div className="mt-1 text-2xl font-bold">{(util * 100).toFixed(1)}% <span className="text-sm font-normal text-slate-500">utilised</span></div>
          <div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-lock" style={{ width: `${util * 100}%` }} /></div>
          <div className="mt-2 text-sm text-slate-600">reserved {r.reserved.toFixed(2)} / vault {r.balance.toFixed(2)} USDC · free {r.free.toFixed(2)}</div>
          <div className="text-sm">load <b>{r.loadBps} bps</b> = 2500 + 5000·u² {r.lowTreasury && <span className="text-amber-700">(treasury below floor: max load, no new listings)</span>}</div>
          {r.paused && <div className="text-sm font-semibold text-rose-700">Vault paused</div>}
        </> : <div className="text-sm text-slate-400">vault not reachable</div>}
      </div>
      <div className="card">
        <div className="label">P&L (USDC)</div>
        {stats ? <div className="mt-1 grid grid-cols-2 gap-1 text-sm">
          <span>Premiums</span><b>+{stats.revenue.premiums.toFixed(2)}</b>
          <span>Payouts</span><b>−{stats.payouts.toFixed(2)}</b>
          <span>Costs (LLM, data)</span><b>−{stats.costs.total.toFixed(4)}</b>
          <span>Hedge P&L</span><b>{stats.hedgePnl.toFixed(4)}</b>
          <span className="font-semibold">Net</span><b className={stats.net >= 0 ? "text-emerald-700" : "text-rose-700"}>{stats.net.toFixed(2)}</b>
        </div> : <div className="text-sm text-slate-400">…</div>}
      </div>
      <div className="card sm:col-span-2">
        <div className="label">Human-approval queue (locks above {d?.config.humanApprovalAbove ?? 1000} USDC)</div>
        <input className="input mt-2 text-sm" type="password" placeholder="operator token" value={token} onChange={(e) => setToken(e.target.value)} />
        <ul className="mt-2 space-y-2">
          {(d?.approvals ?? []).length === 0 && <li className="text-sm text-slate-500">Nothing waiting.</li>}
          {d?.approvals.map((a) => (
            <li key={a.requestId} className="flex items-center justify-between gap-2 rounded-xl border p-2 text-sm">
              <span>{a.notional.toLocaleString()} USDC · {a.productId.slice(0, 10)}… · {a.buyer?.slice(0, 8)}</span>
              <span className="flex gap-2"><button className="btn-ghost py-1" onClick={() => decide(a.requestId, false)}>Deny</button><button className="btn-primary py-1" onClick={() => decide(a.requestId, true)}>Approve</button></span>
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={attest} className="card space-y-2 sm:col-span-2">
        <div className="label">Operator fare attestation (trusted operator, PRD §8.3)</div>
        <select aria-label="Route" className="input text-sm" value={fare.route} onChange={(e) => setFare({ ...fare, route: e.target.value })}><option value="fare-maa-dxb-eco">Chennai → Dubai</option><option value="fare-del-dxb-eco">Delhi → Dubai</option></select>
        <div className="grid grid-cols-3 gap-2">
          <input className="input text-sm" placeholder="departure YYYY-MM-DD" value={fare.date} onChange={(e) => setFare({ ...fare, date: e.target.value })} />
          <input className="input text-sm" placeholder="cheapest fare USD" value={fare.price} onChange={(e) => setFare({ ...fare, price: e.target.value })} />
          <input className="input text-sm mono" placeholder="screenshot sha256" value={fare.sha} onChange={(e) => setFare({ ...fare, sha: e.target.value })} />
        </div>
        <button className="btn-ghost w-full text-sm">Sign, archive & post hash to HCS</button>
      </form>
      {msg && <div className="card text-sm sm:col-span-2">{msg}</div>}
    </div>
  );
}
