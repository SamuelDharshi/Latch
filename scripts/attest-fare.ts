// Records a fare the operator really observed (Google Flights) and lists the lock on it.
// Usage: tsx scripts/attest-fare.ts <assetId> <departureDate> <priceInr> <evidenceFile> [tenorDays]
// The INR price is converted to USD with Coinbase's public rate at this moment; the file's sha256 is the evidence hash.
import "dotenv/config";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { assertTestnets } from "@/config";
import { recordManual } from "@/lib/sources/attested";
import { logDecision } from "@/lib/hcs";
import { listProduct } from "@/agent/lister";

assertTestnets();
const [assetId, departureDate, inr, file, tenor = "7"] = process.argv.slice(2);
if (!assetId || !departureDate || !inr || !file) { console.error("usage: attest-fare <assetId> <YYYY-MM-DD> <priceInr> <evidenceFile> [tenorDays]"); process.exit(1); }

async function main() {
  const rate = Number((await (await fetch("https://api.coinbase.com/v2/exchange-rates?currency=USD")).json()).data.rates.INR);
  const usd = Math.round((Number(inr) / rate) * 100) / 100;
  const sha = createHash("sha256").update(readFileSync(file)).digest("hex");
  console.log(`INR ${inr} at USD/INR ${rate} = USD ${usd}; evidence sha256 ${sha}`);
  const o = recordManual({ assetId, query: { departureDate, cabin: "economy", pax: 1, currency: "USD", selection: "cheapest" }, price: usd, currency: "USD", screenshotSha256: sha, operator: "latch-operator" });
  await logDecision({ kind: "attest", inputs: { assetId, departureDate, priceInr: Number(inr), usdInr: rate, priceUsd: usd }, evidence: o.evidence, why: `operator observed ${assetId} on Google Flights: INR ${inr} round trip = USD ${usd} at ${rate}; evidence file sha256 ${sha.slice(0, 12)}…` });
  const r = await listProduct({ assetId, departureDate, tenorDays: Number(tenor) });
  console.log(r);
  process.exit(r.ok ? 0 : 1);
}
main().catch((e) => { console.error(e.shortMessage ?? e.message); process.exit(1); });
