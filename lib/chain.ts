import { createPublicClient, createWalletClient, defineChain, http, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { CONFIG, requireEnv } from "@/config";

export const hederaTestnet = defineChain({
  id: 296,
  name: "Hedera Testnet",
  nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 }, // relay uses 18dp weibars
  rpcUrls: { default: { http: [CONFIG.hederaRpc] } },
  blockExplorers: { default: { name: "HashScan", url: "https://hashscan.io/testnet" } },
  testnet: true,
});

export const hederaPublic = createPublicClient({ chain: hederaTestnet, transport: http(CONFIG.hederaRpc, { timeout: 30_000, retryCount: 5, retryDelay: 700 }) });
export const sepoliaPublic = createPublicClient({ chain: sepolia, batch: { multicall: true }, transport: http(CONFIG.sepoliaRpc, { timeout: 30_000 }) });

export function agentAccount() {
  return privateKeyToAccount(normalizeKey(requireEnv("AGENT_PRIVATE_KEY")));
}
export function agentHederaWallet() {
  return createWalletClient({ account: agentAccount(), chain: hederaTestnet, transport: http(CONFIG.hederaRpc, { timeout: 60_000 }) });
}
export function agentSepoliaWallet() {
  const k = process.env.AGENT_SEPOLIA_PRIVATE_KEY || requireEnv("AGENT_PRIVATE_KEY");
  return createWalletClient({ account: privateKeyToAccount(normalizeKey(k)), chain: sepolia, transport: http(CONFIG.sepoliaRpc, { timeout: 60_000 }) });
}

export function normalizeKey(k: string): Hex {
  let s = k.trim();
  if (s.startsWith("0x")) s = s.slice(2);
  // Hedera portal "DER" ECDSA keys: take the trailing 32 bytes
  if (s.length > 64 && s.startsWith("3030")) s = s.slice(-64);
  if (!/^[0-9a-fA-F]{64}$/.test(s)) throw new Error("AGENT_PRIVATE_KEY must be a 32-byte hex ECDSA key");
  return `0x${s}` as Hex;
}

/** Wait for receipt with Hedera-friendly polling. */
export async function waitTx(hash: Hex) {
  const r = await hederaPublic.waitForTransactionReceipt({ hash, pollingInterval: 1500, timeout: 120_000 });
  if (r.status !== "success") throw new Error(`tx reverted ${hash}`);
  return r;
}
