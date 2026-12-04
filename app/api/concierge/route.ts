import { z } from "zod";
import { parseIntent } from "@/agent/concierge";
import { listProducts } from "@/lib/products";
export const dynamic = "force-dynamic";
const body = z.object({ text: z.string().min(2).max(500) });
export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ ok: false, reason: "say where you're flying or sending money" }, { status: 400 });
  const r = await parseIntent(p.data.text);
  if (!r.ok) return Response.json(r, { status: 422 });
  // choose among ALREADY-LISTED products (PRD §6.2): match asset, closest tenor
  const live = (await listProducts()).filter((x) => x.asset.id === r.proposal.assetId && !x.demo);
  const target = Date.now() / 1000 + r.proposal.tenorDays * 86400;
  const match = live.sort((a, b) => Math.abs(a.expiryTs - target) - Math.abs(b.expiryTs - target))[0];
  return Response.json({ ...r, product: match ? { productId: match.productId, slug: match.slug, label: match.label, expiryTs: match.expiryTs } : null });
}
