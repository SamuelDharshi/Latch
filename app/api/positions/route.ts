import { readPositions } from "@/lib/vault";
import { listProducts } from "@/lib/products";
import { payout } from "@/lib/pricing";
import { assetSpot, dateOf } from "@/lib/sources/spot";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const owner = (new URL(req.url).searchParams.get("owner") ?? "").toLowerCase();
  if (!/^0x[0-9a-f]{40}$/.test(owner)) return Response.json({ error: "owner required" }, { status: 400 });
  const [positions, products] = await Promise.all([readPositions(), listProducts({ includeExpired: true })]);
  const byId = new Map(products.map((p) => [p.productId.toLowerCase(), p]));
  const mine = positions.filter((p) => p.owner.toLowerCase() === owner);
  const out = await Promise.all(mine.map(async (pos) => {
    const p = byId.get(pos.productId.toLowerCase());
    if (!p) return { ...pos, product: null };
    let live: number | null = p.settled ? p.settlementPrice : null;
    if (!p.settled && p.asset.class !== "fare") live = await assetSpot(p.asset.id, dateOf(p.expiryTs)).then((o) => o.price).catch(() => null);
    const rn = (pos.notional * p.cap) / p.strikes.length;
    return {
      ...pos, product: { slug: p.slug, label: p.label, direction: p.direction, expiryTs: p.expiryTs, strikes: p.strikes, settled: p.settled, cap: p.cap, createdSpot: p.createdSpot, assetId: p.asset.id, quoteCcy: p.asset.quoteCcy },
      live, payoutIfNow: live == null ? null : payout(p.direction, live, p.strikes, rn),
    };
  }));
  return Response.json({ positions: out });
}
