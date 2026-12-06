// Registers the underwriter in the ERC-8004 IdentityRegistry on Hedera testnet, writes the registration file the
// agentURI points to, and (with the ENS owner key) sets the ENSIP-25 text record on underwriter.<root>.
// Re-runnable: if data/erc8004.json already has an agentId it only (re)writes the file and the ENS record.
import "dotenv/config";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createWalletClient, decodeEventLog, http, parseAbi, toHex, encodeFunctionData, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { packetToBytes } from "viem/ens";
import { assertTestnets, CONFIG, requireEnv } from "@/config";
import { agentAccount, agentHederaWallet, hederaPublic, normalizeKey, sepoliaPublic } from "@/lib/chain";
import { IDENTITY_REGISTRY, ensip25Key, identityAbi, registrationFile } from "@/lib/erc8004";

assertTestnets();
const STATE = "data/erc8004.json";
const resolverAbi = parseAbi(["function setText(bytes name, string key, string value)", "function multicall(bytes[] calls) returns (bytes[])"]);

async function main() {
  const app = CONFIG.appUrl;
  if (/localhost|127\.0\.0\.1/.test(app)) throw new Error("Set NEXT_PUBLIC_APP_URL to the deployed URL first");
  const ensName = `underwriter.${CONFIG.ensRoot}`;
  const uri = `${app}/.well-known/agent-registration.json`;

  let agentId: string | undefined = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")).agentId : undefined;
  let regTx: string | undefined = existsSync(STATE) ? JSON.parse(readFileSync(STATE, "utf8")).tx : undefined;
  if (!agentId) {
    const w = agentHederaWallet();
    const hash = await w.writeContract({ address: IDENTITY_REGISTRY, abi: identityAbi, functionName: "register", args: [uri], gas: 1_500_000n });
    console.log("register tx", hash);
    const r = await hederaPublic.waitForTransactionReceipt({ hash, timeout: 120_000 });
    if (r.status !== "success") throw new Error("register reverted");
    for (const l of r.logs) {
      try { const e = decodeEventLog({ abi: identityAbi, data: l.data, topics: l.topics }); if (e.eventName === "Registered") agentId = e.args.agentId.toString(); } catch { /* other log */ }
    }
    if (!agentId) throw new Error("no Registered event in the receipt");
    regTx = hash;
    mkdirSync("data", { recursive: true });
    writeFileSync(STATE, JSON.stringify({ agentId, registry: IDENTITY_REGISTRY, chain: 296, tx: hash, uri }, null, 2) + "\n");
  }
  // the app moved: point the on-chain agentURI at the new address
  if (agentId) {
    const current = await hederaPublic.readContract({ address: IDENTITY_REGISTRY, abi: identityAbi, functionName: "tokenURI", args: [BigInt(agentId)] });
    if (current !== uri) {
      const h = await agentHederaWallet().writeContract({ address: IDENTITY_REGISTRY, abi: identityAbi, functionName: "setAgentURI", args: [BigInt(agentId), uri], gas: 1_000_000n });
      const rr = await hederaPublic.waitForTransactionReceipt({ hash: h, timeout: 120_000 });
      if (rr.status !== "success") throw new Error("setAgentURI reverted");
      console.log("setAgentURI", h);
      writeFileSync(STATE, JSON.stringify({ ...JSON.parse(readFileSync(STATE, "utf8")), uri, uriTx: h }, null, 2) + "\n");
    }
  }
  console.log("agentId", agentId, `https://hashscan.io/testnet/transaction/${regTx}`);

  // the file the agentURI serves (static, from /public)
  mkdirSync("public/.well-known", { recursive: true });
  const file = registrationFile({ agentId, appUrl: app, ensName, hederaAccount: requireEnv("HEDERA_ACCOUNT_ID"), vault: CONFIG.vault as Hex, topic: requireEnv("HCS_TOPIC"), account: agentAccount().address });
  writeFileSync("public/.well-known/agent-registration.json", JSON.stringify(file, null, 2) + "\n");

  // read back what the registry holds
  const onchain = await hederaPublic.readContract({ address: IDENTITY_REGISTRY, abi: identityAbi, functionName: "tokenURI", args: [BigInt(agentId)] });
  const holder = await hederaPublic.readContract({ address: IDENTITY_REGISTRY, abi: identityAbi, functionName: "ownerOf", args: [BigInt(agentId)] });
  console.log("tokenURI", onchain, "owner", holder);
  if (holder.toLowerCase() !== agentAccount().address.toLowerCase()) throw new Error("registry owner is not the agent account");

  // ENSIP-25: the name points back at the registry entry
  const key = ensip25Key(agentId);
  const owner = createWalletClient({ account: privateKeyToAccount(normalizeKey(requireEnv("ENS_OWNER_PRIVATE_KEY"))), chain: sepolia, transport: http(CONFIG.sepoliaRpc) });
  const dns = toHex(packetToBytes(ensName));
  const hash = await owner.writeContract({ address: requireEnv("ENS_TEAM_RESOLVER") as Hex, abi: resolverAbi, functionName: "multicall", args: [[encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dns, key, "1"] })]] });
  const rc = await sepoliaPublic.waitForTransactionReceipt({ hash });
  console.log("ENSIP-25", rc.status, key, `https://sepolia.etherscan.io/tx/${hash}`);
  const back = await sepoliaPublic.getEnsText({ name: ensName, key });
  console.log("read back via ENS:", back);
  if (back !== "1") throw new Error("ENSIP-25 record did not read back");
}
main().catch((e) => { console.error(e.shortMessage ?? e.message); process.exit(1); });
