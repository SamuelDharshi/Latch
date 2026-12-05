// The agent buys its own inputs from third-party services over x402, and acts on what it buys.
//  • market data (usevouch): an independent price, checked before the agent trades its hedge
//  • inference (rhizo, OpenAI-compatible): intent parsing and plain-words briefings. Never prices.
import { z } from "zod";
import { CONFIG } from "@/config";
import { payAndFetch } from "@/lib/x402-pay";
import { logDecision, sha256 } from "@/lib/hcs";
import { recordCost } from "./ledger";

export const VOUCH_URL = "https://usevouch.fly.dev/v1/price?pair=HBAR-USDC";
export const INFERENCE_URL = "https://api.rhizo.reza.dev/v1/chat/completions";
export const INFERENCE_MODELS = (process.env.X402_LLM_MODELS ?? "nvidia/nemotron-3.5-bolt,nvidia/nemotron-3-super-120b").split(",");

/** Find the first plausible HBAR price in a third-party payload without assuming its exact shape. */
export function findPrice(v: unknown, depth = 0): number | null {
  if (!v || typeof v !== "object" || depth > 3) return null;
  const o = v as Record<string, unknown>;
  for (const k of ["price", "median", "mid", "value"]) {
    const n = Number(o[k]);
    if (Number.isFinite(n) && n > 0) return n;
  }
  for (const x of Object.values(o)) { const n = findPrice(x, depth + 1); if (n !== null) return n; }
  return null;
}

export type SecondOpinion = { ok: boolean; reason: string; paidPrice?: number; gap?: number; tx?: string };

export async function marketSecondOpinion(oraclePrice: number, purpose: string): Promise<SecondOpinion> {
  try {
    const r = await payAndFetch(VOUCH_URL);
    if (!r.tx) return { ok: false, reason: `data purchase failed (HTTP ${r.status})` };
    await recordCost("market-data", r.usd, `x402 usevouch HBAR price for ${purpose}, paid to ${r.payTo}`, sha256(r.text), r.tx);
    const price = findPrice(JSON.parse(r.text));
    if (price === null) return { ok: false, reason: "paid data had no readable price", tx: r.tx };
    const gap = Math.abs(price - oraclePrice) / oraclePrice;
    const ok = gap <= CONFIG.maxOracleGap;
    return { ok, paidPrice: price, gap, tx: r.tx, reason: ok ? `paid feed ${price} agrees with oracle ${oraclePrice} (${(gap * 100).toFixed(2)}%)` : `paid feed ${price} disagrees with oracle ${oraclePrice} by ${(gap * 100).toFixed(2)}%` };
  } catch (e) {
    return { ok: false, reason: (e as Error).message.slice(0, 160) };
  }
}

const completion = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string().nullable() }) })).min(1) });

/** One paid inference call. Returns the model's text. */
export async function think(system: string, user: string, purpose: string, maxTokens = 220): Promise<{ text: string; tx: string }> {
  let r: Awaited<ReturnType<typeof payAndFetch>> | null = null;
  // the upstream rate-limits sometimes (nothing is charged then): retry, alternating the provider's two models
  for (let attempt = 0; attempt < 5; attempt++) {
    r = await payAndFetch(INFERENCE_URL, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ model: INFERENCE_MODELS[attempt % INFERENCE_MODELS.length], max_tokens: maxTokens, temperature: 0, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
    });
    if (r.tx || (r.status !== 429 && r.status < 500)) break;
    await new Promise((s) => setTimeout(s, 4000 * (attempt + 1)));
  }
  if (!r) throw new Error("inference unavailable");
  if (!r.tx) throw new Error(`inference not paid (HTTP ${r.status}): ${r.text.slice(0, 120)}`);
  await recordCost("llm-inference", r.usd, `x402 inference for ${purpose}, paid to ${r.payTo}`, sha256(r.text), r.tx);
  const text = completion.parse(JSON.parse(r.text)).choices[0].message.content ?? "";
  return { text: text.trim(), tx: r.tx };
}

/** A plain-words note on the current books, written by the paid model, published to HCS. */
export async function briefing(facts: Record<string, unknown>) {
  const { text, tx } = await think(
    "You are the narrator of an automated underwriting agent. In at most two short sentences, describe its current state using only the numbers given. No advice, no predictions, no new numbers.",
    JSON.stringify(facts), "books briefing", 160,
  );
  return logDecision({ kind: "ledger", inputs: { entry: "briefing", facts }, tx, why: text.replace(/\s+/g, " ").slice(0, 400) || "(empty briefing)" });
}
