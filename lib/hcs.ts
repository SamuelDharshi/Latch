// HCS decision log (PRD §6.4): submit via @hashgraph/sdk, read back via mirror node.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { CONFIG, requireEnv } from "@/config";
import { normalizeKey } from "@/lib/chain";

export type DecisionKind =
  | "quote" | "refuse" | "list" | "hedge" | "settle" | "payout" | "ledger"
  | "approval-request" | "approval" | "attest" | "proposal";

export type Decision = {
  v: 1;
  kind: DecisionKind;
  productId?: string;
  inputs?: Record<string, unknown>;
  decision?: Record<string, unknown>;
  why: string;
  evidence?: string;
  tx?: string;
  ts: number;
};

export type LoggedDecision = Decision & { seq?: number; consensusTs?: string };

export const sha256 = (s: string | Buffer) => "sha256:" + createHash("sha256").update(s).digest("hex");

let clientP: Promise<import("@hashgraph/sdk").Client> | null = null;
async function hcsClient() {
  if (!clientP) {
    clientP = (async () => {
      const { Client, PrivateKey, AccountId } = await import("@hashgraph/sdk");
      const c = Client.forTestnet();
      c.setOperator(AccountId.fromString(requireEnv("HEDERA_ACCOUNT_ID")), PrivateKey.fromStringECDSA(normalizeKey(requireEnv("AGENT_PRIVATE_KEY")).slice(2)));
      return c;
    })();
  }
  return clientP;
}

function fit(d: Decision): string {
  let s = JSON.stringify(d);
  if (s.length <= 1000) return s;
  const slim = { ...d, inputs: { truncated: true, sha: sha256(JSON.stringify(d.inputs ?? {})) } };
  s = JSON.stringify(slim);
  if (s.length <= 1000) return s;
  return JSON.stringify({ ...slim, decision: { truncated: true }, why: d.why.slice(0, 300) });
}

function mirrorLocal(d: Decision, seq?: number) {
  try {
    const dir = path.join(process.cwd(), "data");
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, "decision-log.jsonl"), JSON.stringify({ ...d, seq }) + "\n");
  } catch { /* read-only FS (serverless): HCS is the source of truth */ }
}

/** Log a decision to HCS (and the local JSONL mirror). Never throws: logging must not break the agent. */
export async function logDecision(partial: Omit<Decision, "v" | "ts"> & { ts?: number }): Promise<LoggedDecision> {
  const d: Decision = { v: 1, ts: Math.floor(Date.now() / 1000), ...partial };
  let seq: number | undefined;
  if (CONFIG.hcsTopic && process.env.AGENT_PRIVATE_KEY && process.env.HEDERA_ACCOUNT_ID) {
    try {
      const { TopicMessageSubmitTransaction } = await import("@hashgraph/sdk");
      const c = await hcsClient();
      const resp = await new TopicMessageSubmitTransaction().setTopicId(CONFIG.hcsTopic).setMessage(fit(d)).execute(c);
      const rc = await resp.getReceipt(c);
      seq = rc.topicSequenceNumber ? Number(rc.topicSequenceNumber.toString()) : undefined;
    } catch (err) {
      console.error("[hcs] submit failed:", (err as Error).message);
    }
  }
  mirrorLocal(d, seq);
  console.log(`[${d.kind}] ${d.productId ? d.productId.slice(0, 10) + " " : ""}${d.why}${d.tx ? " tx=" + d.tx : ""}`);
  return { ...d, seq };
}

/** Read decisions back from the mirror node (newest first). */
export async function readDecisions(limit = 100): Promise<LoggedDecision[]> {
  if (!CONFIG.hcsTopic) return readLocal(limit);
  try {
    const r = await fetch(`${CONFIG.mirrorNode}/api/v1/topics/${CONFIG.hcsTopic}/messages?order=desc&limit=${Math.min(limit, 100)}`, { cache: "no-store" });
    if (!r.ok) return readLocal(limit);
    const j = (await r.json()) as { messages: { message: string; sequence_number: number; consensus_timestamp: string }[] };
    const out: LoggedDecision[] = [];
    for (const m of j.messages ?? []) {
      try {
        const d = JSON.parse(Buffer.from(m.message, "base64").toString("utf8"));
        if (d && d.v === 1) out.push({ ...d, seq: m.sequence_number, consensusTs: m.consensus_timestamp });
      } catch { /* non-JSON message */ }
    }
    return out;
  } catch {
    return readLocal(limit);
  }
}

/** Find the payload for an evidence hash in logged decisions and re-hash it. Pure, so it can be tested. */
export function findEvidence(decisions: LoggedDecision[], evidence: string): { ok: boolean; payload?: string; seq?: number; reason?: string } {
  const d = decisions.find((x) => x.evidence === evidence && typeof x.inputs?.payload === "string");
  if (!d) return { ok: false, reason: "no payload on HCS for this hash" };
  const payload = d.inputs!.payload as string;
  return sha256(payload) === evidence ? { ok: true, payload, seq: d.seq } : { ok: false, seq: d.seq, reason: "payload does not match its hash" };
}

/** Read all decisions (paginated) — used for ledger/approvals. */
export async function readAllDecisions(max = 2000): Promise<LoggedDecision[]> {
  if (!CONFIG.hcsTopic) return readLocal(max);
  const out: LoggedDecision[] = [];
  let next: string | null = `/api/v1/topics/${CONFIG.hcsTopic}/messages?order=asc&limit=100`;
  while (next && out.length < max) {
    const r: Response = await fetch(CONFIG.mirrorNode + next, { cache: "no-store" });
    if (!r.ok) break;
    const j = (await r.json()) as { messages: { message: string; sequence_number: number; consensus_timestamp: string }[]; links?: { next?: string | null } };
    for (const m of j.messages ?? []) {
      try {
        const d = JSON.parse(Buffer.from(m.message, "base64").toString("utf8"));
        if (d && d.v === 1) out.push({ ...d, seq: m.sequence_number, consensusTs: m.consensus_timestamp });
      } catch { /* skip */ }
    }
    next = j.links?.next ?? null;
  }
  return out;
}

function readLocal(limit: number): LoggedDecision[] {
  try {
    const lines = fs.readFileSync(path.join(process.cwd(), "data", "decision-log.jsonl"), "utf8").trim().split("\n");
    return lines.slice(-limit).reverse().map((l) => JSON.parse(l));
  } catch {
    return [];
  }
}

export async function createTopic(memo = "latch-decisions"): Promise<string> {
  const { TopicCreateTransaction } = await import("@hashgraph/sdk");
  const c = await hcsClient();
  const resp = await new TopicCreateTransaction().setTopicMemo(memo).execute(c);
  const rc = await resp.getReceipt(c);
  return rc.topicId!.toString();
}
