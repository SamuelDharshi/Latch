// Deploy MockUSD + LatchVault to Hedera testnet with the agent key, fund the treasury, write addresses to .env.
import "dotenv/config";
import fs from "node:fs";
import { execSync } from "node:child_process";
import { assertTestnets, CONFIG } from "@/config";
import { agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { erc20Abi } from "@/lib/vault";
import { toUnits } from "@/lib/units";
import { setEnv } from "./_env";

assertTestnets();
const art = (n: string) => JSON.parse(fs.readFileSync(`contracts/out/${n}.sol/${n}.json`, "utf8"));

async function main() {
  execSync("forge build", { cwd: "contracts", stdio: "inherit", env: { ...process.env, FOUNDRY_DISABLE_NIGHTLY_WARNING: "1" } });
  const w = agentHederaWallet();
  const me = w.account.address;
  console.log("deployer/agent:", me, "balance", Number(await hederaPublic.getBalance({ address: me })) / 1e18, "HBAR");

  const usdArt = art("MockUSD");
  const h1 = await w.deployContract({ abi: usdArt.abi, bytecode: usdArt.bytecode.object, gas: 3_000_000n });
  const usd = (await waitTx(h1)).contractAddress!;
  console.log("MockUSD", usd, h1);

  const vArt = art("LatchVault");
  const admin = (process.env.ADMIN_ADDRESS || me) as `0x${string}`;
  const h2 = await w.deployContract({ abi: vArt.abi, bytecode: vArt.bytecode.object, args: [usd, CONFIG.pyth, me, admin], gas: 6_000_000n });
  const vault = (await waitTx(h2)).contractAddress!;
  console.log("LatchVault", vault, h2);

  const treasury = Number(process.env.TREASURY_MUSD ?? "20000");
  const h3 = await w.writeContract({ address: usd, abi: erc20Abi, functionName: "mint", args: [vault, toUnits(treasury)] });
  await waitTx(h3);
  console.log(`treasury funded with ${treasury} mUSD`, h3);
  setEnv({ LATCH_VAULT: vault, MUSD: usd });
  console.log(`\nHashScan: https://hashscan.io/testnet/contract/${vault}\n          https://hashscan.io/testnet/contract/${usd}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
