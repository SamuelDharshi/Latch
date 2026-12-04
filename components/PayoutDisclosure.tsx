// The §5.6 payout table, rendered honestly: pays in steps and stops at the cap.
import { payout as calc } from "@/lib/pricing";

type Props = { direction: "up" | "down"; spot: number; strikes: number[]; notional: number; cap: number; assetClass: string; quoteCcy?: string };

export function PayoutDisclosure({ direction, spot, strikes, notional, cap, assetClass, quoteCcy }: Props) {
  const n = strikes.length;
  const step = cap / n;
  const rn = (notional * cap) / n;
  const sign = direction === "up" ? 1 : -1;
  const moves = [0, step * 0.5, step * 1.5, step * 2.5, ...(n > 3 ? [step * 3.5] : []), cap * 1.5];
  const fx = assetClass === "fx";
  return (
    <div className="card">
      <div className="label mb-2">What you get back</div>
      <table className="w-full text-sm">
        <thead className="text-left text-slate-500">
          <tr><th className="py-1">{fx ? `${quoteCcy ?? "Amount"} arriving` : "Price moves"}</th><th>Latch pays</th><th>Your real loss</th><th>Gap</th></tr>
        </thead>
        <tbody>
          {moves.map((m) => {
            const S_T = spot * (1 + sign * m);
            const p = calc(direction, S_T, strikes, rn);
            const loss = notional * m;
            return (
              <tr key={m} className="border-t border-slate-100">
                <td className="py-1">{fx ? `${(m * 100).toFixed(1)}% less` : `+${(m * 100).toFixed(1)}%`}</td>
                <td className="font-semibold">${p.toFixed(2)}</td>
                <td>${loss.toFixed(2)}</td>
                <td className={loss - p > 0.005 ? "text-amber-700" : ""}>{loss - p > 0.005 ? `−$${(loss - p).toFixed(2)}` : "$0.00"}{m > cap ? " (above cap)" : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-xs text-slate-500">
        Pays in {n} steps of ${rn.toFixed(2)} (each {(step * 100).toFixed(2)}% move), and stops at the {(cap * 100).toFixed(0)}% cap. The fee you pay is the most you can lose.
        {assetClass === "fare" && " We pay cash if the fare rises. We don't book or hold a seat."}
      </p>
    </div>
  );
}
