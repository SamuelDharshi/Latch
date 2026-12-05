import { z } from "zod";
import { isAddress, parseEther } from "viem";
import { agentHederaWallet, hederaPublic, waitTx } from "@/lib/chain";
import { erc20Abi, usdAddress } from "@/lib/vault";
import { toUnits, fromUnits } from "@/lib/units";
import { CONFIG } from "@/config";
export const dynamic = "force-dynamic";

// Burner faucet (PRD §10.2): a little testnet HBAR first (this creates the Hedera account, HIP-583),
// then a small amount of Circle testnet USDC from the agent's own balance.
const HBAR_DRIP = process.env.FAUCET_HBAR ?? "3";
const recent = new Map<string, number[]>();
const body = z.object({ address: z.string().refine((a) => isAddress(a)) });

function limited(key: string, max: number) {
  const now = Date.now();
  const list = (recent.get(key) ?? []).filter((t) => t > now - 10 * 60_000);
  if (list.length >= max) return true;
  recent.set(key, [...list, now]);
  return false;
}

/** Reading a token balance reverts (INVALID_ACCOUNT_ID) until the Hedera account exists: that means zero. */
const usdcOf = (a: `0x${string}`) =>
  hederaPublic.readContract({ address: usdAddress(), abi: erc20Abi, functionName: "balanceOf", args: [a] }).catch(() => 0n);

export async function POST(req: Request) {
  const p = body.safeParse(await req.json().catch(() => null));
  if (!p.success) return Response.json({ error: "valid address required" }, { status: 400 });
  const addr = p.data.address as `0x${string}`;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  try {
    const [hbal, usdBal] = await Promise.all([hederaPublic.getBalance({ address: addr }), usdcOf(addr)]);
    const needHbar = hbal < parseEther("1");
    const needUsdc = fromUnits(usdBal) < CONFIG.faucetUsdc;
    if (!needHbar && !needUsdc) return Response.json({ ok: true, already: true });
    if (limited(addr.toLowerCase(), 2) || limited(`ip:${ip}`, 6)) return Response.json({ error: "Faucet limit reached. Try again in 10 minutes." }, { status: 429 });

    const w = agentHederaWallet();
    if (needUsdc) {
      const mine = await usdcOf(w.account.address);
      if (fromUnits(mine) < CONFIG.faucetUsdc) return Response.json({ error: "The faucet is out of test USDC. The operator can top it up at faucet.circle.com." }, { status: 503 });
    }
    let hbarTx: string | null = null;
    if (needHbar) {
      hbarTx = await w.sendTransaction({ to: addr, value: parseEther(HBAR_DRIP) });
      await waitTx(hbarTx as `0x${string}`);
    }
    let usdcTx: string | null = null;
    if (needUsdc) {
      usdcTx = await w.writeContract({ address: usdAddress(), abi: erc20Abi, functionName: "transfer", args: [addr, toUnits(CONFIG.faucetUsdc)] });
      await waitTx(usdcTx as `0x${string}`);
    }
    return Response.json({ ok: true, hbarTx, usdcTx });
  } catch (e) {
    console.error("[faucet]", e);
    return Response.json({ error: "The faucet could not reach Hedera testnet. Try again." }, { status: 502 });
  }
}
