# Feedback for the sponsors: time-based settlement on Hedera

*Written for the Hedera and Chainlink teams and the hackathon judges. Every "verified" claim below comes from something we ran or read while building Latch (see `docs/VERIFIED.md`). Where a point is our reading of a design, it says so.*

## Summary

Latch sells price locks that pay out **at a moment in time** ("the HBAR price at 14:00"). Hedera gives us the pieces to do this trustlessly: an EVM, HTS tokens, and Chainlink's HBAR/USD feed. But the pieces do not fit together for **time-based settlement**:

1. **The Chainlink feed on Hedera cannot be asked "what was the price at time T?"** It can only be walked backwards, one round per RPC call, and it updates anywhere from every 4.5 minutes to every 51 minutes.
2. **There is no feed for the currencies most Hedera users send money in** (INR, NGN, TRY), so those products fall back to a trusted operator.
3. **A contract must opt into every HTS token, and the standard EVM deploy path gives it no way to do so**, so the first transfer of Circle USDC to a freshly deployed vault fails until an extra admin call runs.

None of these is a bug in the sense of "it crashes". Each is a gap between what the platform is for (real-world finance on a neutral ledger) and what a builder can do with standard tools in an afternoon. We worked around all three. This document says what the workaround costs and what a near-perfect fix looks like.

## 1. The main pain point: no price-at-time on the Hedera Chainlink feed

### What we hit (verified)

