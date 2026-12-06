// Underwriter agent main loop: observe → decide → guard → act → log.
import "dotenv/config";
import http from "node:http";
import { assertTestnets, CONFIG } from "@/config";
import { logDecision } from "@/lib/hcs";
import { listerCycle } from "./lister";
import { settlerCycle } from "./settler";
import { hedgerCycle } from "./hedger";
import { settleCosts, dailySummary } from "./ledger";
import { riskSnapshot } from "./risk";
import { briefing } from "./inputs";
import { computeStats } from "./ledger";

assertTestnets();
const CYCLE_MS = Number(process.env.AGENT_CYCLE_MS ?? "60000");
const LIST_EVERY = Number(process.env.LIST_EVERY_CYCLES ?? "10");

async function step(name: string, fn: () => Promise<unknown>) {
  try { await fn(); } catch (e) { console.error(`[agent] ${name} failed:`, (e as Error).message); }
}

// Hosts such as Render need an open port; answer health checks so an uptime pinger can keep the service awake.
if (process.env.PORT) http.createServer((_, res) => { res.writeHead(200, { "content-type": "text/plain" }); res.end("latch agent ok"); }).listen(Number(process.env.PORT));

async function main() {
  console.log(`[agent] Latch underwriter starting. vault=${CONFIG.vault} topic=${CONFIG.hcsTopic} account=${CONFIG.agentAccountId}`);
  const r = await riskSnapshot();
  await logDecision({ kind: "ledger", inputs: { entry: "boot" }, decision: { ...r }, why: `agent online: free ${r.free.toFixed(2)} USDC, load ${r.loadBps}bps` });
  let i = 0;
  let lastSummaryDay = "";
  for (;;) {
    await step("settler", settlerCycle);
    await step("hedger", () => hedgerCycle());
    if (i % LIST_EVERY === 0 && process.env.AGENT_AUTO_LIST !== "false") await step("lister", listerCycle);
    if (i % 5 === 0) await step("ledger", () => settleCosts());
    if (i % Number(process.env.BRIEF_EVERY_CYCLES ?? "60") === 0) await step("briefing", async () => {
      const s = await computeStats(), now = await riskSnapshot();
      await briefing({ locksSold: s.locks.sold, premiumsUSDC: Number(s.revenue.premiums.toFixed(3)), payoutsUSDC: Number(s.payouts.toFixed(3)), inputCostsUSDC: Number(s.costs.total.toFixed(4)), vaultUSDC: now.balance, reservedUSDC: now.reserved, loadBps: now.loadBps });
    });
    const day = new Date().toISOString().slice(0, 10);
    if (day !== lastSummaryDay) { lastSummaryDay = day; await step("summary", dailySummary); }
    i++;
    await new Promise((r) => setTimeout(r, CYCLE_MS));
  }
}

main();
