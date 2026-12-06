# Latch: Price Lock Agent

**An autonomous underwriting agent that locks today's price (a flight fare, or the money your family receives next payday) for a small fee, and pays the difference if the price moves against you.** People buy locks in the browser. Other agents buy them over x402.

ETHGlobal **Agentic Markets** 2026 · From Scratch · Hedera testnet + Sepolia (ENS) · MIT

> Testnet only. Not insurance, not compliant, not production-ready. Pays cash in steps up to a cap. It does not sell tickets or hold seats.

## Proof it runs

| What | Link |
|---|---|
| Agent account `0.0.8150387` | https://hashscan.io/testnet/account/0.0.8150387 |
| LatchVault | https://hashscan.io/testnet/contract/0x1a609ee2da681c6be735d87a700d71d0e59b806e |
| Settlement token: Circle testnet USDC | https://hashscan.io/testnet/token/0.0.429274 |
| Decision log (HCS) | https://hashscan.io/testnet/topic/0.0.11742235 |
| Project name (ENSv2, Sepolia) | https://sepolia.app.ens.domains/latch.eth |
| Agent name | https://sepolia.app.ens.domains/underwriter.latch.eth |
| Lock catalogue and one subname per live lock | https://sepolia.app.ens.domains/locks.latch.eth |
| All contracts, names and setup transactions | [docs/DEPLOYMENTS.md](docs/DEPLOYMENTS.md), and the app's `/proof` page (read live) |
| **Earns:** x402 quote fee, 0.01 USDC | https://hashscan.io/testnet/transaction/1796480660.997328104 |
| ...and the lock that buyer then bought | https://hashscan.io/testnet/transaction/0x2fae2d1f99fe02ed058d9cf4f877b0c720aa4ccb1d5cf0e2a99b1cef7e5371f6 |
| **Spends:** market data from another team, 0.003 USDC over x402 | https://hashscan.io/testnet/transaction/1796479732.664913837 |
| **Spends:** AI inference from another team, 0.003 USDC over x402 | https://hashscan.io/testnet/transaction/1796480695.857313104 |
| **Decides:** that model proposed a 7-day tenor we don't sell; rejected by schema | HCS message #51 |
| **DeFi action:** delta hedge swap on SaucerSwap | https://hashscan.io/testnet/transaction/0x001fb7bd094c902edf668e05c1ffb13ec8e2a6f8ca7532345aa8388d0bd44a9e |
| Settlement from Chainlink | https://hashscan.io/testnet/transaction/0x5d91ea1fc5661259415b3382d764456cd0495f3fc555691f9bee9ffb9a97a35d |
| Claim: expected 0.100000 USDC, received 0.100000 | https://hashscan.io/testnet/transaction/0x3088ea4f806d6fd2f5deb4006e658bb2e452f2813053b759802e7b397b5effbd |
| ENSIP-28 / ENSIP-31 records | https://sepolia.etherscan.io/tx/0x419a53e6ee3b01284d293689cd9245d5f860901d408bba7c0b160029ae8e9c2f |

The x402 buyer above is **our own test account**. It proves the path works; it is **not** outside revenue.

## Qualification status

Stated as it is today. Anything not done says so.

### Hedera: Most Profitable Agent
| Requirement | Status | Where |
|---|---|---|
| Agent with its own Hedera account that earns and spends | Done | `0.0.8150387`; `lib/x402.ts` (sells), `lib/x402-pay.ts` (buys) |
| Pays for at least one of its own inputs | Done: data and inference, both to third parties | `agent/inputs.ts` |
| Receives at least one payment from a counterparty **other than the builder** | **Not yet.** Needs the public deployment and an outside buyer | `/stats` separates outside from team |
| Revenue and cost ledger on HashScan | Done; also on HCS | `/stats`, `agent/ledger.ts` |
| README with setup, architecture, economic model | This file | |
| Video of 5 minutes or less showing earning and spending | **Not yet** | `docs/DEMO-SHOTLIST.md` |

### Hedera: Smartest DeFi Agent
| Requirement | Status | Where |
|---|---|---|
| Agent decides on and executes a DeFi action on testnet | Done: SaucerSwap delta hedge | `agent/hedger.ts` |
| README covers decision logic | Below | |
| Live data | Chainlink on-chain, Coinbase rates, paid third-party feed | `lib/sources/` |
| Guardrails | Exposure cap, load curve, human approval, slippage limit, paid-data veto, x402 spend limits | `agent/risk.ts`, `lib/x402-pay.ts` |
| Decision audit trail on HCS | Done | topic `0.0.11742235` |
| Pays for its own data via x402 | Done | link above |
| ERC-8004 / HCS-14 identity | Not done (no registry integration; not faked) | |
| Video | **Not yet** | |

