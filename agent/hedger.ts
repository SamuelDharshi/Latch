// hedger: HBAR only. Net delta of open HBAR locks → swap on SaucerSwap V1 (Hedera testnet) when |Δ| > threshold.
// Venue + pool verified in docs/VERIFIED.md §4. amountOutMin = router quote × (1 − MAX_SLIPPAGE).
import { parseAbi, type Hex } from "viem";
import { CONFIG } from "@/config";
import { agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { ladderDeltaUsd, yearsFromSecs } from "@/lib/pricing";
import { tinybarToWeibar } from "@/lib/units";
import { erc20Abi, readPositions } from "@/lib/vault";
import { listProducts } from "@/lib/products";
import { assetSpot } from "@/lib/sources/spot";
import { logDecision, readAllDecisions } from "@/lib/hcs";
import { marketSecondOpinion } from "./inputs";

const routerAbi = parseAbi([
  "function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[] amounts)",
  "function swapExactETHForTokens(uint256 amountOutMin, address[] path, address to, uint256 deadline) payable returns (uint256[] amounts)",
  "function swapExactTokensForETH(uint256 amountIn, uint256 amountOutMin, address[] path, address to, uint256 deadline) returns (uint256[] amounts)",
]);
const hrc719 = parseAbi(["function associate() returns (uint256)"]);

let associated = false;
async function ensureAssociated() {
  if (associated) return;
  const w = agentHederaWallet();
  try {
    const tx = await w.writeContract({ address: CONFIG.hedgeStable, abi: hrc719, functionName: "associate", gas: 1_000_000n });
    await waitTx(tx);
  } catch { /* already associated, or auto-association slots cover it */ }
  associated = true;
}

/** Current hedge (HBAR units) and average entry, reconstructed from HCS hedge messages. */
export async function hedgeBook() {
  const hs = (await readAllDecisions()).filter((d) => d.kind === "hedge" && typeof d.decision?.hbarDelta === "number");
  let h = 0, cost = 0;
  for (const d of hs) { const dh = Number(d.decision!.hbarDelta); h += dh; cost += dh * Number(d.inputs?.spot ?? 0); }
  return { hbar: h, avgEntry: h !== 0 ? cost / h : 0, trades: hs.length };
}

export async function targetDelta() {
  const spot = (await assetSpot("hbar")).price;
  const products = (await listProducts({ fresh: true })).filter((p) => p.asset.id === "hbar" && !p.settled);
  const positions = await readPositions();
  let deltaUsd = 0;
  for (const p of products) {
    const T = yearsFromSecs(Math.max(0, p.expiryTs - Date.now() / 1000));
    for (const pos of positions.filter((x) => x.productId.toLowerCase() === p.productId.toLowerCase() && !x.claimed)) {
      deltaUsd += ladderDeltaUsd(p.direction, spot, p.strikes, p.sigma, T, (pos.notional * p.cap) / p.strikes.length);
    }
  }
  // buyers are long digitals; the vault is short Δ, so the hedge is long Δ_usd of HBAR
  return { spot, deltaUsd, targetHbar: deltaUsd / spot };
}

export async function hedgerCycle(force = false) {
  const { spot, deltaUsd, targetHbar } = await targetDelta();
  const book = await hedgeBook();
  const diffHbar = targetHbar - book.hbar;
  const diffUsd = diffHbar * spot;
  if (!force && Math.abs(diffUsd) <= CONFIG.hedgeThreshold) return null;
  if (Math.abs(diffHbar) < 0.01) return null;
  // before trading, buy an independent price from a third party (x402) and let it veto the trade
  if (process.env.X402_PRETRADE !== "off") {
    const second = await marketSecondOpinion(spot, "pre-hedge check");
    if (!second.ok) return logDecision({ kind: "refuse", inputs: { spot, deltaUsd, paidDataTx: second.tx }, why: `hedge not executed: ${second.reason}` });
  }
  await ensureAssociated();

  const w = agentHederaWallet();
  const me = w.account.address;
  const deadline = BigInt(Math.floor(Date.now() / 1000) + 300);
  try {
    let tx: Hex, quotedOut: bigint, minOut: bigint, side: string;
    if (diffHbar < 0) {
      // sell HBAR → USDC
      const tinybars = BigInt(Math.round(-diffHbar * 1e8));
      const amounts = await hederaPublic.readContract({ address: CONFIG.saucerRouter, abi: routerAbi, functionName: "getAmountsOut", args: [tinybars, [CONFIG.whbar, CONFIG.hedgeStable]] });
      quotedOut = amounts[1];
      minOut = (quotedOut * BigInt(Math.round((1 - CONFIG.maxSlippage) * 10_000))) / 10_000n;
      tx = await w.writeContract({ address: CONFIG.saucerRouter, abi: routerAbi, functionName: "swapExactETHForTokens", args: [minOut, [CONFIG.whbar, CONFIG.hedgeStable], me, deadline], value: tinybarToWeibar(tinybars), gas: 1_500_000n });
      side = `sold ${(-diffHbar).toFixed(4)} HBAR`;
    } else {
      // buy HBAR with USDC
      const wantTiny = BigInt(Math.round(diffHbar * 1e8));
      const amountsIn = await hederaPublic.readContract({ address: CONFIG.saucerRouter, abi: routerAbi, functionName: "getAmountsOut", args: [wantTiny, [CONFIG.whbar, CONFIG.hedgeStable]] });
      const usdcIn = amountsIn[1]; // pool-implied USDC for the HBAR we want
      const bal = await hederaPublic.readContract({ address: CONFIG.hedgeStable, abi: erc20Abi, functionName: "balanceOf", args: [me] });
      if (bal < usdcIn) await fundCashLeg(usdcIn - bal);
      const appr = await w.writeContract({ address: CONFIG.hedgeStable, abi: erc20Abi, functionName: "approve", args: [CONFIG.saucerRouter, usdcIn], gas: 1_000_000n });
      await waitTx(appr);
      const amounts = await hederaPublic.readContract({ address: CONFIG.saucerRouter, abi: routerAbi, functionName: "getAmountsOut", args: [usdcIn, [CONFIG.hedgeStable, CONFIG.whbar]] });
      quotedOut = amounts[1];
      minOut = (quotedOut * BigInt(Math.round((1 - CONFIG.maxSlippage) * 10_000))) / 10_000n;
      tx = await w.writeContract({ address: CONFIG.saucerRouter, abi: routerAbi, functionName: "swapExactTokensForETH", args: [usdcIn, minOut, [CONFIG.hedgeStable, CONFIG.whbar], me, deadline], gas: 1_500_000n });
      side = `bought ${diffHbar.toFixed(4)} HBAR`;
    }
    await waitTx(tx);
    const realised = diffHbar < 0 && book.hbar > 0 ? (-diffHbar) * (spot - book.avgEntry) : 0;
    return logDecision({
      kind: "hedge", tx,
      inputs: { spot, deltaUsd: Number(deltaUsd.toFixed(4)), targetHbar: Number(targetHbar.toFixed(4)), heldHbar: Number(book.hbar.toFixed(4)), threshold: CONFIG.hedgeThreshold, venue: "SaucerSwap V1 0.0.19264" },
      decision: { hbarDelta: Number(diffHbar.toFixed(6)), quotedOut: quotedOut.toString(), minOut: minOut.toString(), slippage: CONFIG.maxSlippage, pnlUsd: Number(realised.toFixed(6)) },
      why: `${Math.abs(diffUsd) > CONFIG.hedgeThreshold ? `|Δ| ${Math.abs(diffUsd).toFixed(2)} USD > ${CONFIG.hedgeThreshold}` : `forced first rebalance (|Δ| ${Math.abs(diffUsd).toFixed(2)} USD, threshold ${CONFIG.hedgeThreshold})`}: ${side} on SaucerSwap to track net delta ${deltaUsd.toFixed(2)} USD`,
    });
  } catch (e) {
    return logDecision({ kind: "refuse", inputs: { spot, deltaUsd, diffHbar }, why: `hedge not executed: ${(e as Error).message.slice(0, 200)}` });
  }
}

/** Convert some HBAR into the USDC cash leg so the hedger can buy HBAR later. Logged, not counted as a hedge. */
async function fundCashLeg(usdcNeeded: bigint) {
  const w = agentHederaWallet();
  const probe = await hederaPublic.readContract({ address: CONFIG.saucerRouter, abi: routerAbi, functionName: "getAmountsOut", args: [100_000_000n, [CONFIG.whbar, CONFIG.hedgeStable]] });
  const tiny = (usdcNeeded * 120n * 100_000_000n) / (probe[1] * 100n) + 1n; // +20% buffer
  const amounts = await hederaPublic.readContract({ address: CONFIG.saucerRouter, abi: routerAbi, functionName: "getAmountsOut", args: [tiny, [CONFIG.whbar, CONFIG.hedgeStable]] });
  const minOut = (amounts[1] * 99n) / 100n;
  const tx = await w.writeContract({ address: CONFIG.saucerRouter, abi: routerAbi, functionName: "swapExactETHForTokens", args: [minOut, [CONFIG.whbar, CONFIG.hedgeStable], w.account.address, BigInt(Math.floor(Date.now() / 1000) + 300)], value: tinybarToWeibar(tiny), gas: 1_500_000n });
  await waitTx(tx);
  await logDecision({ kind: "ledger", tx, inputs: { entry: "cash-leg" }, decision: { tinybars: tiny.toString(), usdc: amounts[1].toString() }, why: `funded hedge cash leg: ${Number(tiny) / 1e8} HBAR → USDC` });
}
