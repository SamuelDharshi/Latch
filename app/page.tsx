import Link from "next/link";
import { ArrowRight, Bot, Plane, ShieldCheck, Send } from "lucide-react";
import { Hero } from "@/components/Hero";
import { Reveal } from "@/components/Reveal";
import { Sponsors } from "@/components/Sponsors";
import { Footer } from "@/components/Footer";

const cards = [
  [Plane, "Flight fares", "Fare goes up before you book? Get the difference."],
  [Send, "Money home", "Guarantee what your family receives next payday."],
  [Bot, "Run by an agent", "It prices, sells, hedges and pays. Every decision is public."],
  [ShieldCheck, "Fully collateralised", "The maximum payout is reserved the moment you buy."],
] as const;

export default function Home() {
  return (
    <>
      <Hero />
      <section className="mx-auto max-w-5xl px-4 py-24">
        <div className="grid gap-4 sm:grid-cols-2">
          {cards.map(([Icon, title, text], i) => (
            <Reveal key={title} delay={i * 0.08}>
              <div className="card h-full transition hover:-translate-y-0.5 hover:shadow-lg">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-lock-soft text-lock"><Icon size={22} /></span>
                <h3 className="mt-4 text-xl font-bold">{title}</h3>
                <p className="mt-1 text-slate-600">{text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </section>
      <Reveal className="mx-auto max-w-5xl px-4 pb-24"><Sponsors /></Reveal>
      <Reveal className="px-4 pb-10 text-center">
        <h2 className="text-4xl font-bold">Pick a price to lock.</h2>
        <Link href="/market" className="btn-primary mt-5">Open market <ArrowRight size={18} /></Link>
      </Reveal>
      <Footer />
    </>
  );
}
