// Proves Latch can EARN over x402: a fresh buyer account pays for a quote on the running app and buys the lock.
// This buyer is OURS (added to data/team-wallets.json), so it never counts as outside revenue.
// Usage: npm run dev|start, then: npm run x402-selftest
import "dotenv/config";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { createWalletClient, http, parseEther } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { assertTestnets, CONFIG } from "@/config";
import { agentHederaWallet, hederaTestnet, waitTx } from "@/lib/chain";
import { erc20Abi, usdAddress } from "@/lib/vault";
import { toUnits } from "@/lib/units";
import { listProducts } from "@/lib/products";

assertTestnets();
(async () => {
  const key = generatePrivateKey();
  const buyer = createWalletClient({ account: privateKeyToAccount(key), chain: hederaTestnet, transport: http(CONFIG.hederaRpc) });
  const team = JSON.parse(fs.readFileSync("data/team-wallets.json", "utf8"));
  team.wallets.push(buyer.account.address);
  fs.writeFileSync("data/team-wallets.json", JSON.stringify(team, null, 2) + "\n");

  const agent = agentHederaWallet();
  console.log("funding buyer", buyer.account.address);
  await waitTx(await agent.sendTransaction({ to: buyer.account.address, value: parseEther("5") }));
  await waitTx(await agent.writeContract({ address: usdAddress(), abi: erc20Abi, functionName: "transfer", args: [buyer.account.address, toUnits(0.15)] }));
  // the first signed transaction completes the auto-created (hollow) account so it can sign x402 payments
  await waitTx(await buyer.sendTransaction({ to: agent.account.address, value: parseEther("0.01") }));
  let id: string | undefined;
  for (let i = 0; i < 20 && !id; i++) {
    const j = await fetch(`${CONFIG.mirrorNode}/api/v1/accounts/${buyer.account.address}`).then((r) => r.json());
    if (j.key) id = j.account;
    else await new Promise((r) => setTimeout(r, 3000));
  }
  if (!id) throw new Error("buyer account not completed on the mirror node");
  console.log("buyer account", id);
  const t2 = JSON.parse(fs.readFileSync("data/team-wallets.json", "utf8"));
  t2.accounts = [...new Set([...(t2.accounts ?? []), id])];
  fs.writeFileSync("data/team-wallets.json", JSON.stringify(t2, null, 2) + "\n");

  const slug = (await listProducts()).find((p) => p.asset.id === "usdsgd")?.slug;
  if (!slug) throw new Error("no live product to buy");
  const app = process.env.APP_URL ?? "http://localhost:3123";
  execFileSync("npx", ["tsx", "examples/buyer-agent.ts", slug, "5"], {
    stdio: "inherit", shell: true,
    env: { ...process.env, BUYER_ACCOUNT_ID: id, BUYER_PRIVATE_KEY: key, X402_ENDPOINT: `${app}/api/x402/quote` },
  });
  process.exit(0);
})().catch((e) => { console.error(e.shortMessage ?? e.message); process.exit(1); });
