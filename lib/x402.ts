// x402 v2 on Hedera testnet via the Blocky402 facilitator (docs/VERIFIED.md §5), using the official
// @x402/core + @x402/hedera packages: 402 + PAYMENT-REQUIRED → client pays → PAYMENT-SIGNATURE → verify → serve → settle.
import { x402ResourceServer, HTTPFacilitatorClient } from "@x402/core/server";
import { encodePaymentRequiredHeader, decodePaymentSignatureHeader, encodePaymentResponseHeader } from "@x402/core/http";
import { ExactHederaScheme } from "@x402/hedera/exact/server";
import { CONFIG, requireEnv } from "@/config";

export const X402_NETWORK = "hedera:testnet" as const;

let serverP: Promise<x402ResourceServer> | null = null;
function server() {
  if (!serverP) {
    serverP = (async () => {
      const s = new x402ResourceServer(new HTTPFacilitatorClient({ url: CONFIG.x402Facilitator }));
      s.register(X402_NETWORK, new ExactHederaScheme({}));
      await s.initialize();
      return s;
    })();
  }
  return serverP;
}

export async function requirementsFor(description: string) {
  const s = await server();
  const base = { scheme: "exact", network: X402_NETWORK, payTo: requireEnv("HEDERA_ACCOUNT_ID"), maxTimeoutSeconds: 120, extra: { description } };
  const [usdc, hbar] = await Promise.all([
    s.buildPaymentRequirements({ ...base, price: { amount: CONFIG.x402QuotePriceUsdc, asset: "0.0.429274" } }),
    s.buildPaymentRequirements({ ...base, price: { amount: CONFIG.x402QuotePriceTinybar, asset: "0.0.0" } }),
  ]);
  return [...usdc, ...hbar];
}

/**
 * Wraps a paid handler. Returns 402 with requirements when unpaid; verifies, runs the handler, then settles.
 * The settled Hedera tx id is returned in PAYMENT-RESPONSE and passed to onPaid for the ledger.
 */
export async function withX402(req: Request, description: string, handler: () => Promise<Response>, onPaid?: (info: { tx: string; payer?: string; amount: string; asset: string }) => Promise<void>): Promise<Response> {
  const s = await server();
  const accepts = await requirementsFor(description);
  const resource = { url: req.url, description, mimeType: "application/json", serviceName: "Latch underwriter" };
  const sig = req.headers.get("payment-signature") ?? req.headers.get("x-payment");
  if (!sig) {
    const pr = await s.createPaymentRequiredResponse(accepts, resource);
    return Response.json(pr, { status: 402, headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(pr) } });
  }
  let payload;
  try { payload = decodePaymentSignatureHeader(sig); } catch { return Response.json({ error: "malformed PAYMENT-SIGNATURE" }, { status: 400 }); }
  const reqs = s.findMatchingRequirements(accepts, payload);
  if (!reqs) {
    const pr = await s.createPaymentRequiredResponse(accepts, resource, "no matching requirements");
    return Response.json(pr, { status: 402, headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(pr) } });
  }
  const v = await s.verifyPayment(payload, reqs);
  if (!v.isValid) {
    const pr = await s.createPaymentRequiredResponse(accepts, resource, v.invalidReason ?? "invalid payment");
    return Response.json(pr, { status: 402, headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(pr) } });
  }
  const res = await handler();
  if (res.status >= 400) return res; // don't charge for failed work
  const settled = await s.settlePayment(payload, reqs);
  if (!settled.success) return Response.json({ error: "settlement failed", reason: settled.errorReason }, { status: 402 });
  if (onPaid) await onPaid({ tx: settled.transaction, payer: settled.payer ?? v.payer, amount: reqs.amount, asset: reqs.asset });
  const body = await res.text();
  return new Response(body, { status: res.status, headers: { "content-type": "application/json", "PAYMENT-RESPONSE": encodePaymentResponseHeader(settled) } });
}
