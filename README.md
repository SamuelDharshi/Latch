# Latch: Price Lock Agent

**An autonomous underwriting agent that locks today's price for you (a flight you haven't booked, or the lira or rupees your family receives next payday) for a small fee, and pays the difference if the price moves against you.** Humans buy locks in one tap. Other agents buy them over x402.

ETHGlobal **Agentic Markets** 2026 · From Scratch · Hedera testnet (core) + Sepolia (ENS) · MIT

> Testnet play money. Not insurance, not compliant, not production-ready. Pays cash in steps up to a cap; doesn't hold a seat.

## Setup

Requirements: Node 22, Foundry. Everything runs on **Hedera testnet (chain 296)** and **Sepolia**. The config throws at startup otherwise.

```bash
npm install
npm run contracts:install       # forge-std + OpenZeppelin (not vendored in this repo)
cp .env.example .env            # fill in the keys (see the comments in the file)
npm test                        # 53 TS unit tests (all PRD §5.6 vectors)
(cd contracts && forge test)    # 17 Foundry tests incl. a fuzzed solvency invariant
npm run whoami                  # resolves the agent's Hedera account id from its key
npm run deploy:contracts        # LatchVault, funded with real testnet USDC → .env
npm run hcs:create              # HCS topic latch-decisions → .env
npm run ens:setup               # ENSv2 Sepolia: subregistries, resolvers, roles, underwriter records
npm run dev                     # app on :3000
npm run agent                   # the underwriter loop (lister, settler, hedger, ledger)
npm run demo                    # E2E: 10-min HBAR product → buy → hedge → settle (Chainlink) → claim
npm run itest:down              # down-direction integration test on the deployed vault
npm run buyer -- <slug> 100     # examples/buyer-agent.ts: ENS → x402 → buyLock
```

## Architecture

```
Next.js (App Router)  /  /lock/[id]  /positions  /agent  /stats  /how-it-works
  /api/{products,quote,price,stats,faucet,positions,decisions,concierge,approve,attest,rpc}
  /api/x402/{quote,buy}          ← paid quote endpoint for buyer agents (x402 v2, Blocky402)
        │ viem (burner wallet via /api/rpc)                 │ ENS reads (Sepolia, Universal Resolver)
        ▼                                                   ▼
Hedera EVM testnet                                  ENSv2 Sepolia
  LatchVault.sol  (EIP-712 quotes, reserve, settle)   latch.eth
  Circle USDC 0.0.429274 (HTS)                                        underwriter.latch.eth  (ENSIP-26 records)
  Chainlink HBAR/USD 0x59bC…2B4a (settleChainlink)       locks.latch.eth → <slug>.locks.latch.eth (EXPIRING)
  SaucerSwap V1 0.0.19264 (WHBAR/USDC hedge)
        ▲
Underwriter agent (Node; own Hedera account; own Sepolia key)
  observe → decide → guard → act → log
  lister · quoter · risk · hedger · settler · ledger · concierge (LLM)
        ▼
HCS topic latch-decisions (+ data/decision-log.jsonl mirror): every quote, refusal, listing, hedge, settlement, payout, cost
```

- `lib/pricing.ts`: pure ladder pricing (digital up/down, midpoint strikes, premium, payout, settlement side).
- `contracts/src/LatchVault.sol`: products, positions, `buyLock` with an agent-signed EIP-712 quote, a `notional·cap` reserve per lock, `settleChainlink` (any caller; only the first round updated at or after expiry qualifies), `settlePyth` (kept for when a Pyth plan covers our feeds), `settleAttested` (agent-signed observation), `claim` computed on-chain, `withdrawTreasury` limited to the unreserved balance, and `setPaused`.
- Product catalogue: **ENS is canonical**. `locks.latch.eth` publishes `latch.live` (the live slugs), and each `<slug>.locks.latch.eth` carries `latch.*` records and expires with the lock. `/api/products` resolves these names; it falls back to on-chain `ProductCreated` events only when ENS isn't configured.

