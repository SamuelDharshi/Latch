// npm run demo: E2E rehearsal (PRD §11). 10-minute HBAR product → buy → hedge → settle from Pyth → claim,
// with HashScan links and a timer. The demo buyer is a TEAM wallet (recorded in data/team-wallets.json).
import "dotenv/config";
import fs from "node:fs";
import { createWalletClient, http, parseEther } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { assertTestnets, CONFIG, hashscan } from "@/config";
import { agentHederaWallet, hederaPublic, hederaTestnet, waitTx } from "@/lib/chain";
import { erc20Abi, readProduct, vaultAbi, vaultAddress, usdAddress } from "@/lib/vault";
import { toUnits, fromUnits } from "@/lib/units";
import { payout } from "@/lib/pricing";
import { listProduct } from "@/agent/lister";
import { quote } from "@/agent/quoter";
import { hedgerCycle } from "@/agent/hedger";
import { settleProduct } from "@/agent/settler";
import { getProduct, invalidateProducts } from "@/lib/products";

assertTestnets();
const t0 = Date.now();
const el = () => `${((Date.now() - t0) / 60000).toFixed(1)}m`;
const DEMO_SECS = Number(process.env.DEMO_SECS ?? "600");
const NOTIONAL = Number(process.env.DEMO_NOTIONAL ?? "20");

async function main() {
  console.log(`[${el()}] 1/6 listing a ${DEMO_SECS / 60}-minute HBAR demo product`);
  const l = await listProduct({ assetId: "hbar", demoSecs: DEMO_SECS });
  if (!l.ok) throw new Error(`listing refused: ${l.reason}`);
  console.log(`   ${l.slug} ${hashscan.tx(l.tx!)}`);

  // demo buyer = team wallet
  const key = generatePrivateKey();
  const buyer = createWalletClient({ account: privateKeyToAccount(key), chain: hederaTestnet, transport: http(CONFIG.hederaRpc) });
  const tw = JSON.parse(fs.readFileSync("data/team-wallets.json", "utf8"));
  tw.wallets.push(buyer.account.address); fs.writeFileSync("data/team-wallets.json", JSON.stringify(tw, null, 2) + "\n");
  console.log(`[${el()}] 2/6 funding demo buyer ${buyer.account.address} (team wallet)`);
  const agent = agentHederaWallet();
  await waitTx(await agent.sendTransaction({ to: buyer.account.address, value: parseEther("5") }));
  await waitTx(await agent.writeContract({ address: usdAddress(), abi: erc20Abi, functionName: "transfer", args: [buyer.account.address, toUnits(Number(process.env.DEMO_BUYER_USDC ?? "0.5"))] }));

  console.log(`[${el()}] 3/6 quoting + buying ${NOTIONAL} USDC`);
  invalidateProducts();
  const q = await quote(l.productId!, NOTIONAL, { buyer: buyer.account.address, channel: "demo" });
  if (q.status !== "ok") throw new Error(`quote: ${JSON.stringify(q)}`);
  const Q = q.quote;
  await waitTx(await buyer.writeContract({ address: usdAddress(), abi: erc20Abi, functionName: "approve", args: [vaultAddress(), BigInt(Q.premium)] }));
  const buyTx = await buyer.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "buyLock", args: [Q.productId, BigInt(Q.notional), BigInt(Q.premium), BigInt(Q.validUntil), BigInt(Q.nonce), Q.signature] });
  await waitTx(buyTx);
  console.log(`   premium ${Q.human.premium.toFixed(4)} USDC (${(Q.human.premiumPct * 100).toFixed(2)}%)  ${hashscan.tx(buyTx)}`);

  console.log(`[${el()}] 4/6 hedging (forced first rebalance so the trade shows even below threshold)`);
  const h = await hedgerCycle(true);
  console.log(`   ${h?.why ?? "no hedge needed"} ${h?.tx ? hashscan.tx(h.tx) : ""}`);

  const p = await readProduct(l.productId! as `0x${string}`);
  const waitS = p.expiryTs - Math.floor(Date.now() / 1000) + 15;
  console.log(`[${el()}] 5/6 waiting ${waitS}s for expiry, then settling from the first Chainlink update after expiry (can take up to ~1h)`);
  const mid = setInterval(() => hedgerCycle().catch(() => null), 120_000);
  await new Promise((r) => setTimeout(r, Math.max(0, waitS) * 1000));
  clearInterval(mid);
  invalidateProducts();
  let settled = false;
  for (let i = 0; i < 240 && !settled; i++) {
    const pv = await getProduct(l.productId!);
    settled = !!pv && (await settleProduct(pv));
    if (!settled) await new Promise((r) => setTimeout(r, 30_000));
  }
  if (!settled) throw new Error("no settlement after 2 hours: run npm run agent to finish it");
  const sp = await readProduct(l.productId! as `0x${string}`);

  console.log(`[${el()}] 6/6 claiming`);
  const expected = payout(sp.direction, sp.settlementPrice, sp.strikes, (NOTIONAL * sp.cap) / sp.strikes.length);
  const before = await hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [buyer.account.address] });
  const claimTx = await buyer.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "claim", args: [1n * BigInt(await lastPositionOf(buyer.account.address))] });
  await waitTx(claimTx);
  const after = await hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [buyer.account.address] });
  const got = fromUnits(after - before);
  console.log(`   settled at ${sp.settlementPrice}; strikes ${sp.strikes.join("/")}; expected ${expected.toFixed(6)}, received ${got.toFixed(6)}  ${hashscan.tx(claimTx)}`);
  if (Math.abs(got - expected) > 1e-6) throw new Error("PAYOUT MISMATCH");
  console.log(`\n✅ demo complete in ${el()} `);
  process.exit(0);
}

async function lastPositionOf(owner: string) {
  const n = Number(await hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "nextPositionId" }));
  for (let i = n - 1; i >= 1; i--) {
    const pos = await hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "positions", args: [BigInt(i)] });
    if (pos[0].toLowerCase() === owner.toLowerCase()) return i;
  }
  throw new Error("position not found");
}

main().catch((e) => { console.error(`\n❌ [${el()}]`, e); process.exit(1); });
