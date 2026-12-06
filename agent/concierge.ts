// concierge (LLM): parse intent → product + notional + tenor; write the plain-words "why".
// PRD §6.2: the LLM may NOT set σ, load, strike, premium, payout or settlement side. Enforced by a strict
// schema: any extra key (e.g. "premium") makes the whole proposal invalid and it's logged as a refusal.
import { z } from "zod";
import { CONFIG } from "@/config";
import { ASSETS } from "@/config/assets";
import { logDecision } from "@/lib/hcs";
import { rule1 } from "@/lib/risk";
import { ladder, yearsFromDays } from "@/lib/pricing";

export const proposalSchema = z.object({
  assetId: z.enum(ASSETS.map((a) => a.id) as [string, ...string[]]),
  notional: z.number().positive().max(100_000),
  tenorDays: z.number().int().positive().max(365),
  departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  explanation: z.string().max(300),
}).strict();

export type Proposal = z.infer<typeof proposalSchema>;

export type ConciergeResult =
  | { ok: true; proposal: Proposal; via: "llm" | "rules"; costUsd: number }
  | { ok: false; reason: string; via: "llm" | "rules"; raw?: unknown };

const SYSTEM = `You are the intake assistant for Latch, a price-lock service. Map the user's sentence to ONE product.
Products: ${ASSETS.map((a) => `${a.id} (${a.label}; tenors ${a.tenorsDays.join("/")} days)`).join("; ")}.
Flights Chennai→Dubai map to fare-maa-dxb-eco, Delhi→Dubai to fare-del-dxb-eco, both with departureDate. Money sent to Nigeria (naira) → usdngn. Money to India (rupees) → usdinr.
Notional is the USD amount (fare price estimate in USD, or USD being sent). Choose tenorDays from the product's tenors (the window until they pay).
You never set prices, premiums, volatility, strikes, loads or payouts: those are computed by deterministic code. Call the propose_lock tool once.`;

