import { readDecisions } from "@/lib/hcs";
import { riskSnapshot, approvals } from "@/agent/risk";
import { CONFIG } from "@/config";
export const dynamic = "force-dynamic";
export async function GET() {
  const [decisions, risk, queue] = await Promise.all([readDecisions(100), riskSnapshot().catch(() => null), approvals().catch(() => [])]);
  return Response.json({ topic: CONFIG.hcsTopic, decisions, risk, approvals: queue.filter((a) => a.status === "pending"), config: { maxTotalExposure: CONFIG.maxTotalExposure, humanApprovalAbove: CONFIG.humanApprovalAbove, hedgeThreshold: CONFIG.hedgeThreshold } });
}
