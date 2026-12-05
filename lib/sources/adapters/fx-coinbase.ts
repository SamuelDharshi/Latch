// fx-coinbase: public USD exchange rates (no key). Trusted-operator source: the agent archives the raw
// response, posts its sha256 to HCS and signs the settlement.
import { z } from "zod";

export const coinbaseSchema = z.object({ data: z.object({ currency: z.literal("USD"), rates: z.record(z.string(), z.string()) }) }).passthrough();
export const fxPayload = z.object({ kind: z.literal("fx-coinbase"), quote: z.string(), fetchedAt: z.number().int(), response: coinbaseSchema });

export function rateOf(response: unknown, quote: string): number {
  const v = Number(coinbaseSchema.parse(response).data.rates[quote]);
  if (!(v > 0)) throw new Error("no rate for " + quote);
  return v;
}

export async function fetchUsdRates(): Promise<unknown> {
  const r = await fetch("https://api.coinbase.com/v2/exchange-rates?currency=USD", { cache: "no-store" });
  if (!r.ok) throw new Error("coinbase " + r.status);
  return r.json();
}

export async function fetchFx(quote: string): Promise<{ raw: string; price: number; ts: number }> {
  const response = await fetchUsdRates();
  const price = rateOf(response, quote);
  const ts = Math.floor(Date.now() / 1000);
  // keep only the rate we use, so the archived evidence stays small and readable
  const slim = { data: { currency: "USD", rates: { [quote]: String(price) } } };
  return { raw: JSON.stringify({ kind: "fx-coinbase", quote, fetchedAt: ts, response: slim }), price, ts };
}

/** USD price of a crypto ticker, used only to cross-check the on-chain oracle before quoting. */
export async function referenceUsd(ticker: string): Promise<number> {
  return 1 / rateOf(await fetchUsdRates(), ticker);
}
