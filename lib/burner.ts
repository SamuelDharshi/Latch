"use client";
// Burner wallet (PRD §10.2): an EVM key in localStorage, transacting on Hedera testnet through /api/rpc.
import { createPublicClient, createWalletClient, http, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { hederaTestnet } from "@/lib/chain";
import { erc20Abi, vaultAbi } from "@/lib/vault";

const KEY = "latch.burner.v1";

export function burnerKey(): Hex {
  let k = localStorage.getItem(KEY) as Hex | null;
  if (!k) { k = generatePrivateKey(); localStorage.setItem(KEY, k); }
  return k;
}
export function burnerAddress(): Hex {
  return privateKeyToAccount(burnerKey()).address;
}

const transport = () => http(`${window.location.origin}/api/rpc`, { timeout: 60_000 });
export const browserPublic = () => createPublicClient({ chain: hederaTestnet, transport: transport() });
export const browserWallet = () => createWalletClient({ account: privateKeyToAccount(burnerKey()), chain: hederaTestnet, transport: transport() });

export async function balances(usd: Hex) {
  const pc = browserPublic();
  const a = burnerAddress();
  const [hbar, usdc] = await Promise.all([pc.getBalance({ address: a }), pc.readContract({ address: usd, abi: erc20Abi, functionName: "balanceOf", args: [a] }).catch(() => 0n)]);
  return { hbar: Number(hbar) / 1e18, usdc: Number(usdc) / 1e6 };
}

export async function ensureFunded(usd: Hex, premiumUnits: bigint, onStatus: (s: string) => void) {
  const b = await balances(usd);
  if (b.hbar >= 0.5 && BigInt(Math.round(b.usdc * 1e6)) >= premiumUnits) return;
  onStatus("Funding your testnet wallet…");
  const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: burnerAddress() }) });
  const j = await r.json();
  if (!r.ok && !String(j.error ?? "").includes("already has test USDC")) throw new Error(j.error ?? "faucet failed");
}

export type SignedQuote = { productId: Hex; notional: string; premium: string; validUntil: string; nonce: string; signature: Hex };

export async function buyWithBurner(vault: Hex, usd: Hex, q: SignedQuote, onStatus: (s: string) => void) {
  const w = browserWallet();
  const pc = browserPublic();
  await ensureFunded(usd, BigInt(q.premium), onStatus);
  const allowance = await pc.readContract({ address: usd, abi: erc20Abi, functionName: "allowance", args: [w.account.address, vault] });
  if (allowance < BigInt(q.premium)) {
    onStatus("Approving premium…");
    const h = await w.writeContract({ address: usd, abi: erc20Abi, functionName: "approve", args: [vault, BigInt(q.premium) * 100n] });
    await pc.waitForTransactionReceipt({ hash: h, pollingInterval: 1500 });
  }
  onStatus("Locking…");
  const tx = await w.writeContract({ address: vault, abi: vaultAbi, functionName: "buyLock", args: [q.productId, BigInt(q.notional), BigInt(q.premium), BigInt(q.validUntil), BigInt(q.nonce), q.signature] });
  const rc = await pc.waitForTransactionReceipt({ hash: tx, pollingInterval: 1500 });
  if (rc.status !== "success") throw new Error("buy reverted (quote expired? try again)");
  return tx;
}

export async function claimWithBurner(vault: Hex, positionId: number) {
  const w = browserWallet();
  const tx = await w.writeContract({ address: vault, abi: vaultAbi, functionName: "claim", args: [BigInt(positionId)] });
  await browserPublic().waitForTransactionReceipt({ hash: tx, pollingInterval: 1500 });
  return tx;
}
