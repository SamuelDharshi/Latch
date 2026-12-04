import { z } from "zod";
import { isAddress, parseEther } from "viem";
import { agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { erc20Abi, usdAddress } from "@/lib/vault";
import { toUnits, fromUnits } from "@/lib/units";
export const dynamic = "force-dynamic";

// Burner faucet (PRD §10.2): a little testnet HBAR (auto-creates the Hedera account, HIP-583) + 500 mUSD.
const HBAR_DRIP = process.env.FAUCET_HBAR ?? "3";
const seen = new Map<string, number>();
const body = z.object({ address: z.string().refine((a) => isAddress(a)) });

export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "valid address required" }, { status: 400 });
  const addr = p.data.address as `0x${string}`;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const now = Date.now();
  for (const k of [addr.toLowerCase(), `ip:${ip}`]) if ((seen.get(k) ?? 0) > now - 10 * 60_000) return Response.json({ error: "faucet cooldown: try again in 10 minutes" }, { status: 429 });
  try {
    const usdBal = await hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [addr] });
    if (fromUnits(usdBal) >= 400) return Response.json({ error: "this wallet already has play money" }, { status: 429 });
    seen.set(addr.toLowerCase(), now); seen.set(`ip:${ip}`, now);
    const w = agentHederaWallet();
    const hbal = await hederaPublic.getBalance({ address: addr });
    let hbarTx: string | null = null;
    if (hbal < parseEther("1")) {
      hbarTx = await w.sendTransaction({ to: addr, value: parseEther(HBAR_DRIP) });
      await waitTx(hbarTx as `0x${string}`);
    }
    const mintTx = await w.writeContract({ address: usdAddress(), abi: erc20Abi, functionName: "mint", args: [addr, toUnits(500)] });
    await waitTx(mintTx);
    return Response.json({ ok: true, hbarTx, mintTx });
  } catch (e) {
    return Response.json({ error: (e as Error).message.slice(0, 200) }, { status: 500 });
  }
}
