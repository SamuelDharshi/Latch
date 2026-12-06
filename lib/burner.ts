"use client";
// The buyer's wallet on Hedera testnet. Default: a burner key in localStorage (PRD §10.2), so nobody has to
// install anything. Optional: a connected browser wallet (MetaMask or any EIP-1193 wallet).
import { createPublicClient, createWalletClient, custom, getAddress, http, parseAbi, type EIP1193Provider, type Hex } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { hederaTestnet } from "@/lib/chain";
import { erc20Abi, vaultAbi } from "@/lib/vault";

const KEY = "latch.burner.v1";
const CONNECTED = "latch.wallet.v1";
const CHAIN_HEX = "0x128"; // 296
const MIRROR = "https://testnet.mirrornode.hedera.com";

const injected = () => (typeof window === "undefined" ? undefined : (window as unknown as { ethereum?: EIP1193Provider }).ethereum);
export const hasBrowserWallet = () => !!injected();
export const connectedAddress = (): Hex | null => (localStorage.getItem(CONNECTED) as Hex | null);

export function burnerKey(): Hex {
  let k = localStorage.getItem(KEY) as Hex | null;
  if (!k) { k = generatePrivateKey(); localStorage.setItem(KEY, k); }
  return k;
}
/** The address that buys, owns locks and claims: the connected wallet if there is one, else the burner. */
export function burnerAddress(): Hex {
  return connectedAddress() ?? privateKeyToAccount(burnerKey()).address;
}

async function useHederaTestnet(p: EIP1193Provider) {
  try {
    await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] });
  } catch (e) {
    if ((e as { code?: number }).code === 4001) throw new Error("Switching to Hedera testnet was rejected.");
    await p.request({
      method: "wallet_addEthereumChain",
      params: [{ chainId: CHAIN_HEX, chainName: "Hedera Testnet", nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 }, rpcUrls: ["https://testnet.hashio.io/api"], blockExplorerUrls: ["https://hashscan.io/testnet"] }],
    });
  }
}

export async function connectWallet(): Promise<Hex> {
  const p = injected();
  if (!p) throw new Error("No browser wallet found. Install MetaMask, then reload.");
  const accounts = (await p.request({ method: "eth_requestAccounts" })) as string[];
  if (!accounts[0]) throw new Error("No account was shared.");
  await useHederaTestnet(p);
  const a = getAddress(accounts[0]);
  localStorage.setItem(CONNECTED, a);
  return a;
}
export function disconnectWallet() {
  localStorage.removeItem(CONNECTED);
}
export function onAccountChange(cb: () => void) {
  const p = injected();
  if (!p) return () => {};
  const handler = (accounts: readonly string[]) => {
    if (!connectedAddress()) return;
    if (accounts[0]) localStorage.setItem(CONNECTED, getAddress(accounts[0]));
    else disconnectWallet();
    cb();
  };
  p.on("accountsChanged", handler);
  return () => p.removeListener("accountsChanged", handler);
}

const transport = () => http(`${window.location.origin}/api/rpc`, { timeout: 60_000, retryCount: 4, retryDelay: 800 });
export const browserPublic = () => createPublicClient({ chain: hederaTestnet, transport: transport() });

/** A signer for the active wallet. */
const isUnauthorized = (e: unknown) => { const x = e as { code?: number; message?: string }; return x?.code === 4100 || /not been authorized/i.test(x?.message ?? ""); };

export async function browserWallet() {
  const a = connectedAddress();
  if (!a) return createWalletClient({ account: privateKeyToAccount(burnerKey()), chain: hederaTestnet, transport: transport() });
  const p = injected();
  if (!p) throw new Error("Your browser wallet is not available. Disconnect it, or reload.");
  const accounts = (await p.request({ method: "eth_requestAccounts" })) as string[];
  const granted = accounts.find((x) => x.toLowerCase() === a.toLowerCase());
  if (!granted) { disconnectWallet(); throw new Error("Your wallet switched accounts. Choose Connect wallet again."); }
  try { await useHederaTestnet(p); } catch (e) { if (isUnauthorized(e)) { disconnectWallet(); throw new Error("Your wallet has not allowed this site. Choose Connect wallet again."); } throw e; }
  return createWalletClient({ account: granted as Hex, chain: hederaTestnet, transport: custom(p) });
}

