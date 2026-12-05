import { CONFIG } from "@/config";
export const dynamic = "force-dynamic";
// Same-origin JSON-RPC proxy to the Hedera testnet relay (browsers + burner wallets). Read/write passthrough.
const ALLOWED = new Set(["eth_chainId", "eth_blockNumber", "eth_call", "eth_estimateGas", "eth_gasPrice", "eth_getBalance", "eth_getTransactionCount", "eth_sendRawTransaction", "eth_getTransactionReceipt", "eth_getTransactionByHash", "eth_getBlockByNumber", "eth_maxPriorityFeePerGas", "eth_feeHistory", "net_version", "eth_getCode"]);
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const calls = Array.isArray(body) ? body : [body];
  if (!calls.every((c) => c && ALLOWED.has(c.method))) return Response.json({ error: "method not allowed" }, { status: 400 });
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(CONFIG.hederaRpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(18_000) });
      return new Response(await r.text(), { status: r.status, headers: { "content-type": "application/json" } });
    } catch { await new Promise((s) => setTimeout(s, 600 * (attempt + 1))); }
  }
  return Response.json({ error: "Hedera testnet relay is not responding" }, { status: 502 });
}
