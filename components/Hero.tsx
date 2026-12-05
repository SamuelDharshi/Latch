"use client";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { ArrowRight } from "lucide-react";
import { Logo } from "./Logo";

const LockScene = dynamic(() => import("./LockScene"), { ssr: false, loading: () => <div className="grid h-full place-items-center"><Logo className="h-32 w-32 text-lock/30" /></div> });

function Beat({ p, range, title, text }: { p: MotionValue<number>; range: [number, number, number, number]; title: string; text: string }) {
  const opacity = useTransform(p, range, [0, 1, 1, 0]);
  const y = useTransform(p, range, [24, 0, 0, -24]);
  return (
    <motion.div style={{ opacity, y }} className="pointer-events-none absolute inset-x-0 bottom-20 px-6 text-center md:bottom-auto md:left-[8%] md:right-auto md:top-1/2 md:w-80 md:text-left">
      <h2 className="text-3xl font-bold">{title}</h2>
      <p className="mt-2 text-slate-600">{text}</p>
    </motion.div>
  );
}

export function Hero() {
  const ref = useRef<HTMLDivElement>(null);
  const still = !!useReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const intro = useTransform(p, [0, 0.18], [1, 0]);
  const introY = useTransform(p, [0, 0.18], [0, -40]);
  const sceneX = useTransform(p, [0, 0.25], ["0%", "12%"]);
  return (
    <section ref={ref} className="relative h-[300vh]">
      <div className="sticky top-0 h-screen overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(60%_50%_at_70%_45%,#ccfbf1_0%,transparent_70%)]" />
        <motion.div style={{ x: sceneX }} className="absolute inset-x-0 bottom-0 top-[42%] md:left-[42%] md:top-0"><LockScene progress={p} still={still} /></motion.div>
        <motion.div style={{ opacity: intro, y: introY }} className="absolute left-0 right-0 top-24 px-6 md:left-[8%] md:right-auto md:top-1/2 md:max-w-lg md:-translate-y-1/2 md:px-0">
          <h1 className="font-hero text-5xl leading-[1.05] md:text-7xl" style={{ fontFamily: "var(--font-hero)" }}>Lock today&apos;s price.</h1>
          <p className="mt-4 text-lg text-slate-600">Pay a small fee. If the price moves against you, Latch pays you.</p>
          <div className="mt-6 flex gap-3">
            <Link href="/market" className="btn-primary">Open market <ArrowRight size={18} /></Link>
            <Link href="/agent" className="btn-ghost">Watch the agent</Link>
          </div>
        </motion.div>
        <Beat p={p} range={[0.24, 0.34, 0.5, 0.58]} title="Built as a ladder" text="Each rung is a price level, set around today's price." />
        <Beat p={p} range={[0.6, 0.68, 0.95, 1.01]} title="Pays in steps" text="Every rung the price crosses pays out. It stops at the cap." />
      </div>
    </section>
  );
}
