import { describe, it, expect, beforeAll } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateProposal, rulesParse } from "@/agent/concierge";
import { sha256 } from "@/lib/hcs";
import { cheapest } from "@/lib/sources/adapters/fare-v1";

describe("concierge schema (PRD §6.2)", () => {
  it("accepts a clean proposal", () => {
    expect(validateProposal({ assetId: "usdngn", notional: 500, tenorDays: 14, explanation: "x" }).ok).toBe(true);
  });
  it.each(["premium", "sigma", "loadBps", "strikes", "payout", "side"])("rejects an LLM output that sets %s", (k) => {
    const r = validateProposal({ assetId: "usdngn", notional: 500, tenorDays: 14, explanation: "x", [k]: 0.01 });
    expect(r.ok).toBe(false);
  });
  it("rejects unknown products and tenors", () => {
    expect(validateProposal({ assetId: "gold", notional: 500, tenorDays: 14, explanation: "x" }).ok).toBe(false);
    expect(validateProposal({ assetId: "usdngn", notional: 500, tenorDays: 9, explanation: "x" }).ok).toBe(false);
  });
  it("fare needs a departure date", () => {
    expect(validateProposal({ assetId: "fare-del-dxb-eco", notional: 300, tenorDays: 14, explanation: "x" }).ok).toBe(false);
  });
  it("rules fallback parses the demo sentences", () => {
    const f = rulesParse("flying Delhi to Dubai on 14 Jan");
    expect(f.ok && f.proposal.assetId).toBe("fare-del-dxb-eco");
    expect(f.ok && f.proposal.departureDate).toMatch(/-01-14$/);
    const m = rulesParse("flying Chennai to Dubai on 14 Jan");
    expect(m.ok && m.proposal.assetId).toBe("fare-maa-dxb-eco");
    const t = rulesParse("sending $500 to Lagos");
    expect(t.ok && t.proposal.assetId).toBe("usdngn");
    expect(t.ok && t.proposal.notional).toBe(500);
  });
});

describe("attested evidence (PRD §8.5)", () => {
  let verifyArchived: typeof import("@/lib/sources/attested").verifyArchived;
  let recordManual: typeof import("@/lib/sources/attested").recordManual;
  const cwd = process.cwd();
  beforeAll(async () => {
    process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), "latch-")));
    ({ verifyArchived, recordManual } = await import("@/lib/sources/attested"));
  });
  it("manual attestation round-trips and verifies", () => {
    const o = recordManual({ assetId: "fare-del-dxb-eco", query: { departureDate: "2027-01-14" }, price: 287.5, currency: "USD", screenshotSha256: "a".repeat(64), operator: "t" });
    expect(verifyArchived("fare-del-dxb-eco", o.publishTime, o.evidence!).ok).toBe(true);
  });
  it("rejects a hash mismatch", () => {
    const o = recordManual({ assetId: "fare-del-dxb-eco", query: { departureDate: "2027-01-14" }, price: 300, currency: "USD", screenshotSha256: "b".repeat(64), operator: "t" });
    const r = verifyArchived("fare-del-dxb-eco", o.publishTime, sha256("tampered"));
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/hash mismatch/);
  });
  it("rejects a payload that fails schema validation", () => {
    const dir = path.join(process.cwd(), "data", "attestations", "fare-del-dxb-eco");
    const raw = JSON.stringify({ kind: "manual", price: -1 });
    fs.writeFileSync(path.join(dir, "42.json"), raw);
    expect(verifyArchived("fare-del-dxb-eco", 42, sha256(raw)).ok).toBe(false);
    process.chdir(cwd);
  });
  it("fare-v1 picks the cheapest from a provider payload", () => {
    expect(cheapest({ search_metadata: { id: "x", status: "Success" }, best_flights: [{ price: 310 }], other_flights: [{ price: 287 }, { price: 402 }] })).toBe(287);
    expect(() => cheapest({ search_metadata: { id: "x", status: "Success" } })).toThrow();
  });
});

import { rateOf } from "@/lib/sources/adapters/fx-coinbase";
describe("fx-coinbase payload", () => {
  it("reads a rate and rejects a missing one", () => {
    const p = { data: { currency: "USD", rates: { NGN: "1358.83" } } };
    expect(rateOf(p, "NGN")).toBe(1358.83);
    expect(() => rateOf(p, "INR")).toThrow();
  });
});