## Decision logic

Deterministic code makes every decision that involves money. The LLM only parses intent and writes the "why" (PRD §6.2), and its output is schema-checked (`zod .strict()`): a proposal carrying `premium`, `sigma`, `strikes` or any other price field is rejected and the rejection is logged to HCS.

| Decision | Rule |
|---|---|
| List | `0.5% ≤ premium ≤ 4%` (Rule 1; demo-flagged products are exempt), the source passes the §8.5 guards, and `reserved + notional·cap ≤ MAX_TOTAL_EXPOSURE` |
| Load | `2500 + 5000·u²` bps, clamped to [2500, 7500], `u = reserved / vault balance`. Forced to max when the treasury falls below its floor, and listing stops then (graceful shutdown) |
| Quote | Rejected when the spot print is stale or has wide confidence, when the reserve exceeds free collateral, or when the premium exceeds 15% |
| Human approval | Notional above 1,000 USDC is queued on HCS until an operator approves it in `/agent` |
| Hedge | HBAR only: net Δ = Σ rungNotional·∂digital/∂S·S. A swap on SaucerSwap runs when the gap to the hedge book exceeds 25 USD, with `amountOutMin = router quote × 0.99` |
| Settle | Never before expiry. Refused when `conf/price > 0.5%`, `|publishTime − expiry| > 120 s`, or an attested payload fails schema or hash checks. Retries every 60 s and raises an alert after 10 minutes |

Visible refusals on the HCS log are the point: USD/INR 14-day (0.48%) is refused under Rule 1, and the agent lists 30/90-day instead.

## Economic model

- **Revenue:** premiums (fair value × (1 + load) × 1.02). The 2% protocol fee and the load stay with the vault treasury. x402 quote fees: 0.05 HBAR per signed quote, paid to the agent's Hedera account through Blocky402.
- **Costs:** LLM inference (metered from token usage), fare data (per call, when SerpApi is configured), payouts, and hedge P&L. Costs are logged to HCS as they happen and then **paid on-chain from the vault's free balance** (`withdrawTreasury`), so the agent pays its own way and every line has a HashScan link on `/stats`.
- **Solvency:** each lock reserves its maximum payout when it's bought, and the agent can only withdraw unreserved funds. The fuzz test asserts `balance ≥ reservedCollateral` across random buy/settle/claim/withdraw sequences.
- `/stats` separates premiums from **outside wallets** and from the team's own wallets (`data/team-wallets.json`). We never present our own test volume as organic.

## Honest limits

- **Testnet only.** This proves the mechanics, not the economics.
- **Fares settle from a trusted operator.** HBAR locks settle from the Chainlink HBAR/USD feed, on-chain. Remittance (Coinbase public rates) and fare locks settle from our agent's signed observations: the raw evidence is published and its hash is on HCS, so anyone can check our work. That is a trusted operator, not a trustless oracle. Productionising it needs a multi-source median and a dispute window.
- **Fare source:** Amadeus Self-Service was shut down on 2026-07-17. The `fare-v1` adapter queries SerpApi Google Flights (paid per call, pinned query) when `SERPAPI_KEY` is set. Otherwise fares come from **operator manual attestation** (PRD §8.3 option 2). A fare is not one number, so this carries basis risk, and the buy screen says so.
- **Why not Pyth:** since 2026-08 Hermes needs a key, and our plan is not entitled to HBAR/USD, USD/INR or USD/NGN. Chainlink on Hedera testnet has no FX corridor we need, so FX is attested. **Chainlink updates on deviation** (gaps of 4.5 to 51 minutes seen), so HBAR settlement can land up to an hour after expiry, and the agent refuses to sell while the feed is more than 1% from the market. The rupee is a managed float, so its 14-day lock (0.48%) is below the band.
- **FX is unhedged** (no venue on Hedera testnet) and sits inside the exposure cap. The testnet SaucerSwap pool price doesn't track Pyth, so hedge P&L on testnet is illustrative.
- **Pays in steps up to a cap.** The payout table and the gap to your true loss are shown before you buy.
- **ENSIP-28 / ENSIP-31** are binary data records (EIP-712 consent proofs and ERC-7930 encoding) and are **not yet implemented**. ENSIP-26 text records are. No ERC-8004/HCS-14 registry was found on Hedera testnet, so ENSIP-25 is skipped rather than faked.
- ParticleCS/Bloxchain isn't entered because Bloxchain has no Hedera testnet deployment (VERIFIED.md §6d).

