// List a fare lock from the latest real fare observation (SerpApi, or the operator attestation made in /agent).
// Usage: npm run list-fare -- 2027-01-14 [tenorDays] [maa|del]
import "dotenv/config";
import { assertTestnets } from "@/config";
import { listProduct } from "@/agent/lister";
assertTestnets();
const [departureDate, days, route = "maa"] = process.argv.slice(2);
if (!/^\d{4}-\d{2}-\d{2}$/.test(departureDate ?? "")) { console.error("usage: npm run list-fare -- YYYY-MM-DD [tenorDays]"); process.exit(1); }
listProduct({ assetId: `fare-${route}-dxb-eco`, departureDate, tenorDays: Number(days ?? 14) }).then((r) => { console.log(r); process.exit(r.ok ? 0 : 1); });
