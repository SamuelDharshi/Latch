"use client";
import { useEffect, useState } from "react";
import { burnerAddress } from "@/lib/burner";

export function BurnerBadge() {
  const [a, setA] = useState<string>("");
  useEffect(() => setA(burnerAddress()), []);
  if (!a) return null;
  return (
    <a href={`https://hashscan.io/testnet/account/${a}`} target="_blank" rel="noreferrer" className="rounded-full bg-slate-100 px-2 py-1 mono text-[11px] text-slate-600" title="Your play-money wallet (stored in this browser)">
      {a.slice(0, 6)}…{a.slice(-4)}
    </a>
  );
}
