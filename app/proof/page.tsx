import { CONFIG } from "@/config";
import { CHAINLINK_HBAR_USD } from "@/config/assets";
import { readCatalogue, readUnderwriter } from "@/lib/ens";
import { computeStats } from "@/agent/ledger";
import { IDENTITY_REGISTRY, ensip25Key } from "@/lib/erc8004";
import ERC8004 from "@/data/erc8004.json";
import { TxLink } from "@/components/TxLink";
import { Vignette } from "@/components/island/StaticIsland";

export const dynamic = "force-dynamic";
export const metadata = { title: "Proof: contracts, names and transactions" };

const AGENT_ID = ERC8004.agentId;
const hs = (p: string) => `https://hashscan.io/testnet/${p}`;
const eth = (a: string) => `https://sepolia.etherscan.io/address/${a}`;
const ens = (n: string) => `https://sepolia.app.ens.domains/${n}`;

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className="mono break-all text-lock underline" target="_blank" rel="noreferrer" href={href}>{children}</a>;
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="grid gap-1 border-t border-ink/10 py-3 first:border-0 sm:grid-cols-[200px_1fr]"><div className="text-sm font-semibold">{label}</div><div className="text-sm">{children}</div></div>;
}

export default async function Proof() {
  const root = CONFIG.ensRoot;
  const [names, agent, stats] = await Promise.all([readCatalogue().catch(() => []), readUnderwriter().catch(() => null), computeStats().catch(() => null)]);
  const registries = [
    ["Root registry (" + root + ")", process.env.ENS_ROOT_REGISTRY],
    ["Locks registry (locks." + root + ")", process.env.ENS_LOCKS_REGISTRY],
    ["Team resolver (underwriter)", process.env.ENS_TEAM_RESOLVER],
    ["Catalogue resolver (agent may set text)", process.env.ENS_RESOLVER],
  ] as const;
  return (
    <div className="page space-y-5">
      <Vignette show={["agent", "airport", "money", "demo"]} />
      <header>
        <h1 className="text-3xl">Proof</h1>
        <p className="mt-1 text-sm">Every contract, name and transaction behind Latch. Names and transactions below are read live.</p>
      </header>

      <section className="card">
        <h2 className="text-xl">Hedera testnet</h2>
        <div className="mt-2">
          <Row label="LatchVault (contract)">{CONFIG.vault ? <Ext href={hs(`contract/${CONFIG.vault}`)}>{CONFIG.vault}</Ext> : "not set"}</Row>
          <Row label="Settlement token">Circle testnet USDC, HTS <Ext href={hs("token/0.0.429274")}>0.0.429274</Ext></Row>
          <Row label="Agent account">{CONFIG.agentAccountId ? <Ext href={hs(`account/${CONFIG.agentAccountId}`)}>{CONFIG.agentAccountId}</Ext> : "not set"}</Row>
          <Row label="Decision log (HCS topic)">{CONFIG.hcsTopic ? <Ext href={hs(`topic/${CONFIG.hcsTopic}`)}>{CONFIG.hcsTopic}</Ext> : "not set"}</Row>
          <Row label="HBAR/USD oracle">Chainlink aggregator <Ext href={hs(`contract/${CHAINLINK_HBAR_USD}`)}>{CHAINLINK_HBAR_USD}</Ext></Row>
          <Row label="ERC-8004 identity">Agent #{AGENT_ID} in the Identity Registry <Ext href={hs(`contract/${IDENTITY_REGISTRY}`)}>{IDENTITY_REGISTRY}</Ext>; registration file <Ext href={`${CONFIG.appUrl}/.well-known/agent-registration.json`}>agent-registration.json</Ext>; <Ext href={hs(`transaction/${ERC8004.tx}`)}>registration transaction</Ext></Row>
          <Row label="ENSIP-25 link">The name points back: <code className="font-mono text-xs">{ensip25Key(AGENT_ID)}</code> on underwriter.latch.eth</Row>
          <Row label="Hedge venue">SaucerSwap V1 router <Ext href={hs("contract/0.0.19264")}>0.0.19264</Ext></Row>
          <Row label="x402 facilitator">Blocky402, <span className="mono">{CONFIG.x402Facilitator}</span></Row>
        </div>
      </section>

      <section className="card">
        <h2 className="text-xl">ENS on Sepolia</h2>
        <div className="mt-2">
          <Row label="Project name"><Ext href={ens(root)}>{root}</Ext></Row>
          <Row label="Agent"><Ext href={ens(`underwriter.${root}`)}>underwriter.{root}</Ext>{agent?.records["hedera.account"] ? <span className="ml-2">→ Hedera account {agent.records["hedera.account"]}</span> : null}</Row>
          <Row label="Catalogue"><Ext href={ens(`locks.${root}`)}>locks.{root}</Ext></Row>
          {registries.map(([label, addr]) => <Row key={label} label={label}>{addr ? <Ext href={eth(addr)}>{addr}</Ext> : "not set"}</Row>)}
          <Row label="Agent permissions">Registrar rights on the locks registry and text rights on the catalogue resolver only. The team key owns the name.</Row>
        </div>
      </section>

      <section className="card">
        <h2 className="text-xl">Subdomains, one per live lock</h2>
        <p className="mt-1 text-sm">Each lock is its own name that expires with the lock. Read from <span className="mono">locks.{root}</span> just now: {names.length} live.</p>
        <ul className="mt-3 divide-y divide-ink/10 text-sm">
          {names.length === 0 && <li className="py-2">None are live right now.</li>}
          {names.map((n) => (
            <li key={n.name} className="grid gap-1 py-2 sm:grid-cols-[1fr_auto]">
              <Ext href={ens(n.name)}>{n.name}</Ext>
              <span className="text-xs">{n.records["latch.label"]} · expires {n.records["latch.expiry"] ? new Date(Number(n.records["latch.expiry"]) * 1000).toISOString().slice(0, 10) : "?"} · {n.records["latch.source"]?.split(":")[0]}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card">
        <h2 className="text-xl">Transactions</h2>
        {!stats && <p className="mt-2 text-sm">Could not read the ledger right now.</p>}
        {stats && (
          <ul className="mt-2 space-y-1.5 text-sm">
            {stats.lines.buys.map((b) => <li key={b.tx} className="flex flex-wrap items-center gap-2">Lock bought, {b.premium.toFixed(3)} USDC <TxLink hash={b.tx} /></li>)}
            {stats.lines.claims.map((c) => <li key={c.tx} className="flex flex-wrap items-center gap-2">Payout, {c.payout.toFixed(3)} USDC <TxLink hash={c.tx} /></li>)}
            {stats.lines.x402.map((x, i) => <li key={`x${i}`} className="flex flex-wrap items-center gap-2">x402 fee earned, {x.amount} {x.unit}{x.tx ? <Ext href={hs(`transaction/${x.tx.replace("@", "-").replace(".", "-")}`)}>{x.tx}</Ext> : null}</li>)}
            {stats.lines.costs.filter((c) => c.tx).map((c, i) => <li key={`c${i}`} className="flex flex-wrap items-center gap-2">Paid for {c.kind}, {c.usd.toFixed(3)} USDC<Ext href={hs(`transaction/${c.tx!.replace("@", "-").replace(".", "-")}`)}>{c.tx}</Ext></li>)}
            {stats.lines.hedges.filter((h) => h.tx).map((h, i) => <li key={`h${i}`} className="flex flex-wrap items-center gap-2">Hedge on SaucerSwap <TxLink hash={h.tx!} /></li>)}
          </ul>
        )}
        <p className="mt-3 text-xs">Setup transactions (deploy, ENS names, roles, records) are listed in docs/DEPLOYMENTS.md in the repository.</p>
      </section>
    </div>
  );
}
