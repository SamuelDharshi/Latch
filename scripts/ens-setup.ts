// One-time ENSv2 setup on Sepolia (PRD §9). Run by the TEAM key that owns <root> (e.g. latch.eth).
//
//   latch.eth                 team-owned; gets a UserRegistry (subregistry) + a team PermissionedResolver
//   underwriter.latch.eth     agent identity: ENSIP-26 agent-context / agent-endpoint[...] + Latch pointers
//   locks.latch.eth           catalogue parent: its OWN UserRegistry + its OWN resolver. The agent is granted
//                             only registrar rights on that registry and text-setting rights on that resolver
//                             (Enhanced Access Control: "agent fleet as a subtree").
//
// Prereq (human): register <root> on https://sepolia.app.ens.domains with ENS_OWNER_PRIVATE_KEY's address.
import "dotenv/config";
import { createWalletClient, http, decodeEventLog, encodeFunctionData, parseAbi, zeroAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import { assertTestnets, CONFIG, requireEnv } from "@/config";
import { agentAccount, normalizeKey, sepoliaPublic } from "@/lib/chain";
import { setEnv } from "./_env";

assertTestnets();
// docs/VERIFIED.md §6 (docs.ens.domains/ens-deployments, Sepolia ENSv2)
const ENS = {
  ETHRegistry: "0xd4ebcbbdf463c9c45784603db0ddd499bc44a8b4",
  VerifiableFactory: "0xda70306c98e97ece36f997a21368e53298572991",
  UserRegistryImpl: "0x9bd8a88719068d09ecee662f36c0e3856708366a",
  PermissionedResolverImpl: "0x115eb53f0c60696633855f90b138178fb40b2b2c",
} as const satisfies Record<string, Hex>;

// PermissionedResolver needs initialize(grants, calls), unlike the UserRegistry (checked on Sourcify ABI)
const resolverInit = parseAbi(["function initialize((address account, uint256 roleBitmap)[] grants, bytes[] calls)"]);
const ALL_ROLES = BigInt("0x" + "1".repeat(64));

const proxyEvent = parseAbi(["event ProxyDeployed(address indexed sender, address indexed proxyAddress, uint256 salt, address implementation)"]);

async function main() {
  const v2 = await import("@ensdomains/ensjs/wallet/v2");
  const { getNameRegistryAddress } = await import("@ensdomains/ensjs/public/v2");
  const owner = createWalletClient({ account: privateKeyToAccount(normalizeKey(requireEnv("ENS_OWNER_PRIVATE_KEY"))), chain: sepolia, transport: http(CONFIG.sepoliaRpc) });
  const agent = (process.env.AGENT_SEPOLIA_PRIVATE_KEY ? privateKeyToAccount(normalizeKey(process.env.AGENT_SEPOLIA_PRIVATE_KEY)) : agentAccount()).address;
  const root = CONFIG.ensRoot;
  const rootLabel = root.replace(/\.eth$/, "");
  const wait = async (hash: Hex, what: string) => {
    const r = await sepoliaPublic.waitForTransactionReceipt({ hash });
    console.log(`  ✓ ${what}  https://sepolia.etherscan.io/tx/${hash}`);
    return r;
  };
  const deployed = (r: Awaited<ReturnType<typeof wait>>) => {
    for (const l of r.logs) {
      try { const d = decodeEventLog({ abi: proxyEvent, data: l.data, topics: l.topics }); return d.args.proxyAddress as Hex; } catch { /* other log */ }
    }
    throw new Error("ProxyDeployed not found");
  };
  console.log(`owner ${owner.account.address}  agent ${agent}  root ${root}`);

  // 1. latch.eth subregistry
  let rootReg = (process.env.ENS_ROOT_REGISTRY as Hex) || (await getNameRegistryAddress(sepoliaPublic, { registryAddress: ENS.ETHRegistry, label: rootLabel }).catch(() => zeroAddress));
  if (!rootReg || rootReg === zeroAddress) {
    rootReg = deployed(await wait(await v2.deploySubregistry(owner, { factoryAddress: ENS.VerifiableFactory, implAddress: ENS.UserRegistryImpl }), `deploy UserRegistry for ${root}`));
    await wait(await v2.setSubregistry(owner, { registryAddress: ENS.ETHRegistry, label: rootLabel, subregistryAddress: rootReg }), `${root} → subregistry ${rootReg}`);
  }
  console.log("root registry", rootReg);

  // 2. team resolver (underwriter + root) and a separate catalogue resolver (agent-writable)
  const teamResolver = (process.env.ENS_TEAM_RESOLVER as Hex) || deployed(await wait(await v2.deployVerifiableProxy(owner, { factoryAddress: ENS.VerifiableFactory, implAddress: ENS.PermissionedResolverImpl, callData: encodeFunctionData({ abi: resolverInit, functionName: "initialize", args: [[{ account: owner.account.address, roleBitmap: ALL_ROLES }], []] }) }), "deploy team PermissionedResolver"));
  const locksResolver = (process.env.ENS_RESOLVER as Hex) || deployed(await wait(await v2.deployVerifiableProxy(owner, { factoryAddress: ENS.VerifiableFactory, implAddress: ENS.PermissionedResolverImpl, callData: encodeFunctionData({ abi: resolverInit, functionName: "initialize", args: [[{ account: owner.account.address, roleBitmap: ALL_ROLES }], []] }) }), "deploy catalogue PermissionedResolver"));
  setEnv({ ENS_ROOT_REGISTRY: rootReg, ENS_TEAM_RESOLVER: teamResolver, ENS_RESOLVER: locksResolver });

  // 3. locks.latch.eth with its own registry
  const locksReg = (process.env.ENS_LOCKS_REGISTRY as Hex) || deployed(await wait(await v2.deploySubregistry(owner, { factoryAddress: ENS.VerifiableFactory, implAddress: ENS.UserRegistryImpl }), "deploy UserRegistry for locks"));
  const year = BigInt(Math.floor(Date.now() / 1000) + 365 * 86400);
  for (const [label, reg, res] of [["underwriter", zeroAddress, teamResolver], ["locks", locksReg, locksResolver]] as const) {
    try {
      await wait(await v2.createSubname(owner, { registryAddress: rootReg, label, owner: owner.account.address, subregistryAddress: reg, resolverAddress: res, roleBitmap: 0n, expires: year }), `create ${label}.${root}`);
    } catch (e) { console.log(`  · ${label}.${root}: ${(e as Error).message.split("\n")[0]} (already exists?)`); }
  }
  setEnv({ ENS_LOCKS_REGISTRY: locksReg });

  // 4. Enhanced Access Control: agent may register (expiring) subnames under locks + set text on the catalogue resolver only
  await wait(await owner.writeContract(v2.grantRolesWriteParameters(owner, { registryAddress: locksReg, roles: ["ROLE_REGISTRAR", "ROLE_SET_RESOLVER", "ROLE_RENEW", "ROLE_UNREGISTER"] as never, account: agent, resource: 0n }) as never), "grant agent registrar roles on locks registry");
  await wait(await v2.grantResolverRoles(owner, { resolverAddress: locksResolver, targetAccount: agent, scope: "root", roles: ["ROLE_SET_TEXT"] as never }), "grant agent ROLE_SET_TEXT on catalogue resolver");

  // 5. agent identity records (ENSIP-26 + Latch pointers). Written by the team, not the agent.
  const app = CONFIG.appUrl;
  const context = JSON.stringify({
    name: "Latch underwriter", does: "Sells price locks (flight fares up, remittance FX down) for a fee; pays the difference if the price moves against you. Fully collateralised vault on Hedera testnet.",
    catalogue: `locks.${root} (text latch.live = CSV of live product slugs; each <slug>.locks.${root} carries latch.* records and expires with the lock)`,
    pay: { protocol: "x402 v2", network: "hedera:testnet", asset: "HBAR", facilitator: CONFIG.x402Facilitator, endpoint: `${app}/api/x402/quote` },
    settle: "buyLock on Hedera EVM (chainId 296) with the signed quote; mUSD premium",
  });
  const h = await v2.setRecords(owner, {
    name: `underwriter.${root}`, resolverAddress: teamResolver, texts: [
      { key: "agent-context", value: context },
      { key: "agent-endpoint[x402]", value: `${app}/api/x402/quote` },
      { key: "hedera.account", value: CONFIG.agentAccountId || "" },
      { key: "hedera.vault", value: CONFIG.vault },
      { key: "hedera.hcsTopic", value: CONFIG.hcsTopic || "" },
      { key: "x402.endpoint", value: `${app}/api/x402/quote` },
      { key: "latch.catalogue", value: `locks.${root}` },
      { key: "description", value: "Autonomous price-lock underwriter (testnet)" },
      { key: "url", value: app },
    ],
  });
  await wait(h, `underwriter.${root} records`);
  console.log(`\nDone. https://sepolia.app.ens.domains/underwriter.${root}`);
}
main().catch((e) => { console.error(e); process.exit(1); });
