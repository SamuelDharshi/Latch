"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Logo } from "./Logo";
import { BurnerBadge } from "./BurnerBadge";

const links = [["/market", "Market"], ["/positions", "My locks"], ["/agent", "Agent"], ["/stats", "Stats"], ["/how-it-works", "How"], ["/world", "World"]] as const;

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const path = usePathname();
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 40);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  if (path === "/" || path === "/world") return null; // the maps have their own controls
  return (
    <header className={`fixed inset-x-0 top-0 z-50 flex justify-center transition-all duration-300 ${scrolled ? "pt-9" : "pt-11"}`}>
      <nav className={`flex w-[min(1100px,calc(100%-1.5rem))] items-center justify-between gap-3 rounded-2xl border px-4 py-2.5 transition-all duration-300 ${scrolled ? "border-ink/10 bg-surface/90 shadow-md backdrop-blur-xl" : "border-transparent"}`}>
        <Link href="/" className="flex items-center gap-2 font-title text-lg font-bold"><Logo className="h-6 w-6 text-lock" />Latch</Link>
        <div className="flex items-center gap-1 overflow-x-auto text-sm">
          {links.map(([href, text]) => (
            <Link key={href} href={href} className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 transition hover:text-lock ${path === href ? "font-semibold text-lock" : "text-slate-600"}`}>{text}</Link>
          ))}
        </div>
        <div className="hidden sm:block"><BurnerBadge /></div>
      </nav>
    </header>
  );
}