- The HBAR/USD proxy `0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a` exposes the standard `latestRoundData()` and `getRoundData(roundId)`. There is no function that takes a timestamp.
- Observed gaps between rounds: **269 s to 3060 s** (VERIFIED #10, live reads on 2026-12-05).
- A lock that should settle at expiry `T` must use "the first round published at or after `T`" (using the latest round would let anyone pick a favourable moment). To find it, `lib/sources/chainlink.ts` probes older rounds with `getRoundData` (stepping back 1, 2, 4... rounds, then a binary search). The first version walked back one round at a time, up to 500 reads; we replaced it during this hackathon, but the lookup is still a client-side workaround.
- Consequence for users: a 10-minute lock cannot settle until the feed next updates. In our two full HBAR cycles the settlement arrived **12 and 27 minutes** after listing, depending on when the feed ticked. A buyer who locked "10 minutes" waits, with no way to know how long.

### The real pain point (our reading)

The feed is built for the question every lending protocol asks: *"what is the price right now?"* An insurance, option or fare-lock product asks a different question: *"what was the price at the agreed instant?"* That is a historical lookup by time, and the interface has no answer for it. The only honest workaround is an O(n) walk through round IDs, which costs one RPC call per round, is slower the longer the buyer waits to settle, and has a second hazard we have not fixed: round IDs on a proxy encode a phase, so a walk that crosses a phase change breaks. (Our lookup detects a history that ends before expiry and stops with a clear error; it does not cross a phase change.)

Because the feed also updates only on deviation or heartbeat, the "first round after T" can be up to about 50 minutes after `T`. Time-based products on Hedera therefore get a settlement time they cannot control.

### What could have been done

- **A timestamp index at the feed layer.** Any aggregator that records `(updatedAt, roundId)` in a sorted structure can answer `roundAtOrAfter(ts)` with a binary search in O(log n) reads, or O(1) for the caller if the lookup runs on-chain.
- **A settlement-oriented update mode.** A requested, paid "update at T" (a keeper or pull-style update) would remove the dependence on price movement.

## 2. No on-chain rates for the currencies Hedera's use case targets

### What we hit (verified)

- The Hedera testnet feed directory lists no INR, NGN or TRY price (VERIFIED #10).
- So the currency locks (USD to INR, NGN, AED, SGD, MYR, EUR) cannot settle trustlessly. Latch signs a rate from public sources with an evidence hash on HCS, and since this session cross-checks it against a second source (ECB) and refuses to settle if the two differ by more than 1%. This is honest and auditable, but it is still **a trusted operator**, which is exactly what the on-chain design was meant to remove.

### Why it matters

Remittance corridors are the strongest real-world case for Hedera's low fees and fast finality. Without an on-chain rate for the destination currency, every builder in that space re-implements the same trusted operator.

### What could have been done

Publish the corridor currencies as feeds on Hedera, or publish a **verifiable attestation format** (signed rate + source + timestamp) that contracts can check on-chain. The second option does not need a new oracle network; it needs a shared schema so that "signed by the operator" becomes "signed by a quorum of known keys".

## 3. HTS token association is invisible to EVM tooling

### What we hit (verified)

- Circle's testnet USDC (HTS `0.0.429274`) is not a normal ERC-20 to a contract: the vault must **associate** with the token (HIP-719) before it can hold any. Our vault exposes `associateUsd()` (`contracts/src/LatchVault.sol`) and the deploy script has to call it, or the first transfer fails.
- Standard Foundry/viem deployment has no parameter for automatic associations, so every EVM-first team learns this from a failed transfer, not from the deploy step. (Accounts created through HIP-583 hollow accounts do get unlimited auto-associations per HIP-904; contracts deployed the standard way do not benefit.)
- The Circle faucet rejected both the Hedera account ID (`0.0.8150387`) and the EVM address and then offered only Sepolia. We had to buy testnet USDC from a thin SaucerSwap pool. A builder without HBAR to swap is stuck.

### What could have been done

- A deploy-time default of "associate with any token this contract is sent", or a one-line, documented pattern in every Hedera EVM quickstart.
- A Circle faucet option for Hedera testnet that accepts an EVM address and performs the association.

## Near-perfect solution (the proposal)

One small, additive change covers pain points 1 and 2 together: **a time-indexed read on the existing feed, plus a published schema for signed off-chain rates**.

```solidity
// Read-only extension, same proxy, no change to existing integrations.
interface IAggregatorByTime {
    /// First round whose updatedAt >= ts. Reverts if none yet.
    function roundAtOrAfter(uint256 ts) external view returns (
        uint80 roundId, int256 answer, uint256 updatedAt);
}
```

How a builder uses it: `settleChainlink` calls `roundAtOrAfter(expiry)` once. No loop, no phase edge, no 500-read worst case, and the rule "first round at or after expiry" is enforced by the feed rather than by each protocol.

For currencies without a feed, a shared EIP-712 type that Latch already uses in its own way:

```
Observation(bytes32 productId, uint256 price, uint64 observedAt, bytes32 evidenceHash)
```

Contracts accept it from a registry of signers. Today each protocol runs one signer; with a shared type, three independent signers can be required with no new contract design.

For pain point 3, one documented deploy snippet and an auto-association default.

### What Latch already does as the best workaround

| Gap | Our workaround | Cost |
|---|---|---|
| No price-at-time | Step back 1, 2, 4... rounds, then binary search with `getRoundData` (`lib/sources/chainlink.ts`, tested). On the live feed it found the same round as a linear scan in 12 reads instead of 22 for a 3-hour-old expiry | Still one RPC call per probe; a feed phase change before expiry is detected and reported, not crossed; settlement time still unpredictable |
| No INR/NGN/TRY feed | Signed rate, ECB cross-check (>1% gap refuses), evidence hash on HCS | Still a trusted operator |
| Association | `associateUsd()` admin call after deploy | Extra step; first transfer fails without it |

## Plan to land the fix

1. **Spec (week 1).** Agree the `roundAtOrAfter` signature and the Observation type with the feed team. Confirm round IDs and phases do not change the semantics.
2. **Reference implementation (weeks 2 to 3).** A wrapper contract that indexes rounds from the existing proxy, deployed on Hedera testnet, so no change to the oracle network is needed to try it.
3. **Adopt in Latch (week 4).** Replace the loop in `lib/sources/chainlink.ts` and the check inside `settleChainlink`; keep the old path as a fallback behind a flag.
4. **Publish.** One page of docs: association on deploy, timestamp lookups, and the signed-rate schema.

## How we would know it worked

- Settlement of an HBAR lock needs **1 read** instead of a dozen or more (we measured 12 with our binary search on the live feed).
- Time from expiry to settlement is bounded by the update policy, which a builder can read, not by price movement.
- A second protocol can adopt the signed-rate type without writing its own verifier.

## Risks and open questions

- Indexing every round adds storage. A sparse index (every Nth round, then a short walk) may be enough.
- Signer registries move the trust to whoever curates the registry. This is a smaller trust assumption than one operator, not zero.
- We have not tested the phase-change edge on the live proxy, so we cannot say how often it bites.

## What we are not claiming

- We did not find a crash or a security hole in any sponsor product.
- The settlement times (12 and 27 minutes) come from two runs; they show the range, not a statistic.
- We did not measure how many other builders hit the same gaps. The three gaps are what stopped us.
