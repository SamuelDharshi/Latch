"use client";
import { useState } from "react";
import { Check, Copy, ExternalLink } from "lucide-react";

export function TxLink({ hash }: { hash: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className="mono inline-flex items-center gap-1 text-xs">
      <a className="inline-flex items-center gap-1 text-lock underline" target="_blank" rel="noreferrer" href={`https://hashscan.io/testnet/transaction/${hash}`}>{hash.slice(0, 8)}…{hash.slice(-4)} <ExternalLink size={12} /></a>
      <button aria-label="Copy transaction hash" onClick={() => { navigator.clipboard.writeText(hash); setDone(true); setTimeout(() => setDone(false), 1200); }} className="text-slate-400 hover:text-lock">{done ? <Check size={12} /> : <Copy size={12} />}</button>
    </span>
  );
}
