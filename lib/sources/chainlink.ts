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

/** The one round that may settle a product: first update at or after expiry. null = not published yet. */
export async function firstRoundAfter(feed: Hex, expiryTs: number): Promise<(Observation & { roundId: bigint }) | null> {
  const d = await hederaPublic.readContract({ address: feed, abi, functionName: "decimals" });
  let cur = await hederaPublic.readContract({ address: feed, abi, functionName: "latestRoundData" });
  if (Number(cur[3]) < expiryTs) return null;
  for (let i = 0; i < 500; i++) {
    const prev = await hederaPublic.readContract({ address: feed, abi, functionName: "getRoundData", args: [cur[0] - 1n] });
    if (Number(prev[3]) < expiryTs) return { ...toObs(cur[1], cur[3], d), roundId: cur[0] };
    cur = prev;
  }
  throw new Error("expiry is more than 500 rounds back");
}
