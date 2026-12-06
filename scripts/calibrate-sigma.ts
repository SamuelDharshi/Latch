// Compares each FX asset's configured sigma with the annualised volatility of the last year of ECB daily rates
// (Frankfurter, free, no key). Read-only: prints a table; it never edits config. NGN, AED, TWD, VND are not in the ECB set.
import { ASSETS } from "@/config/assets";

const end = new Date(), start = new Date(end.getTime() - 365 * 864e5);
const day = (d: Date) => d.toISOString().slice(0, 10);

async function series(ccy: string): Promise<number[] | null> {
  const r = await fetch(`https://api.frankfurter.dev/v1/${day(start)}..${day(end)}?base=USD&symbols=${ccy}`, { signal: AbortSignal.timeout(15000) });
  if (!r.ok) return null;
  const j = (await r.json()) as { rates: Record<string, Record<string, number>> };
  const v = Object.keys(j.rates).sort().map((d) => j.rates[d][ccy]).filter((x) => x > 0);
  return v.length > 30 ? v : null;
}

(async () => {
  console.log("asset".padEnd(14), "ccy", "configured", "realised(1y)", "verdict");
  for (const a of ASSETS.filter((x) => x.class === "fx" && x.quoteCcy)) {
    const v = await series(a.quoteCcy!);
    if (!v) { console.log(a.id.padEnd(14), a.quoteCcy, a.sigma.toFixed(3).padStart(10), "n/a (not in ECB set)"); continue; }
    const rets = v.slice(1).map((x, i) => Math.log(x / v[i]));
    const m = rets.reduce((s, x) => s + x, 0) / rets.length;
    const sd = Math.sqrt(rets.reduce((s, x) => s + (x - m) ** 2, 0) / (rets.length - 1));
    const real = sd * Math.sqrt(252);
    console.log(a.id.padEnd(14), a.quoteCcy, a.sigma.toFixed(3).padStart(10), real.toFixed(3).padStart(12), real > a.sigma ? "configured is BELOW realised: under-priced" : "configured covers realised");
  }
})();
