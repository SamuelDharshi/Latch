// Deploy LatchVault to Hedera testnet with the agent key, fund the treasury, write addresses to .env.
import "dotenv/config";
import fs from "node:fs";
import { execSync } from "node:child_process";
import { assertTestnets, CONFIG } from "@/config";
import { agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { erc20Abi, usdAddress, vaultAbi } from "@/lib/vault";
import { toUnits, fromUnits } from "@/lib/units";
import { setEnv } from "./_env";

assertTestnets();
const art = (n: string) => JSON.parse(fs.readFileSync(`contracts/out/${n}.sol/${n}.json`, "utf8"));

async function main() {
  execSync("forge build", { cwd: "contracts", stdio: "inherit", env: { ...process.env, FOUNDRY_DISABLE_NIGHTLY_WARNING: "1" } });
  const w = agentHederaWallet();
  const me = w.account.address;
  console.log("deployer/agent:", me, "balance", Number(await hederaPublic.getBalance({ address: me })) / 1e18, "HBAR");

  const usd = usdAddress(); // Circle's official testnet USDC (HTS 0.0.429274)
  const have = fromUnits(await hederaPublic.readContract({ address: usd, abi: erc20Abi, functionName: "balanceOf", args: [me] }));
  const treasury = Number(process.env.TREASURY_USDC ?? (Math.floor(have * 0.7 * 100) / 100).toString());
  if (!(treasury > 0) || treasury > have) throw new Error(`agent holds ${have} USDC; get more at https://faucet.circle.com (Hedera testnet)`);

  const vArt = art("LatchVault");
  const admin = (process.env.ADMIN_ADDRESS || me) as `0x${string}`;
  const h2 = await w.deployContract({ abi: vArt.abi, bytecode: vArt.bytecode.object, args: [usd, CONFIG.pyth, me, admin], gas: 6_000_000n });
  const vault = (await waitTx(h2)).contractAddress!;
  console.log("LatchVault", vault, h2);

  const ha = await w.writeContract({ address: vault, abi: vaultAbi, functionName: "associateUsd", gas: 1_500_000n });
  await waitTx(ha);
  console.log("vault associated with USDC", ha);

  const h3 = await w.writeContract({ address: usd, abi: erc20Abi, functionName: "transfer", args: [vault, toUnits(treasury)] });
  await waitTx(h3);
  console.log(`treasury funded with ${treasury} USDC`, h3);
  setEnv({ LATCH_VAULT: vault, USDC: usd });
  console.log(`\nHashScan: https://hashscan.io/testnet/contract/${vault}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