export async function balances(usd: Hex) {
  const pc = browserPublic();
  const a = burnerAddress();
  const [hbar, usdc] = await Promise.all([pc.getBalance({ address: a }), pc.readContract({ address: usd, abi: erc20Abi, functionName: "balanceOf", args: [a] }).catch(() => 0n)]);
  return { hbar: Number(hbar) / 1e18, usdc: Number(usdc) / 1e6 };
}

/**
 * An existing Hedera account may need to "associate" USDC before it can receive it (accounts created by a
 * first HBAR transfer don't). Asks the connected wallet to sign that once.
 */
async function associateIfNeeded(usd: Hex, onStatus: (s: string) => void) {
  if (!connectedAddress()) return;
  const account = await fetch(`${MIRROR}/api/v1/accounts/${burnerAddress()}`).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!account || account.max_automatic_token_associations !== 0) return;
  const tokenId = `0.0.${BigInt(usd)}`;
  if (account.balance?.tokens?.some((t: { token_id: string }) => t.token_id === tokenId)) return;
  onStatus("Approve adding USDC in your wallet…");
  const w = await browserWallet();
  const tx = await w.writeContract({ address: usd, abi: parseAbi(["function associate() returns (uint256)"]), functionName: "associate", gas: 1_000_000n });
  await confirm(tx);
}

export async function ensureFunded(usd: Hex, premiumUnits: bigint, onStatus: (s: string) => void) {
  const enough = (x: { hbar: number; usdc: number }) => x.hbar >= 0.5 && BigInt(Math.round(x.usdc * 1e6)) >= premiumUnits;
  const read = () => balances(usd).catch(() => ({ hbar: 0, usdc: 0 }));
  if (enough(await read())) return;
  await associateIfNeeded(usd, onStatus);
  onStatus("Setting up your wallet (about 15 seconds)…");
  const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: burnerAddress() }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? "The faucet did not respond. Try again.");
  let last = { hbar: 0, usdc: 0 };
  for (let i = 0; i < 8; i++) {
    last = await read();
    if (enough(last)) return;
    await new Promise((s) => setTimeout(s, 1500));
  }
  throw new Error(`Your wallet has ${last.usdc.toFixed(2)} USDC and ${last.hbar.toFixed(1)} HBAR; the fee is ${(Number(premiumUnits) / 1e6).toFixed(2)} USDC. Lower the amount or add funds.`);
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
    const viaMirror = await fetch(`${MIRROR}/api/v1/contracts/results/${hash}`)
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
  const pc = browserPublic();
  await ensureFunded(usd, BigInt(q.premium), onStatus);
  const step = async <T,>(name: string, f: () => Promise<T>): Promise<T> => {
    try { return await f(); } catch (e) { const m = (e as Error).message ?? String(e); throw new Error(`${m.split(String.fromCharCode(10))[0]} [step: ${name}]`); }
  };
  const w = await step("connect", () => browserWallet());
  const own = !!connectedAddress();
  const allowance = await pc.readContract({ address: usd, abi: erc20Abi, functionName: "allowance", args: [w.account.address, vault] });
  if (allowance < BigInt(q.premium)) {
    onStatus(own ? "Approve the fee in your wallet…" : "Approving premium…");
    // a real wallet approves exactly this fee; the throwaway burner approves a little ahead to save a step
    const h = await step("approve", () => w.writeContract({ address: usd, abi: erc20Abi, functionName: "approve", args: [vault, own ? BigInt(q.premium) : BigInt(q.premium) * 100n] }));
    onStatus("Confirming approval…");
    await confirm(h);
  }
  onStatus(own ? "Confirm the lock in your wallet…" : "Locking…");
  const tx = await step("lock", () => w.writeContract({ address: vault, abi: vaultAbi, functionName: "buyLock", args: [q.productId, BigInt(q.notional), BigInt(q.premium), BigInt(q.validUntil), BigInt(q.nonce), q.signature] }));
  onStatus("Confirming on Hedera…");
  await confirm(tx);
  return tx;
}

export async function claimWithBurner(vault: Hex, positionId: number) {
  const w = await browserWallet();
  const tx = await w.writeContract({ address: vault, abi: vaultAbi, functionName: "claim", args: [BigInt(positionId)] });
  await confirm(tx);
  return tx;
}
