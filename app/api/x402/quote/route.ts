import { withX402 } from "@/lib/x402";
import { quote } from "@/agent/quoter";
import { recordRevenue } from "@/agent/ledger";
export const dynamic = "force-dynamic";

// Paid quote endpoint for buyer agents (PRD §8.4). GET /api/x402/quote?product=<slug|productId>&notional=100
export async function GET(req: Request) {
  const u = new URL(req.url);
  const product = u.searchParams.get("product") ?? "";
  const notional = Number(u.searchParams.get("notional") ?? "0");
  if (!product || !(notional > 0)) return Response.json({ error: "product and notional required" }, { status: 400 });
  let payer: string | undefined;
  return withX402(req, `Latch signed lock quote for ${product}`, async () => {
    const r = await quote(product, notional, { channel: "x402", buyer: u.searchParams.get("buyer") ?? undefined });
    return Response.json(r, { status: r.status === "ok" ? 200 : 422 });
  }, async ({ tx, payer: p, amount, asset }) => {
    payer = p;
    const isUsdc = asset === "0.0.429274";
    await recordRevenue("x402-fee", Number(amount) / (isUsdc ? 1e6 : 1e8), isUsdc ? "USDC" : "HBAR", `quote ${product} for ${payer ?? "unknown"}`, tx);
  });
}
