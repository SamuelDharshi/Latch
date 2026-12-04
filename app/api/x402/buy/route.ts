import { encodeFunctionData } from "viem";
import { z } from "zod";
import { vaultAbi, vaultAddress, erc20Abi, usdAddress } from "@/lib/vault";
export const dynamic = "force-dynamic";

// Returns calldata for approve + buyLock given a signed quote (PRD §8.4). Free: the quote was the paid part.
const q = z.object({ productId: z.string(), notional: z.string(), premium: z.string(), validUntil: z.string(), nonce: z.string(), signature: z.string() });
export async function POST(req: Request) {
  const p = q.safeParse((await req.json().catch(() => null))?.quote);
  if (!p.success) return Response.json({ error: "body must be { quote } from /api/x402/quote" }, { status: 400 });
  const x = p.data;
  return Response.json({
    chainId: 296,
    steps: [
      { to: usdAddress(), data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [vaultAddress(), BigInt(x.premium)] }), description: "approve premium" },
      { to: vaultAddress(), data: encodeFunctionData({ abi: vaultAbi, functionName: "buyLock", args: [x.productId as `0x${string}`, BigInt(x.notional), BigInt(x.premium), BigInt(x.validUntil), BigInt(x.nonce), x.signature as `0x${string}`] }), description: "buyLock" },
    ],
  });
}