/** Validate untrusted model output. Exported for tests. */
export function validateProposal(raw: unknown): { ok: true; proposal: Proposal } | { ok: false; reason: string } {
  const r = proposalSchema.safeParse(raw);
  if (!r.success) return { ok: false, reason: r.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; ") };
  const a = ASSETS.find((x) => x.id === r.data.assetId)!;
  if (!a.tenorsDays.includes(r.data.tenorDays)) return { ok: false, reason: `tenor ${r.data.tenorDays}d not offered for ${a.id}` };
  if (a.class === "fare" && !r.data.departureDate) return { ok: false, reason: "fare proposal without departure date" };
  return { ok: true, proposal: r.data };
}

export async function parseIntent(text: string): Promise<ConciergeResult> {
  // dedicated key so the app never picks up an unrelated ANTHROPIC_API_KEY from the shell
  const apiKey = process.env.LLM_API_KEY;
  if (!apiKey) return process.env.X402_CONCIERGE === "off" || !process.env.AGENT_PRIVATE_KEY ? rulesParse(text) : paidParse(text);
  if (process.env.LLM_BASE_URL) return openAiParse(text, apiKey);
  const { default: Anthropic } = await import("@anthropic-ai/sdk");
  const client = new Anthropic({ apiKey });
  const today = new Date().toISOString().slice(0, 10);
  let msg;
  try {
  msg = await client.messages.create({
    model: CONFIG.llmModel,
    max_tokens: 400,
    system: SYSTEM + ` Today is ${today}.`,
    tools: [{
      name: "propose_lock",
      description: "Propose a lock for the deterministic pricing engine to evaluate.",
      input_schema: {
        type: "object",
        properties: {
          assetId: { type: "string", enum: ASSETS.map((a) => a.id) },
          notional: { type: "number" },
          tenorDays: { type: "integer" },
          departureDate: { type: "string", description: "YYYY-MM-DD, flights only" },
          explanation: { type: "string" },
        },
        required: ["assetId", "notional", "tenorDays", "explanation"],
      },
    }],
    tool_choice: { type: "tool", name: "propose_lock" },
    messages: [{ role: "user", content: text.slice(0, 500) }],
  });
  } catch (e) {
    console.error("[concierge] LLM unavailable, falling back to rules:", (e as Error).message.slice(0, 120));
    return rulesParse(text);
  }
  const costUsd = (msg.usage.input_tokens * CONFIG.llmUsdPerMTokIn + msg.usage.output_tokens * CONFIG.llmUsdPerMTokOut) / 1e6;
  const { recordCost } = await import("./ledger");
  await recordCost("llm-inference", costUsd, `${CONFIG.llmModel} ${msg.usage.input_tokens}in/${msg.usage.output_tokens}out`);
  const tool = msg.content.find((c) => c.type === "tool_use");
  const raw = tool && tool.type === "tool_use" ? tool.input : null;
  const v = validateProposal(raw);
  if (!v.ok) {
    await logDecision({ kind: "refuse", inputs: { text: text.slice(0, 120), raw }, why: `LLM proposal rejected by schema: ${v.reason}` });
    return { ok: false, reason: v.reason, via: "llm", raw };
  }
  return { ok: true, proposal: v.proposal, via: "llm", costUsd };
}

/** Any OpenAI-compatible endpoint (we use NVIDIA Nemotron). Same strict schema as the other paths; rules as fallback. */
async function openAiParse(text: string, apiKey: string): Promise<ConciergeResult> {
  try {
    const system = SYSTEM.replace("Call the propose_lock tool once.", "Reply with ONLY one JSON object with keys assetId, notional, tenorDays, departureDate (flights only), explanation. No other keys.") + ` Today is ${new Date().toISOString().slice(0, 10)}.`;
    const r = await fetch(`${process.env.LLM_BASE_URL!.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: { authorization: `Bearer ${apiKey}`, "content-type": "application/json" },
      body: JSON.stringify({ model: CONFIG.llmModel, max_tokens: 500, temperature: 0, chat_template_kwargs: { enable_thinking: false }, messages: [{ role: "system", content: system }, { role: "user", content: text.slice(0, 500) }] }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!r.ok) throw new Error(`llm ${r.status}`);
    const j = (await r.json()) as { choices: { message: { content: string | null } }[]; usage?: { prompt_tokens: number; completion_tokens: number } };
    const out = j.choices[0]?.message?.content ?? "";
    const raw = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
    if (raw.departureDate === null || raw.departureDate === "") delete raw.departureDate;
    const costUsd = ((j.usage?.prompt_tokens ?? 0) * CONFIG.llmUsdPerMTokIn + (j.usage?.completion_tokens ?? 0) * CONFIG.llmUsdPerMTokOut) / 1e6;
    const { recordCost } = await import("./ledger");
    await recordCost("llm-inference", costUsd, `${CONFIG.llmModel} ${j.usage?.prompt_tokens ?? 0}in/${j.usage?.completion_tokens ?? 0}out`);
    const v = validateProposal(raw);
    if (v.ok) return { ok: true, proposal: v.proposal, via: "llm", costUsd };
    await logDecision({ kind: "refuse", inputs: { text: text.slice(0, 120), raw }, why: `LLM proposal rejected by schema: ${v.reason}` });
    return { ok: false, reason: v.reason, via: "llm", raw };
  } catch (e) {
    console.error("[concierge] LLM unavailable, falling back to rules:", (e as Error).message.slice(0, 120));
    return rulesParse(text);
  }
}

/** The same intake through a third-party model paid per call over x402. Same strict schema; rules as fallback. */
async function paidParse(text: string): Promise<ConciergeResult> {
  try {
    const { think } = await import("./inputs");
    const { text: out } = await think(
      SYSTEM.replace("Call the propose_lock tool once.", "Reply with ONLY one JSON object with keys assetId, notional, tenorDays, departureDate (flights only), explanation. No other keys.") + ` Today is ${new Date().toISOString().slice(0, 10)}.`,
      text.slice(0, 300), "concierge intake", 700,
    );
    const json = out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1);
    const raw = JSON.parse(json);
    if (raw.departureDate === null || raw.departureDate === "") delete raw.departureDate;
    const v = validateProposal(raw);
    if (v.ok) return { ok: true, proposal: v.proposal, via: "llm", costUsd: 0.003 };
    await logDecision({ kind: "refuse", inputs: { text: text.slice(0, 120), raw }, why: `LLM proposal rejected by schema: ${v.reason}` });
    return rulesParse(text);
  } catch (e) {
    console.error("[concierge] paid inference unavailable:", (e as Error).message.slice(0, 120));
    return rulesParse(text);
  }
}

/** Deterministic fallback when no LLM key is configured (labelled as such in the UI). */
export function rulesParse(text: string): ConciergeResult {
  const t = text.toLowerCase();
  const amt = Number((t.match(/\$?\s?(\d[\d,]*(?:\.\d+)?)/)?.[1] ?? "").replace(/,/g, "")) || undefined;
  const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const dm = t.match(/(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/) ?? t.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s*(\d{1,2})/);
  let departureDate: string | undefined;
  if (dm) {
    const day = Number(/\d/.test(dm[1]) ? dm[1] : dm[2]);
    const mon = months.indexOf((/\d/.test(dm[1]) ? dm[2] : dm[1]).slice(0, 3));
    const now = new Date();
    let y = now.getUTCFullYear();
    if (new Date(Date.UTC(y, mon, day)) < now) y++;
    departureDate = `${y}-${String(mon + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  let raw: Record<string, unknown> | null = null;
  const chennai = /(chennai|madras|\bmaa\b)/.test(t);
  if (/(fly|flight|dubai|\bdxb\b)/.test(t)) raw = { assetId: chennai ? "fare-maa-dxb-eco" : "fare-del-dxb-eco", notional: amt ?? 300, tenorDays: 14, departureDate, explanation: `Flight ${chennai ? "Chennai" : "Delhi"}→Dubai: fare lock for 14 days.` };
  else if (/(nigeria|naira|lagos|abuja|ngn)/.test(t)) raw = { assetId: "usdngn", notional: amt ?? 500, tenorDays: 14, explanation: "Sending USD to Nigeria: guarantee the naira that arrives." };
  else if (/(india|rupee|inr|mumbai|delhi)/.test(t)) raw = { assetId: "usdinr", notional: amt ?? 500, tenorDays: 30, explanation: "Sending USD to India: guarantee the rupees that arrive." };
  else if (/hbar/.test(t)) raw = { assetId: "hbar", notional: amt ?? 50, tenorDays: 1, explanation: "HBAR harness lock." };
  if (!raw) return { ok: false, reason: "couldn't match a product: try 'flying Delhi to Dubai on 14 Jan' or 'sending $500 to Lagos'", via: "rules" };
  const v = validateProposal(raw);
  return v.ok ? { ok: true, proposal: v.proposal, via: "rules", costUsd: 0 } : { ok: false, reason: v.reason, via: "rules" };
}

/**
 * An LLM may also propose a NEW product (e.g. a tenor or cap). It goes through the same deterministic Rule 1
 * check as a hard-coded one; rejections are logged to HCS (PRD §6.2: show one rejected proposal).
 */
export async function evaluateNewProductProposal(raw: unknown) {
  const schema = z.object({ assetId: z.enum(ASSETS.map((a) => a.id) as [string, ...string[]]), tenorDays: z.number().int().positive().max(365), spot: z.number().positive() }).strict();
  const r = schema.safeParse(raw);
  if (!r.success) {
    await logDecision({ kind: "refuse", inputs: { raw }, why: `LLM product proposal rejected: tried to set a forbidden or invalid field (${r.error.issues.map((i) => i.path.join(".") || i.message).join(", ")})` });
    return { ok: false as const, reason: "schema" };
  }
  const a = ASSETS.find((x) => x.id === r.data.assetId)!;
  const L = ladder({ direction: a.direction, S: r.data.spot, sigma: a.sigma, T: yearsFromDays(r.data.tenorDays), notional: 100, cap: a.cap, n: a.rungCount });
  const g = rule1(L.premiumPct, false);
  await logDecision({
    kind: g.ok ? "proposal" : "refuse", inputs: { proposedBy: "llm", ...r.data }, decision: { premiumPct: Number((L.premiumPct * 100).toFixed(3)) },
    why: g.ok ? `LLM proposal ${a.id} ${r.data.tenorDays}d passes Rule 1 (${(L.premiumPct * 100).toFixed(2)}%): forwarded to lister` : `LLM proposal ${a.id} ${r.data.tenorDays}d rejected: ${g.reason}`,
  });
  return g.ok ? { ok: true as const, premiumPct: L.premiumPct } : { ok: false as const, reason: g.reason };
}
