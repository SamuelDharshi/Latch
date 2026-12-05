// The agent pays two third-party x402 services for its inputs, once. Usage: npm run buy-inputs
import "dotenv/config";
import { assertTestnets } from "@/config";
import { chainlinkSpot } from "@/lib/sources/chainlink";
import { CHAINLINK_HBAR_USD } from "@/config/assets";
import { marketSecondOpinion, briefing } from "@/agent/inputs";
import { riskSnapshot } from "@/agent/risk";

assertTestnets();
(async () => {
  const oracle = await chainlinkSpot(CHAINLINK_HBAR_USD);
  const data = await marketSecondOpinion(oracle.price, "pre-trade check");
  console.log("market data:", data);
  const r = await riskSnapshot();
  const note = await briefing({ vaultUSDC: r.balance, reservedUSDC: r.reserved, loadBps: r.loadBps, oracleHbarUsd: oracle.price, paidFeedHbarUsd: data.paidPrice ?? null });
  console.log("briefing:", note.why, note.tx);
  process.exit(0);
})().catch((e) => { console.error(e.message); process.exit(1); });
