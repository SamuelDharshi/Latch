// Publish on underwriter.<root>: ENSIP-31 payment-preference and ENSIP-28 owned accounts (with the
// account's own EIP-712 consent), plus updated ENSIP-26 text records. Signed by the TEAM key that owns the name.
// Usage: npm run ens:agent   (set NEXT_PUBLIC_APP_URL to the live app first to publish real endpoints)
import "dotenv/config";
import { createWalletClient, encodeFunctionData, decodeFunctionResult, http, namehash, parseAbi, toHex, verifyTypedData, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { packetToBytes } from "viem/ens";
import { assertTestnets, CONFIG, requireEnv } from "@/config";
import { agentAccount, normalizeKey, sepoliaPublic } from "@/lib/chain";
import { accountsKey, accountsValue, chainsValue, consent, erc7930, paymentPreference, proofKey, proofValue, HEDERA_CHAIN, SEPOLIA_CHAIN } from "@/lib/ensip-records";

assertTestnets();
const resolverAbi = parseAbi([
  "function setData(bytes name, string key, bytes value)",
  "function setText(bytes name, string key, string value)",
  "function multicall(bytes[] calls) returns (bytes[])",
]);
const universalAbi = parseAbi(["function resolve(bytes name, bytes data) view returns (bytes, address)"]);
const dataAbi = parseAbi(["function data(bytes32 node, string key) view returns (bytes)"]);
const UNIVERSAL = "0xeEeEEEeE14D718C2B47D9923Deab1335E144EeEe" as const;

async function main() {
  const name = `underwriter.${CONFIG.ensRoot}`;
  const dns = toHex(packetToBytes(name));
  const resolver = requireEnv("ENS_TEAM_RESOLVER") as Hex;
  const owner = createWalletClient({ account: privateKeyToAccount(normalizeKey(requireEnv("ENS_OWNER_PRIVATE_KEY"))), chain: sepolia, transport: http(CONFIG.sepoliaRpc) });
  const agent = agentAccount();
  const expiresAt = BigInt(Math.floor(Date.now() / 1000) + 180 * 86_400);

  // ENSIP-31: prefer USDC on Hedera testnet, then native HBAR there
  const preference = paymentPreference([erc7930(HEDERA_CHAIN, CONFIG.usd as Hex), erc7930(HEDERA_CHAIN)]);
  const records: [string, Hex][] = [["payment-preference", preference], ["accounts-chains", chainsValue([HEDERA_CHAIN, SEPOLIA_CHAIN])]];
  // ENSIP-28: the agent account consents, per chain, to being listed under this name
  for (const chain of [HEDERA_CHAIN, SEPOLIA_CHAIN]) {
    const message = consent(name, chain, agent.address, expiresAt);
    const signature = await agent.signTypedData(message);
    if (!(await verifyTypedData({ ...message, address: agent.address, signature }))) throw new Error("consent signature did not verify");
    records.push([accountsKey(chain), accountsValue([agent.address])], [proofKey(chain, agent.address), proofValue(expiresAt, signature)]);
  }

  const app = CONFIG.appUrl;
  const texts: [string, string][] = [
    ["agent-endpoint[x402]", `${app}/api/x402/quote`],
    ["x402.endpoint", `${app}/api/x402/quote`],
    ["url", app],
    ["hedera.account", CONFIG.agentAccountId ?? ""],
    ["hedera.vault", CONFIG.vault],
    ["hedera.hcsTopic", CONFIG.hcsTopic ?? ""],
  ];
  const calls = [
    ...records.map(([k, v]) => encodeFunctionData({ abi: resolverAbi, functionName: "setData", args: [dns, k, v] })),
    ...texts.map(([k, v]) => encodeFunctionData({ abi: resolverAbi, functionName: "setText", args: [dns, k, v] })),
  ];
  const hash = await owner.writeContract({ address: resolver, abi: resolverAbi, functionName: "multicall", args: [calls] });
  const receipt = await sepoliaPublic.waitForTransactionReceipt({ hash });
  console.log(receipt.status, `https://sepolia.etherscan.io/tx/${hash}`);

  // read back through the Universal Resolver, the way any client would
  await new Promise((r) => setTimeout(r, 15_000));
  for (const key of ["payment-preference", accountsKey(HEDERA_CHAIN)]) {
    const [out] = await sepoliaPublic.readContract({ address: UNIVERSAL, abi: universalAbi, functionName: "resolve", args: [dns, encodeFunctionData({ abi: dataAbi, functionName: "data", args: [namehash(name), key] })] });
    console.log(key, "=", decodeFunctionResult({ abi: dataAbi, functionName: "data", data: out }));
  }
}
main().catch((e) => { console.error(e.shortMessage ?? e.message); process.exit(1); });
