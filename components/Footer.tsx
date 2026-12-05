import Link from "next/link";
export function Footer() {
  return (
    <footer className="overflow-hidden pt-10">
      <div className="mx-auto flex max-w-5xl justify-center gap-6 px-4 text-sm text-slate-600">
        <Link href="/how-it-works">Docs</Link><Link href="/stats">Books</Link><Link href="/agent">Agent</Link>
        <a href="https://sepolia.app.ens.domains/underwriter.latch.eth" target="_blank" rel="noreferrer">underwriter.latch.eth</a>
      </div>
      <div aria-hidden className="select-none text-center text-[28vw] font-bold leading-[0.8] text-ink/[0.05]" style={{ fontFamily: "var(--font-hero)" }}>Latch</div>
    </footer>
  );
}
