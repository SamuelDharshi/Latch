// ENS catalogue (PRD §9) on ENSv2 / Sepolia.
// Reads: viem getEnsText through the Universal Resolver (no address config needed on Sepolia).
// Writes: ENSjs 5.4 wallet/v2 helpers (createSubname with expiry, setRecords via PermissionedResolver multicall).
import { normalize } from "viem/ens";
import { zeroAddress, type Hex } from "viem";
import { CONFIG } from "@/config";
import { sepoliaPublic } from "@/lib/chain";

export const LOCKS = () => `locks.${CONFIG.ensRoot}`;
export const UNDERWRITER = () => `underwriter.${CONFIG.ensRoot}`;

export const PRODUCT_KEYS = [
  "latch.asset", "latch.direction", "latch.expiry", "latch.cap", "latch.sigma", "latch.strikes",
  "latch.source", "latch.evidence", "latch.productId", "latch.status", "latch.label", "latch.demo",
  "latch.spot", "latch.vault",
] as const;

export type CatalogueEntry = { name: string; slug: string; records: Record<string, string> };

export async function text(name: string, key: string): Promise<string> {
  try {
    return (await sepoliaPublic.getEnsText({ name: normalize(name), key })) ?? "";
  } catch {
    return "";
  }
}

/** Discovery: locks.<root> publishes `latch.live` = CSV of live slugs; each slug's records describe the product. */
export async function readCatalogue(): Promise<CatalogueEntry[]> {
  const live = (await text(LOCKS(), "latch.live")).split(",").map((s) => s.trim()).filter(Boolean);
  const entries = await Promise.all(live.map(async (slug) => {
    const name = `${slug}.${LOCKS()}`;
    const vals = await Promise.all(PRODUCT_KEYS.map((k) => text(name, k)));
    const records = Object.fromEntries(PRODUCT_KEYS.map((k, i) => [k, vals[i]]));
    return { name, slug, records };
  }));
  return entries.filter((e) => e.records["latch.productId"]);
}

export async function readUnderwriter() {
  const keys = ["agent-context", "agent-endpoint[x402]", "hedera.account", "hedera.vault", "hedera.hcsTopic", "x402.endpoint", "latch.catalogue", "description", "url"];
  const name = UNDERWRITER();
  const vals = await Promise.all(keys.map((k) => text(name, k)));
  return { name, records: Object.fromEntries(keys.map((k, i) => [k, vals[i]])) };
}

// ───────────── writes (agent, Sepolia) ─────────────

export function ensWriteConfig() {
  const registry = process.env.ENS_LOCKS_REGISTRY as Hex | undefined;
  const resolver = process.env.ENS_RESOLVER as Hex | undefined;
  if (!registry || !resolver) throw new Error("ENS_LOCKS_REGISTRY / ENS_RESOLVER not set (run npm run ens:setup)");
  return { registry, resolver };
}

export async function publishProduct(slug: string, expiryTs: number, records: Record<string, string>) {
  const { createSubname, setRecords } = await import("@ensdomains/ensjs/wallet/v2");
  const { agentSepoliaWallet } = await import("@/lib/chain");
  const wallet = agentSepoliaWallet();
  const { registry, resolver } = ensWriteConfig();
  const name = `${slug}.${LOCKS()}`;
  const h1 = await createSubname(wallet, {
    registryAddress: registry, label: slug, owner: wallet.account.address,
    subregistryAddress: zeroAddress, resolverAddress: resolver, roleBitmap: 0n, expires: BigInt(expiryTs),
  });
  await sepoliaPublic.waitForTransactionReceipt({ hash: h1 });
  const h2 = await setRecords(wallet, { name, resolverAddress: resolver, texts: Object.entries(records).map(([key, value]) => ({ key, value })) });
  await sepoliaPublic.waitForTransactionReceipt({ hash: h2 });
  return { name, txs: [h1, h2] };
}

export async function setTexts(name: string, records: Record<string, string>) {
  const { setRecords } = await import("@ensdomains/ensjs/wallet/v2");
  const { agentSepoliaWallet } = await import("@/lib/chain");
  const wallet = agentSepoliaWallet();
  const { resolver } = ensWriteConfig();
  const h = await setRecords(wallet, { name, resolverAddress: resolver, texts: Object.entries(records).map(([key, value]) => ({ key, value })) });
  await sepoliaPublic.waitForTransactionReceipt({ hash: h });
  return h;
}

/** Maintain the live list on locks.<root>. */
export async function setLiveList(slugs: string[]) {
  return setTexts(LOCKS(), { "latch.live": slugs.join(",") });
}
