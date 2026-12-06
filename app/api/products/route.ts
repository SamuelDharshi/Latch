import { listProducts } from "@/lib/products";
import { readUnderwriter } from "@/lib/ens";
import { CONFIG } from "@/config";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** The catalogue is read from ENS (locks.<root>), not from a JSON file (PRD §9.2). */
export async function GET(req: Request) {
  const all = new URL(req.url).searchParams.get("all") === "1";
  const [products, underwriter] = await Promise.all([listProducts({ includeExpired: all }), readUnderwriter().catch(() => null)]);
  return Response.json({
    ensRoot: CONFIG.ensRoot, underwriter, vault: CONFIG.vault, usd: CONFIG.usd, hcsTopic: CONFIG.hcsTopic,
    products: products.map((p) => ({
      productId: p.productId, slug: p.slug, ensName: p.ensName, label: p.label, assetId: p.asset.id, class: p.asset.class,
      direction: p.direction, source: p.sourceKind, expiryTs: p.expiryTs, strikes: p.strikes, cap: p.cap, sigma: p.sigma,
      rungCount: p.strikes.length, demo: p.demo, settled: p.settled, settlementPrice: p.settlementPrice, tier: p.asset.tier,
      minNotional: p.asset.minNotional, maxNotional: p.asset.maxNotional, quoteCcy: p.asset.quoteCcy, discoveredVia: p.discoveredVia,
      createdSpot: p.createdSpot, route: p.asset.route,
    })),
  }, { headers: { "cache-control": "s-maxage=15, stale-while-revalidate=60" } });
}