### ENS: Best Integration of AI Agents with ENSv2
| Ask | Status | Where |
|---|---|---|
| Names registered and resolving on Sepolia | Done: [`latch.eth`](https://sepolia.app.ens.domains/latch.eth), `underwriter.latch.eth`, `locks.latch.eth`, and 12 live lock subnames such as `usdsgd-30d-20270104.locks.latch.eth` | `scripts/ens-setup.ts`, `/proof` |
| Fleet as a subtree; expiring names | Each lock is a subname that expires with the lock | `lib/ens.ts` |
| Enhanced Access Control | Agent key holds only registrar rights on `locks.latch.eth` and text rights on its catalogue resolver | `scripts/ens-setup.ts` |
| What the agent does and how to reach it (ENSIP-26) | `agent-context`, `agent-endpoint[x402]` | |
| Accounts it operates, with signed consent (ENSIP-28) | `accounts[296]`, `accounts[11155111]` with EIP-712 proofs | `scripts/ens-agent-records.ts` |
| Preferred payment assets and chains (ENSIP-31) | USDC then HBAR on Hedera testnet, ERC-7930 encoded | `lib/ensip-records.ts` |
| No hard-coded values: app discovers locks through ENS | `/api/products` resolves `locks.latch.eth`; on-chain events are the fallback | `lib/products.ts` |
| ENSIP-25 agent registry link | Not done | |
| **Working live demo link** | **Not yet.** Records point at localhost until deployment; then `npm run ens:agent` | |

Not entered: Uniswap, Tachi, and ParticleCS (Bloxchain has no Hedera deployment).

## Setup

Node 22 and Foundry. Everything runs on **Hedera testnet (296)** and **Sepolia**; the config throws otherwise.

```bash
npm install
npm run contracts:install       # forge-std + OpenZeppelin (not vendored)
cp .env.example .env            # fill in the keys; comments explain each
npm test                        # 63 TypeScript tests
(cd contracts && forge test)    # 18 Foundry tests, including a fuzzed solvency invariant
npm run whoami                  # resolve the agent's Hedera account id
npm run deploy:contracts        # LatchVault funded with testnet USDC (faucet.circle.com)
npm run hcs:create              # HCS topic
npm run ens:setup               # ENSv2 registries, resolvers, roles
npm run ens:agent               # ENSIP-26/28/31 records (set NEXT_PUBLIC_APP_URL first)
npm run list-all                # list currency corridors that pass the rule
npm run dev                     # app on :3000
npm run agent                   # the underwriter loop
npm run demo                    # 10-minute HBAR lock: buy, hedge, settle, claim
npm run buy-inputs              # the agent buys data and inference over x402
npm run x402-selftest           # a fresh buyer pays over x402 and buys a lock (counted as team)
npm run buyer -- <slug> 5       # examples/buyer-agent.ts: ENS → x402 → buyLock
```

## Architecture

```
Browser: 3D world (/), market, lock panel, positions, agent, stats
  burner wallet by default, or a connected browser wallet
        │                                         │
        ▼                                         ▼
Next.js API  /api/{products,quote,feed,faucet,...}      ENSv2 on Sepolia
             /api/x402/{quote,buy}  ◄── buyer agents     underwriter.latch.eth
        │                                                locks.latch.eth → <slug>.locks.latch.eth
        ▼
Hedera testnet: LatchVault · Circle USDC (HTS) · Chainlink HBAR/USD · SaucerSwap · HCS
        ▲
Underwriter agent: observe → decide → guard → act → log
  lister · quoter · risk · hedger · settler · ledger · concierge
        │ pays over x402 (Blocky402 facilitator)
        ▼
Third-party services: market data (usevouch) · inference (rhizo)
```

### How Hedera is used
- **EVM contract** `LatchVault`: EIP-712 agent-signed quotes, `notional × cap` reserved on every buy, settlement and claims on-chain.
- **HTS**: settlement in Circle's testnet USDC; the vault associates itself via HIP-719.
- **HCS**: every quote, refusal, listing, hedge, settlement, payout, cost and fee.
- **x402** via Blocky402: the agent sells signed quotes (USDC or HBAR) and buys data and inference.
- **SaucerSwap V1**: the delta hedge.
- **Chainlink** HBAR/USD: on-chain settlement; only the first round at or after expiry qualifies.
- **Mirror node**: ledger, events and transaction confirmation.

### How ENS is used
A buyer agent needs one name. `underwriter.latch.eth` gives the x402 endpoint, Hedera account, vault, audit topic, accepted payment assets and owned accounts. `locks.latch.eth` lists the live locks; each lock is its own subname carrying strikes, cap, expiry and source, and it expires with the lock. The web app reads its catalogue the same way.

## Decision logic

Deterministic code decides everything involving money. A model only parses intent and narrates.

| Decision | Rule |
|---|---|
| List | Fee between 0.5% and 4% of the amount, source passes guards, exposure within cap. Refusals are logged (UAE dirham: 0.03%; rupee 14-day: 0.48%) |
| Price | Digital ladder with midpoint strikes; load = 2500 + 5000·utilisation² bps, capped at 7500; ×1.02 protocol fee |
| Quote | Refused if the print is stale, if Chainlink is more than 1% from the market, or if collateral is short |
| Large locks | Above 1,000 USDC wait for a human in `/agent` |
| Hedge | HBAR only, when the gap exceeds 25 USD (the demo forces one). **An independent price bought over x402 can veto the trade.** 1% max slippage |
| Spend | Testnet USDC only, allow-listed hosts, 0.02 USDC per call, 0.25 USDC per day. The services also advertise mainnet; it is never selectable |
| Settle | Never before expiry; refused on bad or unverifiable observations |
| Model output | Strict schema: any price field, or an unsold tenor, rejects the proposal and logs it |

## Economic model

- **Revenue:** premiums (fair value × (1 + load) × 1.02) and x402 quote fees (0.01 USDC or 0.05 HBAR).
- **Costs:** market data and inference (0.003 USDC per call), HCS fees and gas in HBAR, payouts, hedge results.
- **Solvency:** each lock reserves its maximum payout; the agent can withdraw only unreserved funds. Fuzz-tested.
- **Adapting:** utilisation raises the load; a low treasury forces maximum load and stops new listings.
- **Books today (testnet, all team-funded):** premiums about 0.21 USDC, one x402 fee, payouts 0.10 USDC, paid inputs about 0.009 USDC. **Outside revenue: zero.** These show mechanics, not economics.
- HBAR for gas was provided by the Hedera faucet. The agent does not yet earn enough to fund its own gas.

## Honest limits

- **Trusted operator for currency and fare locks.** HBAR locks settle trustlessly from Chainlink. Currency locks use Coinbase's public rate and fare locks an observed fare; both are signed by our agent with an evidence hash on HCS. A production version needs several sources and a dispute window.
- **No fare lock is on sale** without a real observed fare (operator attestation, or SerpApi if configured).
- **Chainlink updates on price movement**, so HBAR settlement can arrive up to about an hour after expiry. The 10-minute demo took 27.3 minutes.
- **Pyth was dropped:** its API key plan did not cover the feeds needed.
- **Currencies:** sigma per corridor is a configured assumption. FX is unhedged. The testnet SaucerSwap pool price does not track the market, so hedge results are illustrative.
- **Third-party services** can rate-limit or disappear; the agent then declines the trade or falls back to a rules parser.
- Payouts come in steps; the gap to the true loss is shown before buying.

## What's verified

[`docs/VERIFIED.md`](docs/VERIFIED.md) records each address, feed and endpoint with how it was checked.

## Measured numbers

| Metric | Value |
|---|---|
| Tests | 63 TypeScript, 18 Foundry |
| Pricing vectors from the spec | all reproduced (1e-6 digitals, 1e-4 money) |
| Browser purchase, new wallet to confirmed lock | about 33 s |
| `npm run demo` | 27.3 min (Chainlink published 973 s after expiry) |

## AI attribution

This codebase was written during the hackathon with **Claude Code (Anthropic)** as a coding agent, directed by the team from a written product spec. AI-written parts: pricing library and tests, contracts and tests, agent modules, web app, scripts and docs. Claude Code also ran the testnet deployments, ENS setup and test transactions with the team's testnet keys. The team made the product decisions, created and funded the wallets, and registered `latch.eth`. At runtime, intent parsing and briefings use a third-party model paid over x402; it never sets a price.

## Credit

Hopper (Price Freeze), jenzylove/freeze (BTC/ETH locks via Hegic), Roster Finance (capped-loss options). Chainlink, Pyth, SaucerSwap, Blocky402, ENS, Circle, usevouch, rhizo. City and flag artwork: original low-poly models; flags from flagcdn.com.
