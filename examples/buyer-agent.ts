// A buyer agent: knows ONE name, resolves the catalogue via ENS, pays for a quote over x402 (HBAR on Hedera
// testnet via the Blocky402 facilitator), then calls buyLock on Hedera. Run: npm run buyer -- [slug] [notional]
// Needs BUYER_ACCOUNT_ID + BUYER_PRIVATE_KEY (a Hedera testnet ECDSA account with a few HBAR) and some testnet USDC (faucet.circle.com).
import "dotenv/config";
import { createPublicClient, createWalletClient, http, defineChain, parseAbi } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { x402Client, wrapFetchWithPayment } from "@x402/fetch";
import { createClientHederaSigner, PrivateKey } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/client";

const ROOT = process.env.ENS_ROOT ?? "latch.eth";
const ens = createPublicClient({ chain: sepolia, transport: http(process.env.SEPOLIA_RPC_URL ?? "https://ethereum-sepolia-rpc.publicnode.com") });
const hedera = defineChain({ id: 296, name: "Hedera Testnet", nativeCurrency: { name: "HBAR", symbol: "HBAR", decimals: 18 }, rpcUrls: { default: { http: ["https://testnet.hashio.io/api"] } } });
const key = process.env.BUYER_PRIVATE_KEY!.replace(/^0x/, "");
const wallet = createWalletClient({ account: privateKeyToAccount(`0x${key}`), chain: hedera, transport: http() });
const pub = createPublicClient({ chain: hedera, transport: http() });
const text = (name: string, k: string) => ens.getEnsText({ name, key: k }).then((v) => v ?? "");

// 1. discover: underwriter → catalogue → live products
const endpoint = process.env.X402_ENDPOINT || (await text(`underwriter.${ROOT}`, "x402.endpoint"));
const catalogue = await text(`underwriter.${ROOT}`, "latch.catalogue");
const live = (await text(catalogue, "latch.live")).split(",").filter(Boolean);
const slug = process.argv[2] ?? live.find((s) => !s.startsWith("hbar")) ?? live[0];
const vault = (await text(`${slug}.${catalogue}`, "latch.vault")) as `0x${string}`;
console.log(`ENS: ${endpoint} | ${live.length} live locks | buying ${slug}.${catalogue}`);

// 2. pay for a signed quote over x402
const signer = createClientHederaSigner(process.env.BUYER_ACCOUNT_ID!, PrivateKey.fromStringECDSA(key), { network: "hedera:testnet" });
// pay in USDC or HBAR on Hedera testnet only, never more than 0.02 USDC / 0.1 HBAR
const x402 = new x402Client().register("hedera:testnet", new ExactHederaScheme(signer));
x402.setSpendControls({ maxAmountPerPayment: "$0.02", allowedAssets: [{ network: "hedera:testnet", asset: "0.0.0", maxAmountPerPayment: "10000000" }] });
const pay = wrapFetchWithPayment(fetch, x402);
const res = await pay(`${endpoint}?product=${slug}&notional=${process.argv[3] ?? "20"}&buyer=${wallet.account.address}`);
const { quote: q } = (await res.json()) as { quote: { productId: `0x${string}`; notional: string; premium: string; validUntil: string; nonce: string; signature: `0x${string}`; human: { premium: number } } };
console.log(`x402 paid (${res.headers.get("payment-response") ? "settled" : "?"}); premium ${q.human.premium} USDC`);

// 3. buy on Hedera
const usd = (await pub.readContract({ address: vault, abi: parseAbi(["function usd() view returns (address)"]), functionName: "usd" })) as `0x${string}`;
const bal = (await pub.readContract({ address: usd, abi: parseAbi(["function balanceOf(address) view returns (uint256)"]), functionName: "balanceOf", args: [wallet.account.address] })) as bigint;
if (bal < BigInt(q.premium)) throw new Error(`buyer needs ${Number(q.premium) / 1e6} testnet USDC (token 0.0.429274): get it at https://faucet.circle.com`);
await pub.waitForTransactionReceipt({ hash: await wallet.writeContract({ address: usd, abi: parseAbi(["function approve(address,uint256) returns (bool)"]), functionName: "approve", args: [vault, BigInt(q.premium)] }) });
const tx = await wallet.writeContract({ address: vault, abi: parseAbi(["function buyLock(bytes32,uint256,uint256,uint256,uint256,bytes) returns (uint256)"]), functionName: "buyLock", args: [q.productId, BigInt(q.notional), BigInt(q.premium), BigInt(q.validUntil), BigInt(q.nonce), q.signature] });
await pub.waitForTransactionReceipt({ hash: tx });
console.log(`locked ✓ https://hashscan.io/testnet/transaction/${tx}`);
