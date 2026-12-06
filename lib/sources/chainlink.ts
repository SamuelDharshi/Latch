// ChainlinkSource: on-chain HBAR/USD aggregator on Hedera testnet. Settlement is trustless (settleChainlink).
import { parseAbi, type Hex } from "viem";
import { hederaPublic } from "@/lib/chain";
import type { Observation } from "./types";

const abi = parseAbi([
  "function latestRoundData() view returns (uint80, int256, uint256, uint256, uint80)",
  "function getRoundData(uint80) view returns (uint80, int256, uint256, uint256, uint80)",
  "function decimals() view returns (uint8)",
]);

const toObs = (answer: bigint, updatedAt: bigint, dp: number): Observation => ({ price: Number(answer) / 10 ** dp, conf: 0, publishTime: Number(updatedAt), sourceKind: "chainlink" });

export async function chainlinkSpot(feed: Hex): Promise<Observation> {
  const [d, r] = await Promise.all([
    hederaPublic.readContract({ address: feed, abi, functionName: "decimals" }),
    hederaPublic.readContract({ address: feed, abi, functionName: "latestRoundData" }),
  ]);
  return toObs(r[1], r[3], d);
}

type Round = readonly [bigint, bigint, bigint, bigint, bigint];
type ReadRound = (id: bigint) => Promise<Round>;

/**
 * Smallest round id in (lo, hi] whose updatedAt >= expiry, given that round lo is before expiry and hi is at/after it.
 * Rounds are time-ordered, so this is a binary search: O(log n) reads instead of one read per round.
 */
export async function searchFirstAtOrAfter(read: ReadRound, lo: bigint, hi: bigint, expiryTs: number): Promise<Round> {
  let best = await read(hi);
  while (hi - lo > 1n) {
    const mid = lo + (hi - lo) / 2n;
    const r = await read(mid);
    if (Number(r[3]) >= expiryTs) { hi = mid; best = r; } else lo = mid;
  }
  return best;
}

/** Find a round before expiry by stepping back 1, 2, 4, 8... rounds, then hand over to the binary search. */
export async function firstRoundAtOrAfter(read: ReadRound, latest: Round, expiryTs: number): Promise<Round | null> {
  if (Number(latest[3]) < expiryTs) return null;
  const top = latest[0];
  let step = 1n;
  for (let i = 0; i < 24; i++) {
    const lo = top > step ? top - step : 1n;
    let r: Round;
    try { r = await read(lo); } catch { throw new Error("round history ends (feed phase change) before expiry; settle with a fresh lookup"); }
    if (Number(r[3]) < expiryTs) return searchFirstAtOrAfter(read, lo, top, expiryTs);
    if (lo === 1n) throw new Error("round history ends (feed phase change) before expiry; settle with a fresh lookup");
    step *= 2n;
  }
  throw new Error("expiry is too far back to find its round");
}

/** The one round that may settle a product: first update at or after expiry. null = not published yet. */
export async function firstRoundAfter(feed: Hex, expiryTs: number): Promise<(Observation & { roundId: bigint }) | null> {
  const d = await hederaPublic.readContract({ address: feed, abi, functionName: "decimals" });
  const read: ReadRound = (id) => hederaPublic.readContract({ address: feed, abi, functionName: "getRoundData", args: [id] }) as Promise<Round>;
  const latest = (await hederaPublic.readContract({ address: feed, abi, functionName: "latestRoundData" })) as Round;
  const r = await firstRoundAtOrAfter(read, latest, expiryTs);
  return r ? { ...toObs(r[1], r[3], d), roundId: r[0] } : null;
}
