"use client";
import Link from "next/link";
import { motion } from "motion/react";
import { Check, Eye, X } from "lucide-react";
import { TxLink } from "../TxLink";
import { meaning } from "./journey";
import type { Receipt } from "./LocksDrawer";

/** "What just happened", in plain steps. `receipt` is null for a preview flight. */
export function ReceiptCard({ receipt, preview, onClose }: { receipt: Receipt | null; preview: string | null; onClose: () => void }) {
  const steps = receipt
    ? [`You paid a $${receipt.fee.toFixed(2)} fee in testnet USDC.`, `The vault set aside $${receipt.maxPayout.toFixed(2)}, the most it can ever owe you.`, meaning(receipt.assetId), "Nothing more to pay. The fee is the most you can lose."]
    : ["This was only a preview flight.", "Nothing was bought and no money moved.", "No lock is on sale for this route until a real fare is observed."];
  return (
    <motion.div role="status" initial={{ opacity: 0, y: 24, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }} className="absolute left-1/2 top-24 z-50 w-[min(440px,calc(100%-2rem))] -translate-x-1/2 rounded-[20px] border border-ink/10 bg-surface p-5 text-ink shadow-2xl">
      <button aria-label="Close" onClick={onClose} className="absolute right-3 top-3 rounded-lg p-1 hover:bg-ink/5"><X size={16} /></button>
      <h2 className="flex items-center gap-2 pr-6 text-2xl">{receipt ? <Check className="text-emerald-700" /> : <Eye className="text-lock" />}{receipt ? "Locked. Here's what happened" : "Preview only"}</h2>
      <p className="mt-1 text-sm font-semibold">{receipt ? receipt.label : preview}</p>
      <ol className="mt-3 space-y-2 text-sm">{steps.map((s, i) => <li key={i} className="flex gap-2"><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-lock text-[11px] font-semibold text-white">{i + 1}</span>{s}</li>)}</ol>
      {receipt && <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><TxLink hash={receipt.tx} /><Link href="/positions" className="btn-primary py-2 text-sm">See my locks</Link></div>}
    </motion.div>
  );
}
