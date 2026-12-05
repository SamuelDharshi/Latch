// Phase 4 gate, the most important integration test (PRD §11): a DOWN-direction product settles correctly
// when the rate FALLS, on the deployed vault on Hedera testnet.
// The live USD/TRY rate can't be forced to fall on demand, so this uses a short-tenor down product with the
// attested settlement path and a signed observation 3% below spot. Same on-chain payout code as Pyth products.
import "dotenv/config";
import fs from "node:fs";
import { createWalletClient, http, parseEther } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { assertTestnets, CONFIG, hashscan } from "@/config";
import { FEEDS } from "@/config/assets";
import { agentAccount, agentHederaWallet, hederaPublic, hederaTestnet, waitTx } from "@/lib/chain";
import { erc20Abi, observationTypes, productIdOf, assetIdOf, quoteTypes, readProduct, vaultAbi, vaultAddress, vaultDomain, usdAddress } from "@/lib/vault";
import { toUnits, fromUnits, toPrice8 } from "@/lib/units";
import { payout, strikes as mkStrikes } from "@/lib/pricing";
import { pythSource } from "@/lib/sources";
import { logDecision, sha256 } from "@/lib/hcs";

assertTestnets();

async function main() {
  // real Pyth spot as the reference; ITEST_SPOT overrides it when the Pyth plan lacks FX (the fall is simulated either way)
  const spot = process.env.ITEST_SPOT ? Number(process.env.ITEST_SPOT) : (await pythSource.getSpot("usdtry")).price;
  const cap = 0.08, n = 4, notional = 20, ttl = 45;
  const ks = mkStrikes("down", spot, cap, n);
  const slug = `itest-usdtry-down-${Date.now()}`;
  const pid = productIdOf(slug);
  const agent = agentHederaWallet();
  const expiry = Math.floor(Date.now() / 1000) + ttl;
  await waitTx(await agent.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "createProduct", args: [pid, assetIdOf("itest-usdtry"), 1, 1, FEEDS.USD_TRY, BigInt(expiry), ks.map((k) => toPrice8(Number(k.toFixed(8)))), Math.round(cap * 1e4), true] }));
  const onchain = await readProduct(pid);
  const maxDiff = Math.max(...onchain.strikes.map((k, i) => Math.abs(k - ks[i])));
  console.log(`down product ${slug}: spot ${spot}, strikes TS vs chain max diff ${maxDiff.toExponential(2)}`);
  if (maxDiff > 1e-8) throw new Error("strike mismatch > 1e-8");

  const key = generatePrivateKey();
  const buyer = createWalletClient({ account: privateKeyToAccount(key), chain: hederaTestnet, transport: http(CONFIG.hederaRpc) });
  const tw = JSON.parse(fs.readFileSync("data/team-wallets.json", "utf8")); tw.wallets.push(buyer.account.address); fs.writeFileSync("data/team-wallets.json", JSON.stringify(tw, null, 2) + "\n");
  await waitTx(await agent.sendTransaction({ to: buyer.account.address, value: parseEther("5") }));
  await waitTx(await agent.writeContract({ address: usdAddress(), abi: erc20Abi, functionName: "transfer", args: [buyer.account.address, toUnits(0.2)] }));

  const reservedBefore = await hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "reservedCollateral" });
  const premium = toUnits(0.1), validUntil = BigInt(expiry - 5), nonce = BigInt(Date.now());
  const sig = await agentAccount().signTypedData({ domain: vaultDomain(), types: quoteTypes, primaryType: "Quote", message: { productId: pid, notional: toUnits(notional), premium, validUntil, nonce } });
  await waitTx(await buyer.writeContract({ address: usdAddress(), abi: erc20Abi, functionName: "approve", args: [vaultAddress(), premium] }));
  const buyTx = await buyer.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "buyLock", args: [pid, toUnits(notional), premium, validUntil, nonce, sig] });
  await waitTx(buyTx);
  const reservedAfter = await hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "reservedCollateral" });
  console.log(`bought; reservedCollateral +${fromUnits(reservedAfter - reservedBefore)} (expected ${notional * cap}) ${hashscan.tx(buyTx)}`);
  if (Math.abs(fromUnits(reservedAfter - reservedBefore) - notional * cap) > 1e-6) throw new Error("reserve mismatch");

  await new Promise((r) => setTimeout(r, (expiry - Math.floor(Date.now() / 1000) + 12) * 1000));
  const fallen = Number((spot * 0.97).toFixed(6)); // the rate FALLS 3%: fewer lira arrive
  const raw = JSON.stringify({ kind: "integration-test", note: "simulated 3% fall for down-direction test", spot, fallen, ts: expiry });
  const ev = ("0x" + sha256(raw).slice(7)) as `0x${string}`;
  const osig = await agentAccount().signTypedData({ domain: vaultDomain(), types: observationTypes, primaryType: "Observation", message: { productId: pid, price: toPrice8(fallen), publishTime: BigInt(expiry), evidenceHash: ev } });
  const sTx = await agent.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "settleAttested", args: [pid, toPrice8(fallen), BigInt(expiry), ev, osig] });
  await waitTx(sTx);

  const n2 = Number(await hederaPublic.readContract({ address: vaultAddress(), abi: vaultAbi, functionName: "nextPositionId" })) - 1;
  const b0 = await hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [buyer.account.address] });
  const cTx = await buyer.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "claim", args: [BigInt(n2)] });
  await waitTx(cTx);
  const b1 = await hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [buyer.account.address] });
  const expected = payout("down", fallen, ks, (notional * cap) / n);
  const got = fromUnits(b1 - b0);
  console.log(`rate fell 3% (${spot} → ${fallen}); expected payout ${expected} (${Math.round(expected / ((notional * cap) / n))} of ${n} rungs), received ${got}  ${hashscan.tx(cTx)}`);
  await logDecision({ kind: "settle", productId: pid, tx: sTx, inputs: { test: "down-direction integration", spot, fallen }, decision: { expected, got }, why: `integration test: down product paid ${got} on a 3% fall (expected ${expected})` });
  if (Math.abs(got - expected) > 1e-6 || got <= 0) throw new Error("DOWN-DIRECTION PAYOUT WRONG");
  console.log("✅ down-direction integration test passed");
  process.exit(0);
}
main().catch((e) => { console.error("❌", e); process.exit(1); });
