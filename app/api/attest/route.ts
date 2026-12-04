import { z } from "zod";
import { recordManual } from "@/lib/sources/attested";
import { logDecision } from "@/lib/hcs";
export const dynamic = "force-dynamic";
// PRD §8.3 option 2: operator manual fare attestation (archived + hash on HCS). Trusted operator.
const body = z.object({ token: z.string(), assetId: z.string(), departureDate: z.string(), price: z.number().positive(), screenshotSha256: z.string().regex(/^[0-9a-f]{64}$/) });
export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: p.error.issues[0]?.message ?? "bad request" }, { status: 400 });
  if (!process.env.OPERATOR_TOKEN || p.data.token !== process.env.OPERATOR_TOKEN) return Response.json({ error: "operator token required" }, { status: 401 });
  try {
    const { departureDate, price, screenshotSha256, assetId } = p.data;
    const o = recordManual({ assetId, query: { departureDate, cabin: "economy", pax: 1, currency: "USD", selection: "cheapest" }, price, currency: "USD", screenshotSha256, operator: "latch-operator" });
    await logDecision({ kind: "attest", inputs: { assetId, query: o.query, price }, evidence: o.evidence, why: `operator attested ${assetId} fare ${price} USD (screenshot sha256 ${screenshotSha256.slice(0, 12)}…); raw archived` });
    return Response.json({ ok: true, observation: o });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 500 });
  }
}
