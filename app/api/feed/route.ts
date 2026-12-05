// Live market feed for every corridor: real rate now, the fee the deterministic engine would charge,
// whether Rule 1 allows it, and the product on sale if the agent listed one.
import { ASSETS } from "@/config/assets";
import { ladder, yearsFromDays } from "@/lib/pricing";
import { rule1 } from "@/lib/risk";
import { fetchUsdRates, rateOf } from "@/lib/sources/adapters/fx-coinbase";
import { chainlinkSpot } from "@/lib/sources/chainlink";
import { latestArchived, verifyArchived } from "@/lib/sources/attested";
import { sha256 } from "@/lib/hcs";
import { listProducts } from "@/lib/products";
import type { FeedRow } from "@/lib/feed";

export const dynamic = "force-dynamic";
let cache: { at: number; body: { at: number; rows: FeedRow[] } } | null = null;

export async function GET() {
  if (cache && Date.now() - cache.at < 10_000) return Response.json(cache.body);
  const [rates, products] = await Promise.all([fetchUsdRates().catch(() => null), listProducts().catch(() => [])]);
  const rows = await Promise.all(ASSETS.map(async (a): Promise<FeedRow> => {
    const live = products.find((p) => p.asset.id === a.id);
    const base: FeedRow = { id: a.id, label: a.label, kind: a.class, ccy: a.quoteCcy, tenorDays: a.tenorsDays[0], price: null, feePct: null, status: "unavailable", note: "feed unavailable", productId: live?.productId };
    try {
      let price: number | null = null;
      if (a.source.kind === "chainlink") price = (await chainlinkSpot(a.source.feed)).price;
      else if (a.class === "fx" && rates) price = rateOf(rates, a.quoteCcy!);
      else if (a.class === "fare") {
        const last = latestArchived(a.id);
        if (last) price = verifyArchived(a.id, last.ts, sha256(last.raw)).price ?? null;
        if (price == null) return { ...base, status: "waiting", note: "needs a real fare observation" };
      }
      if (price == null) return base;
      const days = a.tenorsDays[0];
      const L = ladder({ direction: a.direction, S: price, sigma: a.sigma, T: yearsFromDays(days), notional: 100, cap: a.cap, n: a.rungCount });
      const band = rule1(L.premiumPct, a.tier === "harness");
      return { ...base, price, feePct: L.premiumPct * 100, status: live ? "on-sale" : band.ok ? "listable" : "refused", note: live ? "on sale" : band.ok ? "passes the rule, not listed yet" : band.reason };
    } catch (e) {
      return { ...base, note: (e as Error).message.slice(0, 120) };
    }
  }));
  const body = { at: Math.floor(Date.now() / 1000), rows };
  cache = { at: Date.now(), body };
  return Response.json(body);
}
