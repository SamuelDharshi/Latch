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

const transport = () => http(`${window.location.origin}/api/rpc`, { timeout: 60_000, retryCount: 4, retryDelay: 800 });
export const browserPublic = () => createPublicClient({ chain: hederaTestnet, transport: transport() });
export const browserWallet = () => createWalletClient({ account: privateKeyToAccount(burnerKey()), chain: hederaTestnet, transport: transport() });

export async function balances(usd: Hex) {
  const pc = browserPublic();
  const a = burnerAddress();
  const [hbar, usdc] = await Promise.all([pc.getBalance({ address: a }), pc.readContract({ address: usd, abi: erc20Abi, functionName: "balanceOf", args: [a] }).catch(() => 0n)]);
  return { hbar: Number(hbar) / 1e18, usdc: Number(usdc) / 1e6 };
}

export async function ensureFunded(usd: Hex, premiumUnits: bigint, onStatus: (s: string) => void) {
  const enough = (x: { hbar: number; usdc: number }) => x.hbar >= 0.5 && BigInt(Math.round(x.usdc * 1e6)) >= premiumUnits;
  const read = () => balances(usd).catch(() => ({ hbar: 0, usdc: 0 }));
  if (enough(await read())) return;
  onStatus("Funding your testnet wallet (about 15 seconds)…");
  const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: burnerAddress() }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "The faucet did not respond. Try again.");
  let last = { hbar: 0, usdc: 0 };
  for (let i = 0; i < 8; i++) {
    last = await read();
    if (enough(last)) return;
    await new Promise((s) => setTimeout(s, 1500));
  }
  throw new Error(`Your test wallet has ${last.usdc.toFixed(2)} USDC but this fee is ${(Number(premiumUnits) / 1e6).toFixed(2)}. Lower the amount and try again.`);
}

/**
 * Confirm a sent transaction. The relay can be slow or drop requests, so the Hedera mirror node is asked too:
 * a buyer who has paid must never be told it failed just because polling timed out.
 */
async function confirm(hash: Hex) {
  const pc = browserPublic();
  const until = Date.now() + 180_000;
  while (Date.now() < until) {
    const viaRelay = await pc.getTransactionReceipt({ hash }).then((r) => r.status === "success").catch(() => null);
    if (viaRelay !== null) return finish(viaRelay);
    const viaMirror = await fetch(`https://testnet.mirrornode.hedera.com/api/v1/contracts/results/${hash}`)
      .then((r) => (r.ok ? r.json() : null)).then((j) => (j?.result ? j.result === "SUCCESS" : null)).catch(() => null);
    if (viaMirror !== null) return finish(viaMirror);
    await new Promise((s) => setTimeout(s, 2000));
  }
  throw new Error(`Sent, but not confirmed yet. Don't buy again: check My locks in a minute. Transaction ${hash.slice(0, 12)}…`);
}
function finish(ok: boolean) {
  if (!ok) throw new Error("The transaction was rejected on Hedera (the quote may have expired). Try again.");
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
    await confirm(h);
  }
  onStatus("Locking…");
  const tx = await w.writeContract({ address: vault, abi: vaultAbi, functionName: "buyLock", args: [q.productId, BigInt(q.notional), BigInt(q.premium), BigInt(q.validUntil), BigInt(q.nonce), q.signature] });
  await confirm(tx);
  return tx;
}

export async function claimWithBurner(vault: Hex, positionId: number) {
  const w = browserWallet();
  const tx = await w.writeContract({ address: vault, abi: vaultAbi, functionName: "claim", args: [BigInt(positionId)] });
  await confirm(tx);
  return tx;
}
