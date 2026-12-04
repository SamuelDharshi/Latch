import { computeStats } from "@/agent/ledger";
export const dynamic = "force-dynamic";
export async function GET() {
  try { return Response.json(await computeStats()); } catch (e) { return Response.json({ error: (e as Error).message }, { status: 500 }); }
}
