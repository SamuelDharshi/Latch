import { describe, it, expect } from "vitest";
import { allowed } from "@/lib/x402-pay";
import { findPrice } from "@/agent/inputs";

const ok = { network: "hedera:testnet", asset: "0.0.429274", amount: "3000", payTo: "0.0.1" };

describe("agent x402 spending guardrails", () => {
  it("pays small testnet USDC", () => expect(allowed(ok)).toBe(true));
  it("never pays on mainnet", () => expect(allowed({ ...ok, network: "hedera:mainnet" })).toBe(false));
  it("never pays another asset", () => expect(allowed({ ...ok, asset: "0.0.0" })).toBe(false));
  it("enforces the per-call cap", () => expect(allowed({ ...ok, amount: "20001" })).toBe(false));
  it("refuses executor-based transfers", () => expect(allowed({ ...ok, extra: { assetTransferMethod: "transferExecutor" } })).toBe(false));
});

describe("reading a third-party price", () => {
  it("finds nested prices and rejects junk", () => {
    expect(findPrice({ price: 0.0444 })).toBe(0.0444);
    expect(findPrice({ data: { median: "0.05" } })).toBe(0.05);
    expect(findPrice({ note: "none" })).toBeNull();
  });
});