## What's verified

See [`docs/VERIFIED.md`](docs/VERIFIED.md) for each item with its source and the decision taken. Highlights:

- Chain 296 was checked live on the Hashio relay.
- Pyth `0xA2aa…5729` comes from Pyth's own contract store (the commonly cited `0x8a01…` address has expired).
- Hermes now needs an API key.
- The SaucerSwap testnet router, WHBAR, and a liquid WHBAR/USDC pool were checked on-chain.
- Blocky402 `/supported` lists `hedera:testnet`.
- ENSv2 Sepolia addresses were checked.
- A&S erf misses the PRD's own 1e-4 tolerance, so we use a high-precision Φ.

## Measured numbers

| Metric | Value |
|---|---|
| Unit tests (TS / Foundry) | 54 / 18 passing |
| §5.6 vectors | all reproduced (1e-6 digitals, 1e-4 money) |
| `npm run demo` wall time (2026-12-05) | 27.3 min; Chainlink published 973 s after expiry. The PRD target of under 15 min is **not met** with this feed |
| Demo settlement / claim | [settle](https://hashscan.io/testnet/transaction/0x5d91ea1fc5661259415b3382d764456cd0495f3fc555691f9bee9ffb9a97a35d), [claim](https://hashscan.io/testnet/transaction/0x3088ea4f806d6fd2f5deb4006e658bb2e452f2813053b759802e7b397b5effbd): expected 0.100000 USDC, received 0.100000 |
| Demo hedge | [SaucerSwap swap](https://hashscan.io/testnet/transaction/0x001fb7bd094c902edf668e05c1ffb13ec8e2a6f8ca7532345aa8388d0bd44a9e) |
| Locks sold / outside wallets | _see /stats_ |
| Gas: buyLock / claim (Foundry) | ~240k / see `forge test --gas-report` |

## Deployed (Hedera testnet / Sepolia)

| What | Link |
|---|---|
| Agent account | https://hashscan.io/testnet/account/0x6D841F79E83E4274eF4B6db14E557E8aae244f5e |
| LatchVault | https://hashscan.io/testnet/contract/0x1a609ee2da681c6be735d87a700d71d0e59b806e |
| USDC (Circle testnet) | https://hashscan.io/testnet/token/0.0.429274 |
| HCS topic | https://hashscan.io/testnet/topic/0.0.11742235 |
| underwriter.latch.eth | https://sepolia.app.ens.domains/underwriter.latch.eth |

## AI attribution

This codebase was written during the hackathon with **Claude Code (Claude Opus 5.5, Anthropic)** as a coding agent, directed by the team from a written product spec. AI-written parts: pricing library and tests, Solidity contracts and Foundry tests, agent modules, Next.js app, scripts and docs. Claude Code also ran the testnet deployments, ENS setup and test transactions using the team's testnet keys. The team made the product decisions, created and funded the wallets, and registered `latch.eth`. The runtime concierge uses an Anthropic model, `claude-haiku-5-5`, for intent parsing only.

## Credit

Hopper (Price Freeze), jenzylove/freeze (BTC/ETH locks via Hegic on Arbitrum), Roster Finance (capped-loss options). Pyth, SaucerSwap, Blocky402, ENS.
