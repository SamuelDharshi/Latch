// Top up the vault treasury: send USDC from the agent account straight to LatchVault (counts as free collateral).
// Usage: npm run fund-vault -- 6
import "dotenv/config";
import { assertTestnets, hashscan } from "@/config";
import { agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { erc20Abi, usdAddress, vaultAddress, vaultState } from "@/lib/vault";
import { fromUnits, toUnits } from "@/lib/units";
assertTestnets();
(async () => {
  const amount = Number(process.argv[2] ?? "5");
  const w = agentHederaWallet();
  const tx = await w.writeContract({ address: usdAddress(), abi: erc20Abi, functionName: "transfer", args: [vaultAddress(), toUnits(amount)], gas: 1_000_000n });
  await waitTx(tx);
  const mine = await hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [w.account.address] });
  console.log(`sent ${amount} USDC to the vault ${hashscan.tx(tx)}\nagent ${fromUnits(mine)} USDC, vault`, await vaultState());
})().catch((e) => { console.error(e.shortMessage ?? e.message); process.exit(1); });
