import { describe, it, expect } from "vitest";
import { hashTypedData, keccak256, toHex } from "viem";
import { consent, erc7930, paymentPreference } from "@/lib/ensip-records";

describe("ENSIP-31 payment preference", () => {
  const usdc = erc7930(1, "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48");
  const baseUsdc = erc7930(8453, "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913");
  const eth = erc7930(1);
  it("matches the spec's example bytes", () => {
    expect(usdc).toBe("0x00010000010114a0b86991c6218b36c1d19d4a2e9eb0ce3606eb48");
    expect(eth).toBe("0x00010000010100");
    expect(paymentPreference([usdc, baseUsdc, eth])).toBe("0x00010000010114a0b86991c6218b36c1d19d4a2e9eb0ce3606eb480001000002210514833589fcd6edb6e08f4c7c32d4f71b54bda0291300010000010100");
  });
  it("encodes Hedera testnet (296)", () => expect(erc7930(296)).toBe("0x00010000020128" + "00"));
});

describe("ENSIP-28 consent", () => {
  it("uses the spec's type hash", () => {
    expect(keccak256(toHex("Consent(bytes32 node,uint256 accountChainId,address account,uint256 expiresAt)"))).toBe("0x8dff32c14409d396587044aa7663b77f60b1d374ec13710f3f0acdc3a810a94d");
    expect(hashTypedData(consent("underwriter.latch.eth", 296, "0x6D841F79E83E4274eF4B6db14E557E8aae244f5e", 1n))).toMatch(/^0x[0-9a-f]{64}$/);
  });
});
