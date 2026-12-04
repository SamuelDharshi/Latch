import { readDecisions } from "@/lib/hcs";
import { CONFIG } from "@/config";
import { DecisionFeed } from "@/components/DecisionFeed";
import { AgentPanels } from "@/components/AgentPanels";
export const dynamic = "force-dynamic";

export default async function AgentPage() {
  const decisions = await readDecisions(100).catch(() => []);
  return (
    <div className="mt-4 space-y-4">
      <div>
        <h1 className="text-2xl font-bold">The underwriter agent</h1>
        <p className="text-sm text-slate-600">observe → decide → guard → act → log. Every quote, refusal, listing, hedge, settlement and payout is on Hedera Consensus Service.</p>
        <div className="mt-1 flex flex-wrap gap-3 text-xs">
          {CONFIG.agentAccountId && <a className="underline" target="_blank" rel="noreferrer" href={`https://hashscan.io/testnet/account/${CONFIG.agentAccountId}`}>agent {CONFIG.agentAccountId}</a>}
          {CONFIG.vault && <a className="underline" target="_blank" rel="noreferrer" href={`https://hashscan.io/testnet/contract/${CONFIG.vault}`}>vault</a>}
          <a className="underline" target="_blank" rel="noreferrer" href={`https://sepolia.app.ens.domains/underwriter.${CONFIG.ensRoot}`}>underwriter.{CONFIG.ensRoot}</a>
        </div>
      </div>
      <AgentPanels />
      <DecisionFeed initial={decisions} topic={CONFIG.hcsTopic} />
    </div>
  );
}
