// The agent as an x402 BUYER: pays other people's services for its own inputs (inference, market data).
// Guardrails (deterministic): Hedera TESTNET only, Circle testnet USDC only, allow-listed hosts,
// a per-call cap and a daily budget. These services also advertise mainnet, which is never selectable.
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { decodePaymentResponseHeader } from "@x402/core/http";
import { createClientHederaSigner, PrivateKey } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { requireEnv } from "@/config";
import { normalizeKey } from "@/lib/chain";

export const USDC_ID = "0.0.429274";
export const MAX_PER_CALL = BigInt(process.env.X402_MAX_PER_CALL_ATOMIC ?? "20000"); // 0.02 USDC
export const DAILY_BUDGET_USD = Number(process.env.X402_DAILY_BUDGET_USD ?? "0.25");
export const ALLOWED_HOSTS = (process.env.X402_ALLOWED_HOSTS ?? "api.rhizo.reza.dev,usevouch.fly.dev").split(",");

type Option = { network: string; asset: string; amount: string; payTo: string; extra?: Record<string, unknown> };
export function allowed(o: Option) {
  return o.network === "hedera:testnet" && o.asset === USDC_ID && BigInt(o.amount) <= MAX_PER_CALL && !o.extra?.assetTransferMethod;
}

const spent = new Map<string, number>(); // day → USD, in this process
const today = () => new Date().toISOString().slice(0, 10);
export const spentToday = () => spent.get(today()) ?? 0;

export type Paid = { status: number; text: string; tx?: string; usd: number; payTo?: string; url: string };

export async function payAndFetch(url: string, init: RequestInit = {}): Promise<Paid> {
  const host = new URL(url).host;
  if (!ALLOWED_HOSTS.includes(host)) throw new Error(`x402 host not allow-listed: ${host}`);
  if (spentToday() + Number(MAX_PER_CALL) / 1e6 > DAILY_BUDGET_USD) throw new Error(`x402 daily budget reached (${DAILY_BUDGET_USD} USD)`);
  const key = PrivateKey.fromStringECDSA(normalizeKey(requireEnv("AGENT_PRIVATE_KEY")).slice(2));
  const signer = createClientHederaSigner(requireEnv("HEDERA_ACCOUNT_ID"), key, { network: "hedera:testnet" });
  let chosen: Option | undefined;
  const client = new x402Client().register("hedera:testnet", new ExactHederaScheme(signer));
  client.registerPolicy((_, accepts) => {
    const ok = (accepts as Option[]).filter(allowed);
    chosen = ok[0];
    return ok as typeof accepts;
  });
  const res = await wrapFetchWithPayment(fetch, client)(url, { ...init, signal: AbortSignal.timeout(90_000) });
  const text = await res.text();
  const header = res.headers.get("payment-response") ?? res.headers.get("x-payment-response");
  let tx: string | undefined;
  if (header) { try { const s = decodePaymentResponseHeader(header); if (s.success) tx = s.transaction; } catch { /* unreadable receipt */ } }
  const usd = tx && chosen ? Number(chosen.amount) / 1e6 : 0;
  spent.set(today(), spentToday() + usd);
  return { status: res.status, text, tx, usd, payTo: chosen?.payTo, url };
}
