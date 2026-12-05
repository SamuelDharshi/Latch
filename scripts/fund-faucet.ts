// Move free (unreserved) USDC from the vault back to the agent so the visitor faucet can pay out.
// Usage: npm run fund-faucet -- 2
import "dotenv/config";
import { assertTestnets, hashscan } from "@/config";
import { agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { erc20Abi, usdAddress, vaultAbi, vaultAddress, vaultState } from "@/lib/vault";
import { fromUnits, toUnits } from "@/lib/units";
assertTestnets();
(async () => {
  const amount = Number(process.argv[2] ?? "2");
  const w = agentHederaWallet();
  const tx = await w.writeContract({ address: vaultAddress(), abi: vaultAbi, functionName: "withdrawTreasury", args: [toUnits(amount)] });
  await waitTx(tx);
  const mine = await hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [w.account.address] });
  console.log(`moved ${amount} USDC ${hashscan.tx(tx)}\nagent ${fromUnits(mine)} USDC, vault`, await vaultState());
})().catch((e) => { console.error(e.shortMessage ?? e.message); process.exit(1); });
