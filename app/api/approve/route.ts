import { z } from "zod";
import { decideApproval } from "@/agent/risk";
export const dynamic = "force-dynamic";
const body = z.object({ requestId: z.string(), approved: z.boolean(), token: z.string() });
export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "bad request" }, { status: 400 });
  if (!process.env.OPERATOR_TOKEN || p.data.token !== process.env.OPERATOR_TOKEN) return Response.json({ error: "operator token required" }, { status: 401 });
  await decideApproval(p.data.requestId, p.data.approved, "operator");
  return Response.json({ ok: true });
}
