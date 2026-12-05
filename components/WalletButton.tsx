"use client";
// Wallet menu: which wallet pays, its balances, its HashScan page, connect / disconnect, test funds.
import { useCallback, useEffect, useState } from "react";
import { ChevronDown, Coins, ExternalLink, LogOut, Wallet } from "lucide-react";
import { balances, burnerAddress, connectWallet, connectedAddress, disconnectWallet, hasBrowserWallet, onAccountChange } from "@/lib/burner";

const USDC = "0x0000000000000000000000000000000000068cDa" as const; // Circle testnet USDC, HTS 0.0.429274

export function WalletButton({ className = "" }: { className?: string }) {
  const [addr, setAddr] = useState("");
  const [own, setOwn] = useState(false);
  const [open, setOpen] = useState(false);
  const [bal, setBal] = useState<{ hbar: number; usdc: number } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(() => balances(USDC).then(setBal).catch(() => setBal(null)), []);
  useEffect(() => {
    setAddr(burnerAddress());
    setOwn(!!connectedAddress());
    return onAccountChange(() => window.location.reload());
  }, []);
  useEffect(() => { if (open) refresh(); }, [open, refresh]);

  async function connect() {
    setBusy(true); setMsg("Check your wallet…");
    try { await connectWallet(); window.location.reload(); }
    catch (e) { setMsg((e as Error).message.split("\n")[0].slice(0, 120)); setBusy(false); }
  }
  async function funds() {
    setBusy(true); setMsg("Sending test funds…");
    const r = await fetch("/api/faucet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address: addr }) });
    const j = await r.json().catch(() => ({}));
    setMsg(r.ok ? (j.already ? "This wallet already has test funds." : "Funded.") : String(j.error ?? "The faucet failed."));
    setBusy(false); refresh();
  }
  if (!addr) return null;
  return (
    <div className={`relative ${className}`}>
      <button onClick={() => setOpen((v) => !v)} aria-expanded={open} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-ink px-3 py-1.5 text-xs font-semibold text-surface">
        <Wallet size={14} />{own ? `${addr.slice(0, 6)}…${addr.slice(-4)}` : "Connect wallet"}<ChevronDown size={13} />
      </button>
      {open && (
        <div role="dialog" aria-label="Wallet" className="absolute right-0 top-full z-[70] mt-2 w-72 space-y-3 rounded-[18px] border border-ink/10 bg-surface p-4 text-left text-sm font-normal text-ink shadow-2xl">
          <div>
            <div className="label">{own ? "Your wallet" : "Test wallet in this browser"}</div>
            <a className="mono mt-1 inline-flex items-center gap-1 text-xs underline" target="_blank" rel="noreferrer" href={`https://hashscan.io/testnet/account/${addr}`}>{addr.slice(0, 10)}…{addr.slice(-8)} on HashScan <ExternalLink size={12} /></a>
            <div className="mono mt-1 text-xs">{bal ? `${bal.usdc.toFixed(2)} USDC · ${bal.hbar.toFixed(2)} HBAR` : "Reading balances…"}</div>
          </div>
          {!own && (hasBrowserWallet()
            ? <button disabled={busy} onClick={connect} className="btn-primary w-full py-2 text-sm">Connect MetaMask</button>
            : <a className="btn-primary w-full py-2 text-sm" target="_blank" rel="noreferrer" href="https://metamask.io/download/">Install MetaMask</a>)}
          <button disabled={busy} onClick={funds} className="btn-ghost w-full py-2 text-sm"><Coins size={15} />Get test funds</button>
          {own && <button onClick={() => { disconnectWallet(); window.location.reload(); }} className="inline-flex w-full items-center justify-center gap-1.5 text-xs font-semibold"><LogOut size={13} />Disconnect</button>}
          {msg && <p role="status" className="rounded-lg bg-white/70 p-2 text-xs">{msg}</p>}
          <p className="text-[11px] opacity-75">Hedera testnet only. Use a testnet account, never one holding real funds.</p>
        </div>
      )}
    </div>
  );
}
