import { z } from "zod";
import { quote } from "@/agent/quoter";
export const dynamic = "force-dynamic";

const body = z.object({ productId: z.string(), notional: z.number().positive(), buyer: z.string().optional(), requestId: z.string().optional() });

export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad request" }, { status: 400 });
  try {
    const r = await quote(p.data.productId, p.data.notional, { buyer: p.data.buyer, requestId: p.data.requestId, channel: "web" });
    return Response.json(r, { status: r.status === "refused" ? 422 : 200 });
  } catch (e) {
    return Response.json({ status: "refused", reason: (e as Error).message }, { status: 500 });
  }
}
