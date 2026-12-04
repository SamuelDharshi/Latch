import { digital } from "@/lib/pricing";

export function QuoteBreakdown({ direction, spot, strikes, sigma, T, notional, cap, premium, loadBps }: { direction: "up" | "down"; spot: number; strikes: number[]; sigma: number; T: number; notional: number; cap: number; premium: number; loadBps: number }) {
  const rn = (notional * cap) / strikes.length;
  const rows = strikes.map((K) => ({ K, d: digital(direction, spot, K, sigma, T) }));
  const fair = rows.reduce((a, r) => a + rn * r.d, 0);
  return (
    <details className="card text-sm">
      <summary className="cursor-pointer font-semibold">How the fee is computed</summary>
      <table className="mt-2 w-full mono text-xs">
        <thead className="text-left text-slate-500"><tr><th>rung</th><th>strike</th><th>P(pays)</th><th>cost</th></tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}><td>{i}</td><td>{r.K.toPrecision(6)}</td><td>{r.d.toFixed(4)}</td><td>${(rn * r.d).toFixed(4)}</td></tr>)}</tbody>
      </table>
      <p className="mt-2 text-xs text-slate-600">fair ${fair.toFixed(4)} × (1 + load {loadBps / 100}%) × 1.02 protocol fee ≈ <b>${premium.toFixed(4)}</b>. σ={sigma}, the load rises with vault utilisation, and an LLM never sets any of this.</p>
    </details>
  );
}
