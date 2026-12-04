import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { TestnetBanner } from "@/components/TestnetBanner";
import { BurnerBadge } from "@/components/BurnerBadge";

export const metadata: Metadata = { title: "Latch: lock today's price", description: "An autonomous underwriting agent that locks a price for a small fee, and pays the difference if it moves against you." };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0f766e" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen">
        <TestnetBanner />
        <header className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-3">
          <Link href="/" className="flex items-center gap-2 text-lg font-bold"><span aria-hidden>🔒</span> Latch</Link>
          <nav className="flex items-center gap-3 text-sm text-slate-600">
            <Link href="/positions">My locks</Link>
            <Link href="/agent">Agent</Link>
            <Link href="/stats" className="hidden sm:inline">Stats</Link>
            <Link href="/how-it-works" className="hidden sm:inline">How</Link>
            <BurnerBadge />
          </nav>
        </header>
        <main className="mx-auto max-w-3xl px-4 pb-24">{children}</main>
        <footer className="mx-auto max-w-3xl px-4 pb-10 text-xs text-slate-500">
          Testnet play money. Not insurance, not a held seat: Latch pays cash in steps up to a cap. Fare locks settle from a trusted operator&apos;s signed observations.{" "}
          <Link className="underline" href="/how-it-works">How it works</Link> · <Link className="underline" href="/stats">Stats</Link>
        </footer>
      </body>
    </html>
  );
}
