// AttestedSource (PRD §8.2): trusted-operator observations with archived evidence + HCS hash.
import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { sha256 } from "@/lib/hcs";
import { assetById } from "@/config/assets";
import { fetchFare, FARE_COST_USD, type FareQuery, cheapest } from "./adapters/fare-v1";
import { fetchFx, fxPayload, rateOf } from "./adapters/fx-coinbase";
import type { Observation, PriceSource } from "./types";

const dir = (assetId: string) => path.join(process.cwd(), "data", "attestations", assetId);

export const manualSchema = z.object({
  kind: z.literal("manual"),
  assetId: z.string(),
  query: z.record(z.string(), z.union([z.string(), z.number()])),
  price: z.number().positive(),
  currency: z.literal("USD"),
  screenshotSha256: z.string().regex(/^[0-9a-f]{64}$/),
  operator: z.string(),
  observedAt: z.number().int(),
});

export function pinnedQuery(assetId: string, departureDate: string): FareQuery {
  const a = assetById(assetId);
  if (!a.route) throw new Error(`${assetId} has no route`);
  return { origin: a.route.origin, destination: a.route.destination, departureDate, cabin: "economy", pax: 1, currency: "USD", selection: "cheapest" };
}

export function archive(assetId: string, ts: number, raw: string): { file: string; evidence: string } {
  fs.mkdirSync(dir(assetId), { recursive: true });
  const file = path.join(dir(assetId), `${ts}.json`);
  fs.writeFileSync(file, raw);
  return { file: path.relative(process.cwd(), file), evidence: sha256(raw) };
}

/** §8.5: payload must re-hash to the evidence and pass schema validation. */
export function verifyArchived(assetId: string, ts: number, evidence: string): { ok: boolean; reason?: string; price?: number } {
  let raw: string;
  try { raw = fs.readFileSync(path.join(dir(assetId), `${ts}.json`), "utf8"); } catch { return { ok: false, reason: "archive missing" }; }
  if (sha256(raw) !== evidence) return { ok: false, reason: "hash mismatch with archive" };
  try {
    const j = JSON.parse(raw);
    if (j.kind === "fx-coinbase") { const f = fxPayload.parse(j); return { ok: true, price: rateOf(f.response, f.quote) }; }
    if (j.kind === "manual") return { ok: true, price: manualSchema.parse(j).price };
    return { ok: true, price: cheapest(j) };
  } catch (e) {
    return { ok: false, reason: `schema: ${(e as Error).message.slice(0, 120)}` };
  }
}

/** Raw archived payload for one observation, or null when this machine does not hold it. */
export function readArchived(assetId: string, ts: number): string | null {
  try { return fs.readFileSync(path.join(dir(assetId), `${ts}.json`), "utf8"); } catch { return null; }
}

export function latestArchived(assetId: string): { ts: number; raw: string } | null {
  try {
    const files = fs.readdirSync(dir(assetId)).filter((f) => f.endsWith(".json")).sort();
    const f = files.at(-1);
    if (!f) return null;
    return { ts: Number(f.replace(".json", "")), raw: fs.readFileSync(path.join(dir(assetId), f), "utf8") };
  } catch { return null; }
}

/** Operator manual attestation (PRD §8.3 option 2). */
export function recordManual(input: Omit<z.infer<typeof manualSchema>, "kind" | "observedAt">): Observation {
  const observedAt = Math.floor(Date.now() / 1000);
  const route = assetById(input.assetId).route;
  const payload = manualSchema.parse({ kind: "manual", observedAt, ...input, query: { ...(route ? { origin: route.origin, destination: route.destination } : {}), ...input.query } });
  const raw = JSON.stringify(payload, null, 2);
  const { evidence } = archive(input.assetId, observedAt, raw);
  return { price: payload.price, conf: 0, publishTime: observedAt, sourceKind: "attested", query: payload.query, evidence };
}

export function attestedSource(departureDate: string): PriceSource {
  return {
    kind: "attested",
    async getSpot(assetId) {
      const a = assetById(assetId);
      if (a.source.kind === "attested" && a.source.adapter === "fx-coinbase") {
        const query = { provider: "coinbase", base: "USD", quote: a.quoteCcy! };
        const { raw, price, ts } = await fetchFx(a.quoteCcy!);
        // quoting from a read-only filesystem is fine; settlement re-verifies the archive and fails without it
        let evidence = sha256(raw);
        try { evidence = archive(assetId, ts, raw).evidence; } catch { /* read-only FS */ }
        return { price, conf: 0, publishTime: ts, sourceKind: "attested", query, evidence };
      }
      const q = pinnedQuery(assetId, departureDate);
      if (process.env.SERPAPI_KEY) {
        const { raw, price } = await fetchFare(q);
        const ts = Math.floor(Date.now() / 1000);
        const { evidence } = archive(assetId, ts, raw);
        return { price, conf: 0, publishTime: ts, sourceKind: "attested", query: q, evidence, cost: { amount: FARE_COST_USD, currency: "USD" } };
      }
      const last = latestArchived(assetId);
      if (!last) throw new Error("no fare observation yet: attest one manually in /agent");
      const v = verifyArchived(assetId, last.ts, sha256(last.raw));
      if (!v.ok) throw new Error(v.reason);
      return { price: v.price!, conf: 0, publishTime: last.ts, sourceKind: "attested", query: q, evidence: sha256(last.raw) };
    },
    async getSettlement(assetId) {
      return this.getSpot(assetId); // identical pinned query at expiry
    },
  };
}
