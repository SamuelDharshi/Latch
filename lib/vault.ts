// viem bindings for LatchVault + Circle testnet USDC (HTS token 0.0.429274).
import { decodeEventLog, keccak256, parseAbi, toHex, type Hex } from "viem";
import { CONFIG } from "@/config";
import { hederaPublic } from "@/lib/chain";
import { fromPrice8, fromUnits } from "@/lib/units";
import type { Direction } from "@/lib/pricing";

export const vaultAbi = parseAbi([
  "struct Product { bytes32 assetId; uint8 direction; uint8 sourceKind; bytes32 pythFeedId; uint64 expiryTs; uint8 rungCount; uint256[8] strikes; uint16 capBps; uint8 status; uint256 settlementPrice; bytes32 evidenceHash; bool demo; bool exists; }",
  "function createProduct(bytes32 productId, bytes32 assetId, uint8 direction, uint8 sourceKind, bytes32 pythFeedId, uint64 expiryTs, uint256[] strikes, uint16 capBps, bool demo)",
  "function getProduct(bytes32 productId) view returns (Product)",
  "function buyLock(bytes32 productId, uint256 notional, uint256 premium, uint256 validUntil, uint256 nonce, bytes agentSig) returns (uint256)",
  "function settleChainlink(bytes32 productId, uint80 roundId)",
  "function settlePyth(bytes32 productId, bytes[] priceUpdate) payable",
  "function settleAttested(bytes32 productId, uint256 price, uint256 publishTime, bytes32 evidenceHash, bytes agentSig)",
  "function claim(uint256 positionId) returns (uint256)",
  "function payoutOf(uint256 positionId) view returns (uint256)",
  "function positions(uint256) view returns (address owner, bytes32 productId, uint256 notional, uint256 premium, uint256 reserved, bool claimed)",
  "function nextPositionId() view returns (uint256)",
  "function reservedCollateral() view returns (uint256)",
  "function freeBalance() view returns (uint256)",
  "function withdrawTreasury(uint256 amount)",
  "function nonceUsed(uint256) view returns (bool)",
  "function agent() view returns (address)",
  "function paused() view returns (bool)",
  "function setPaused(bool p)",
  "function associateUsd()",
  "event ProductCreated(bytes32 indexed productId, bytes32 assetId, uint8 direction, uint64 expiryTs, uint16 capBps, bool demo)",
  "event LockBought(uint256 indexed positionId, bytes32 indexed productId, address indexed owner, uint256 notional, uint256 premium, uint256 reserved)",
  "event Settled(bytes32 indexed productId, uint256 price, uint256 publishTime, bytes32 evidenceHash)",
  "event Claimed(uint256 indexed positionId, address indexed owner, uint256 payout, uint256 rungsPaid)",
  "event TreasuryWithdrawn(address indexed to, uint256 amount)",
]);

export const erc20Abi = parseAbi([
  "function balanceOf(address) view returns (uint256)",
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function transfer(address to, uint256 amount) returns (bool)",
  "function decimals() view returns (uint8)",
]);

export function vaultAddress(): Hex {
  if (!CONFIG.vault) throw new Error("LATCH_VAULT not set (deploy contracts first)");
  return CONFIG.vault as Hex;
}
export function usdAddress(): Hex {
  if (!CONFIG.usd) throw new Error("USDC address not set");
  return CONFIG.usd as Hex;
}

export const productIdOf = (slug: string): Hex => keccak256(toHex(slug));
export const assetIdOf = (assetId: string): Hex => keccak256(toHex(assetId));

// ── EIP-712 ──
export const quoteTypes = {
  Quote: [
    { name: "productId", type: "bytes32" },
    { name: "notional", type: "uint256" },
    { name: "premium", type: "uint256" },
    { name: "validUntil", type: "uint256" },
    { name: "nonce", type: "uint256" },
  ],
} as const;
export const observationTypes = {
  Observation: [
    { name: "productId", type: "bytes32" },
    { name: "price", type: "uint256" },
    { name: "publishTime", type: "uint256" },
    { name: "evidenceHash", type: "bytes32" },
  ],
} as const;
export const vaultDomain = () => ({ name: "LatchVault", version: "1", chainId: 296, verifyingContract: vaultAddress() }) as const;

export type OnchainProduct = {
  productId: Hex;
  direction: Direction;
  sourceKind: "pyth" | "attested" | "chainlink";
  pythFeedId: Hex;
  expiryTs: number;
  strikes: number[];
  cap: number;
  settled: boolean;
  settlementPrice: number;
  evidenceHash: Hex;
  demo: boolean;
  exists: boolean;
};

export async function readProduct(productId: Hex): Promise<OnchainProduct> {
  const p = await hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "getProduct", args: [productId] });
  return {
    productId,
    direction: p.direction === 0 ? "up" : "down",
    sourceKind: (["pyth", "attested", "chainlink"] as const)[p.sourceKind],
    pythFeedId: p.pythFeedId,
    expiryTs: Number(p.expiryTs),
    strikes: p.strikes.slice(0, p.rungCount).map(fromPrice8),
    cap: p.capBps / 10_000,
    settled: p.status === 1,
    settlementPrice: fromPrice8(p.settlementPrice),
    evidenceHash: p.evidenceHash,
    demo: p.demo,
    exists: p.exists,
  };
}

export type PositionView = {
  id: number; owner: Hex; productId: Hex; notional: number; premium: number; reserved: number; claimed: boolean;
};

export async function readPositions(): Promise<PositionView[]> {
  const n = Number(await hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "nextPositionId" }));
  const ids = Array.from({ length: Math.max(0, n - 1) }, (_, i) => i + 1);
  const out: PositionView[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const chunk = await Promise.all(ids.slice(i, i + 10).map(async (id) => {
      const [owner, productId, notional, premium, reserved, claimed] = await hederaPublic.readContract({
        address: vaultAddress(), abi: vaultAbi, functionName: "positions", args: [BigInt(id)],
      });
      return { id, owner, productId, notional: fromUnits(notional), premium: fromUnits(premium), reserved: fromUnits(reserved), claimed };
    }));
    out.push(...chunk);
  }
  return out;
}

export async function vaultState() {
  const [bal, reserved, paused] = await Promise.all([
    hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [vaultAddress()] }),
    hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "reservedCollateral" }),
    hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "paused" }),
  ]);
  return { balance: fromUnits(bal), reserved: fromUnits(reserved), free: fromUnits(bal - reserved), paused };
}

// ── events via mirror node (avoids eth_getLogs range limits on the relay) ──
export type VaultEvent = { name: string; args: Record<string, unknown>; tx: string; ts: number };

export async function vaultEvents(limit = 100): Promise<VaultEvent[]> {
  const url = `${CONFIG.mirrorNode}/api/v1/contracts/${vaultAddress()}/results/logs?order=desc&limit=${Math.min(limit, 100)}`;
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) return [];
  const j = (await r.json()) as { logs: { data: Hex; topics: Hex[]; transaction_hash: string; timestamp: string }[] };
  const out: VaultEvent[] = [];
  for (const l of j.logs ?? []) {
    try {
      const d = decodeEventLog({ abi: vaultAbi, data: l.data === "0x" ? "0x" : l.data, topics: l.topics as [Hex, ...Hex[]] });
      out.push({ name: d.eventName, args: d.args as Record<string, unknown>, tx: l.transaction_hash, ts: Math.floor(Number(l.timestamp)) });
    } catch { /* other events */ }
  }
  return out;
}
