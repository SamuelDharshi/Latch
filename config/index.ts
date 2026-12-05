// Central config (PRD §10.4). Testnets only. Throws on anything that looks like mainnet.

const e = (k: string, d?: string) => process.env[k] ?? d;

export const HEDERA_CHAIN_ID = 296;
export const SEPOLIA_CHAIN_ID = 11155111;

export const CONFIG = {
  hederaRpc: e("HEDERA_RPC_URL", "https://testnet.hashio.io/api")!,
  hederaChainId: Number(e("HEDERA_CHAIN_ID", "296")),
  mirrorNode: e("HEDERA_MIRROR_URL", "https://testnet.mirrornode.hedera.com")!,
  sepoliaRpc: e("SEPOLIA_RPC_URL", "https://ethereum-sepolia-rpc.publicnode.com")!,
  vault: e("LATCH_VAULT", "") as `0x${string}` | "",
  usd: e("USDC", "0x0000000000000000000000000000000000068cDa") as `0x${string}` | "",
  pyth: (e("PYTH_ADDRESS", "0xA2aa501b19aff244D90cc15a4Cf739D2725B5729")) as `0x${string}`,
  hermesUrl: e("HERMES_URL", "https://hermes.pyth.network")!,
  pythApiKey: e("PYTH_API_KEY", ""),
  hcsTopic: e("HCS_TOPIC", ""),
  agentAccountId: e("HEDERA_ACCOUNT_ID", ""),
  ensRoot: e("ENS_ROOT", "latch.eth")!,
  appUrl: e("NEXT_PUBLIC_APP_URL", "http://localhost:3000")!,
  x402Facilitator: e("X402_FACILITATOR_URL", "https://api.testnet.blocky402.com")!,
  x402QuotePriceUsdc: e("X402_QUOTE_PRICE_USDC_ATOMIC", "10000")!, // 0.01 USDC
  x402QuotePriceTinybar: e("X402_QUOTE_PRICE_TINYBAR", "5000000")!, // 0.05 HBAR
  loadBpsMin: 2500,
  loadBpsMax: 7500,
  protocolFeeBps: 200,
  maxPremiumPct: 0.15,
  maxConfPct: Number(e("MAX_CONF_PCT", "0.005")),
  maxLagSecs: Number(e("MAX_LAG_SECS", "120")),
  maxTotalExposure: Number(e("MAX_TOTAL_EXPOSURE", "20000")),
  humanApprovalAbove: Number(e("HUMAN_APPROVAL_ABOVE", "1000")),
  hedgeThreshold: Number(e("HEDGE_THRESHOLD", "25")),
  maxSlippage: Number(e("MAX_SLIPPAGE", "0.01")),
  treasuryFloor: Number(e("TREASURY_FLOOR", "1")),
  faucetUsdc: Number(e("FAUCET_USDC", "0.5")),
  quoteTtlSecs: 120,
  maxOracleGap: Number(e("MAX_ORACLE_GAP", "0.01")),
  // SaucerSwap V1 on Hedera testnet (docs/VERIFIED.md §4)
  saucerRouter: "0x0000000000000000000000000000000000004b40" as `0x${string}`, // 0.0.19264
  whbar: "0x0000000000000000000000000000000000003ad2" as `0x${string}`, // 0.0.15058
  hedgeStable: "0x0000000000000000000000000000000000001549" as `0x${string}`, // USDC 0.0.5449
  llmModel: e("LLM_MODEL", "claude-haiku-5-5")!,
  llmUsdPerMTokIn: Number(e("LLM_USD_PER_MTOK_IN", "1")),
  llmUsdPerMTokOut: Number(e("LLM_USD_PER_MTOK_OUT", "5")),
} as const;

let checked = false;
/** Throw at startup if anything points at a mainnet. */
export function assertTestnets() {
  if (checked) return;
  if (!/testnet/i.test(CONFIG.hederaRpc)) throw new Error(`HEDERA_RPC_URL must be a testnet URL, got ${CONFIG.hederaRpc}`);
  if (CONFIG.hederaChainId !== HEDERA_CHAIN_ID) throw new Error(`HEDERA_CHAIN_ID must be 296, got ${CONFIG.hederaChainId}`);
  if (!/testnet/i.test(CONFIG.mirrorNode)) throw new Error("HEDERA_MIRROR_URL must be the testnet mirror node");
  if (!/sepolia/i.test(CONFIG.sepoliaRpc)) throw new Error(`SEPOLIA_RPC_URL must be a Sepolia URL, got ${CONFIG.sepoliaRpc}`);
  checked = true;
}
assertTestnets();

export function requireEnv(k: string): string {
  const v = process.env[k];
  if (!v) throw new Error(`missing env ${k} (see .env.example)`);
  return v;
}

export const hashscan = {
  tx: (h: string) => `https://hashscan.io/testnet/transaction/${h}`,
  contract: (a: string) => `https://hashscan.io/testnet/contract/${a}`,
  account: (a: string) => `https://hashscan.io/testnet/account/${a}`,
  topic: (t: string) => `https://hashscan.io/testnet/topic/${t}`,
};
export const sepoliaScan = {
  tx: (h: string) => `https://sepolia.etherscan.io/tx/${h}`,
  ensName: (n: string) => `https://sepolia.app.ens.domains/${n}`,
};
