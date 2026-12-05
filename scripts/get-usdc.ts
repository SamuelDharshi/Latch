// Swap some of the agent's testnet HBAR for Circle testnet USDC on SaucerSwap V1 (thin pool; faucet.circle.com is cheaper).
import "dotenv/config";
import { parseAbi } from "viem";
import { assertTestnets, CONFIG, hashscan } from "@/config";
import { agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { erc20Abi, usdAddress } from "@/lib/vault";
import { fromUnits, tinybarToWeibar } from "@/lib/units";
assertTestnets();
const router = parseAbi(["function getAmountsOut(uint256,address[]) view returns (uint256[])", "function swapExactETHForTokens(uint256,address[],address,uint256) payable returns (uint256[])"]);
(async () => {
  const hbar = Number(process.argv[2] ?? "300");
  const w = agentHederaWallet();
  const path = [CONFIG.whbar, usdAddress()];
  const tiny = BigInt(Math.round(hbar * 1e8));
  const [, out] = await hederaPublic.readContract({ address: CONFIG.saucerRouter, abi: router, functionName: "getAmountsOut", args: [tiny, path] });
  const tx = await w.writeContract({ address: CONFIG.saucerRouter, abi: router, functionName: "swapExactETHForTokens", args: [(out * 99n) / 100n, path, w.account.address, BigInt(Math.floor(Date.now() / 1000) + 300)], value: tinybarToWeibar(tiny), gas: 2_000_000n });
  await waitTx(tx);
  console.log(`swapped ${hbar} HBAR → ~${fromUnits(out)} USDC ${hashscan.tx(tx)}`);
  console.log("agent USDC balance:", fromUnits(await hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [w.account.address] })));
})().catch((e) => { console.error(e.shortMessage ?? e.message); process.exit(1); });
