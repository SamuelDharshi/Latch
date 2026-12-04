// Product catalogue: ENS is canonical (PRD §9.2). Falls back to vault ProductCreated events
// (still on-chain, never a JSON file) when ENS isn't configured yet.
import type { Hex } from "viem";
import { ASSETS, type AssetConfig } from "@/config/assets";
import { readCatalogue } from "@/lib/ens";
import { assetIdOf, readProduct, vaultEvents, type OnchainProduct } from "@/lib/vault";

export type ProductView = OnchainProduct & {
  slug: string;
  ensName?: string;
  asset: AssetConfig;
  sigma: number;
  label: string;
  discoveredVia: "ens" | "vault-events";
  createdSpot?: number;
};

const byAssetHash = new Map(ASSETS.map((a) => [assetIdOf(a.id).toLowerCase(), a]));

let cache: { at: number; items: ProductView[] } | null = null;

export async function listProducts(opts: { includeExpired?: boolean; fresh?: boolean } = {}): Promise<ProductView[]> {
  if (!opts.fresh && cache && Date.now() - cache.at < 20_000) return filter(cache.items, opts);
  let items: ProductView[] = [];
  try {
    const cat = await readCatalogue();
    items = (await Promise.all(cat.map(async (c) => {
      const pid = c.records["latch.productId"] as Hex;
      const p = await readProduct(pid).catch(() => null);
      const asset = ASSETS.find((a) => a.id === c.records["latch.asset"]);
      if (!p?.exists || !asset) return null;
      return {
        ...p, slug: c.slug, ensName: c.name, asset, sigma: Number(c.records["latch.sigma"]) || asset.sigma,
        label: c.records["latch.label"] || asset.label, discoveredVia: "ens" as const,
        createdSpot: Number(c.records["latch.spot"]) || undefined,
      };
    }))).filter(Boolean) as ProductView[];
  } catch { /* ENS unavailable */ }
  if (!items.length) items = await fromVaultEvents();
  cache = { at: Date.now(), items };
  return filter(items, opts);
}

function filter(items: ProductView[], opts: { includeExpired?: boolean }) {
  const now = Date.now() / 1000;
  return opts.includeExpired ? items : items.filter((p) => !p.settled && p.expiryTs > now);
}

async function fromVaultEvents(): Promise<ProductView[]> {
  try {
    const evs = (await vaultEvents(100)).filter((e) => e.name === "ProductCreated");
    const out = await Promise.all(evs.map(async (e) => {
      const pid = e.args.productId as Hex;
      const asset = byAssetHash.get(String(e.args.assetId).toLowerCase());
      if (!asset) return null;
      const p = await readProduct(pid);
      return { ...p, slug: pid.slice(0, 10), asset, sigma: asset.sigma, label: asset.label, discoveredVia: "vault-events" as const };
    }));
    return out.filter(Boolean) as ProductView[];
  } catch {
    return [];
  }
}

export async function getProduct(idOrSlug: string): Promise<ProductView | null> {
  const all = await listProducts({ includeExpired: true });
  return all.find((p) => p.productId.toLowerCase() === idOrSlug.toLowerCase() || p.slug === idOrSlug) ?? null;
}

export function invalidateProducts() {
  cache = null;
}
