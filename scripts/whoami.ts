// Resolve the agent's Hedera account id + balances from its EVM key (mirror node), and record it in .env.
import "dotenv/config";
import { assertTestnets, CONFIG } from "@/config";
import { agentAccount, hederaPublic, sepoliaPublic } from "@/lib/chain";
import { setEnv } from "./_env";
assertTestnets();
(async () => {
  const a = agentAccount().address;
  const r = await fetch(`${CONFIG.mirrorNode}/api/v1/accounts/${a}`);
  const j = r.ok ? await r.json() : null;
  console.log("agent EVM address:", a);
  console.log("hedera account:   ", j?.account ?? "(not found: fund this address from portal.hedera.com to auto-create it)");
  console.log("HBAR:             ", Number(await hederaPublic.getBalance({ address: a })) / 1e18);
  const sepKey = process.env.AGENT_SEPOLIA_PRIVATE_KEY;
  console.log("Sepolia ETH (agent):", Number(await sepoliaPublic.getBalance({ address: sepKey ? (await import("viem/accounts")).privateKeyToAccount(sepKey as `0x${string}`).address : a })) / 1e18);
  if (j?.account && !process.env.HEDERA_ACCOUNT_ID) setEnv({ HEDERA_ACCOUNT_ID: j.account });
})();
