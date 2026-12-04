// fare-v1: pinned, reproducible fare query (PRD §8.2).
// Provider: SerpApi Google Flights (paid per call) when SERPAPI_KEY is set. Otherwise the operator
// manual-attestation path (PRD §8.3 option 2) supplies observations via /agent.
import { z } from "zod";

export type FareQuery = {
  origin: string; destination: string; departureDate: string; cabin: "economy"; pax: 1; currency: "USD"; selection: "cheapest";
};

export const FARE_COST_USD = Number(process.env.SERPAPI_COST_PER_CALL_USD ?? "0.015");

const flight = z.object({ price: z.number().positive() }).passthrough();
export const serpSchema = z.object({
  search_metadata: z.object({ id: z.string(), status: z.string() }).passthrough(),
  best_flights: z.array(flight).optional(),
  other_flights: z.array(flight).optional(),
}).passthrough();

export function cheapest(raw: unknown): number {
  const j = serpSchema.parse(raw);
  const prices = [...(j.best_flights ?? []), ...(j.other_flights ?? [])].map((f) => f.price);
  if (!prices.length) throw new Error("no fares in payload");
  return Math.min(...prices);
}

export async function fetchFare(q: FareQuery): Promise<{ raw: string; price: number }> {
  const key = process.env.SERPAPI_KEY;
  if (!key) throw new Error("SERPAPI_KEY not set — use manual attestation (PRD §8.3 option 2)");
  const u = new URL("https://serpapi.com/search.json");
  u.searchParams.set("engine", "google_flights");
  u.searchParams.set("departure_id", q.origin);
  u.searchParams.set("arrival_id", q.destination);
  u.searchParams.set("outbound_date", q.departureDate);
  u.searchParams.set("type", "2"); // one-way
  u.searchParams.set("travel_class", "1"); // economy
  u.searchParams.set("adults", "1");
  u.searchParams.set("currency", q.currency);
  u.searchParams.set("api_key", key);
  const r = await fetch(u, { cache: "no-store" });
  const raw = await r.text();
  if (!r.ok) throw new Error(`fare provider ${r.status}: ${raw.slice(0, 200)}`);
  return { raw, price: cheapest(JSON.parse(raw)) };
}
