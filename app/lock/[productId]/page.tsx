"use client";
import { use, useMemo } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useCatalogue } from "@/components/useProducts";
import { LockFlow } from "@/components/LockFlow";

export default function LockPage({ params }: { params: Promise<{ productId: string }> }) {
  const { productId } = use(params);
  const sp = useSearchParams();
  const { data } = useCatalogue();
  const p = useMemo(() => data?.products.find((x) => x.productId.toLowerCase() === productId.toLowerCase() || x.slug === productId), [data, productId]);
  if (!data) return <div className="page"><div className="card animate-pulse">Loading…</div></div>;
  if (!p) return <div className="page"><div className="card">This lock is no longer live. <Link className="underline" href="/market">Open market</Link></div></div>;
  return (
    <div className="page space-y-3">
      <h1 className="text-2xl">{p.label}{p.demo && <span className="ml-2 rounded bg-amber-100 px-2 text-sm text-amber-900">DEMO</span>}</h1>
      <LockFlow p={p} data={data} initial={Number(sp.get("notional")) || undefined} />
    </div>
  );
}
