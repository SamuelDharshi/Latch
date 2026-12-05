"use client";
import Link from "next/link";
import { motion, useMotionTemplate, useMotionValue } from "motion/react";
import { ArrowUpRight, Coins, Plane, Send } from "lucide-react";
import { timeLeft, type P } from "./useProducts";

export function MarketCard({ p, i }: { p: P; i: number }) {
  const x = useMotionValue(-200), y = useMotionValue(-200);
  const glow = useMotionTemplate`radial-gradient(220px circle at ${x}px ${y}px, rgba(20,184,166,0.16), transparent 70%)`;
  const Icon = p.class === "fare" ? Plane : p.class === "fx" ? Send : Coins;
  return (
    <motion.div layout initial={{ opacity: 0, y: 30, rotateX: -12 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ delay: i * 0.06, type: "spring", stiffness: 160, damping: 20 }} whileHover={{ y: -6 }} style={{ transformPerspective: 900 }}>
      <Link href={`/lock/${p.productId}`} onMouseMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); x.set(e.clientX - r.left); y.set(e.clientY - r.top); }} className="card group relative block overflow-hidden hover:border-lock hover:shadow-xl">
        <motion.span aria-hidden className="pointer-events-none absolute inset-0 opacity-0 transition group-hover:opacity-100" style={{ background: glow }} />
        <div className="relative">
          <div className="flex items-center justify-between">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-lock-soft text-lock"><Icon size={20} /></span>
            <ArrowUpRight size={18} className="text-slate-400 transition group-hover:text-lock" />
          </div>
          <h3 className="mt-3 text-lg font-bold">{p.label}</h3>
          <div className="mt-3 flex h-10 items-end gap-1" aria-hidden>
            {p.strikes.map((_, k) => <motion.span key={k} className="flex-1 rounded-sm bg-lock/70" initial={{ height: 4 }} animate={{ height: 10 + ((k + 1) / p.strikes.length) * 30 }} transition={{ delay: 0.2 + i * 0.06 + k * 0.05 }} />)}
          </div>
          <dl className="mono mt-3 flex justify-between text-xs text-slate-600">
            <div><dt className="text-slate-400">cap</dt><dd>{(p.cap * 100).toFixed(0)}%</dd></div>
            <div><dt className="text-slate-400">window</dt><dd>{timeLeft(p.expiryTs)}</dd></div>
            <div><dt className="text-slate-400">source</dt><dd>{p.source === "chainlink" ? "Chainlink" : p.source === "pyth" ? "Pyth" : "Signed"}</dd></div>
          </dl>
          {p.demo && <span className="mt-2 inline-block rounded bg-amber-100 px-1.5 text-[11px] text-amber-800">demo</span>}
          {p.ensName && <div className="mono mt-2 truncate text-[11px] text-slate-400">{p.ensName}</div>}
        </div>
      </Link>
    </motion.div>
  );
}
