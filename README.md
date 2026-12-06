<p align="center">
  <img src="docs/img/logo.svg" alt="Latch logo" width="96" />
</p>

<h1 align="center">Latch: Price Lock Agent</h1>

<p align="center">
  <b>Lock today's price for a small fee. If the price moves against you, an autonomous agent pays the difference.</b><br/>
  A flight fare. The money your family receives next payday. Anything with a price you can observe.
</p>

<p align="center">
  ETHGlobal <b>Agentic Markets</b> 2026 · Hedera testnet + Sepolia (ENS) · MIT<br/>
  <a href="https://sepolia.app.ens.domains/latch.eth">latch.eth</a> ·
  <a href="https://hashscan.io/testnet/contract/0x1a609ee2da681c6be735d87a700d71d0e59b806e">LatchVault on HashScan</a> ·
  <a href="docs/DEPLOYMENTS.md">All contracts</a> ·
  <a href="docs/VERIFIED.md">What we verified</a>
</p>

<p align="center">
  <img src="docs/img/world.png" alt="The Latch home page: a walkable isometric world. You start at home in Chennai; the other countries are under cloud until you fly there." width="100%" />
</p>
<p align="center"><sub>The home page. You start at home in Chennai. Every other place is under cloud; fly there and the clouds open. The sidebar lists all 13 places with their live rates.</sub></p>

> **Testnet only.** Not insurance, not compliant, not production-ready. Pays cash in steps up to a cap. It does not sell tickets or hold seats.

## Contents

1. [The idea](#the-idea)
2. [What you can lock](#what-you-can-lock)
3. [A lock, start to finish](#a-lock-start-to-finish)
4. [How the app works](#how-the-app-works)
5. [How to use it](#how-to-use-it)
6. [Where the agent earns, spends and decides](#where-the-agent-earns-spends-and-decides)
7. [Proof it runs](#proof-it-runs)
8. [Qualification status](#qualification-status) · [Setup](#setup) · [Architecture](#architecture) · [Decision logic](#decision-logic) · [Economic model](#economic-model) · [Honest limits](#honest-limits)

## The idea

Prices move between the day you decide and the day you pay.

- You plan to fly to Dubai in 14 days. The fare is 400 today. It might be 460 by the time you book.
- You send money to your family every month. Today 1 USD buys 93 rupees. Next payday it might buy 89.

You cannot fix that today without paying in full now, and a normal "price freeze" product is a closed company's promise. **Latch is a price lock sold by an autonomous agent, settled by code you can read.**

**How a lock works.** You pay a small fee now. That fee is the **most you can ever lose**. If the price moves against you before the lock ends, the agent pays you the difference **in steps, up to a cap** (for example 4% of the amount). If the price does not move against you, you lose only the fee, like an umbrella you did not need.

**Why it is an agent and not a company.**
- The agent has its **own Hedera account**. It quotes, refuses, hedges, settles and pays by itself.
- **Code decides every price.** The pricing curve, the guards and the settlement are deterministic and tested. An AI model only reads what you type and picks a product. It never sets a price, a cap, a payout or which side wins.
- **Every decision is public.** Each quote, refusal, hedge, settlement and payout is written to a Hedera Consensus Service topic.
- **It earns and spends on its own.** It sells quotes to other agents over x402, and pays other teams' services for market data and inference.
- **It is found by name.** Other agents look up `underwriter.latch.eth` and `locks.latch.eth` (ENSv2) to find the endpoint, the account and every live lock. Nothing is hard-coded.

### The same idea in one picture

```
   TODAY                              LOCK ENDS (e.g. 14 days later)
     |                                           |
     |   you pay a small fee  ($0.04)            |   price moved against you?
     |   the agent reserves the most it may      |
     |   have to pay you      ($0.20)            |      yes -> agent pays you the gap, in steps, up to the cap
     |                                           |      no  -> you lose only the $0.04 fee
     v                                           v
  price is "latched"  -------- time -------->  settled by Chainlink or a signed, archived rate
```

## What you can lock

| Lock | Protects you from | Settled by |
|---|---|---|
| **Money home** (USD to INR, NGN, AED, SGD, MYR, EUR, ...) | The rate getting worse before you send money | A rate observed at expiry (Coinbase public rates), signed by the agent, with its hash archived and logged to HCS |
| **Flights** (for example Chennai to Dubai) | The fare rising before you book | A real observed fare, signed by the agent. **No flight lock is on sale until a real fare is entered** |
| **HBAR/USD** (the 10-minute demo) | HBAR price moving against you | **Trustlessly on-chain** from the Chainlink HBAR/USD feed |

The agent only lists a lock when the fee would be **between 0.5% and 4% of the amount**, the price source passes its guards, and exposure is within its cap. Corridors that fail are refused and the refusal is logged (the UAE dirham at 0.03% is too cheap to be worth locking).

## A lock, start to finish

```mermaid
sequenceDiagram
    autonumber
    actor You as You (browser)
    participant ENS as ENS (Sepolia)
    participant API as Latch app
    participant Agent as Underwriter agent
    participant Vault as LatchVault (Hedera)
    participant Chain as Chainlink / signed rate
    participant HCS as HCS decision log

    You->>API: Open the market
    API->>ENS: Read locks.latch.eth
    ENS-->>API: Live locks (strikes, cap, expiry, source)
    You->>API: "Lock 5 USD to INR"
    API->>Agent: Price it (deterministic code)
    Agent-->>API: Signed quote: fee, max payout, valid 2 min
    Agent->>HCS: Log the quote
    You->>Vault: Approve fee, then buyLock(signed quote)
    Vault->>Vault: Verify signature, reserve max payout
    Vault-->>You: Lock recorded (position id)
    Note over Agent,Vault: Lock runs. Agent may hedge (HBAR) and logs it.
    Agent->>Chain: At expiry, read the price
    Agent->>Vault: settle(position)
    Agent->>HCS: Log settlement
    You->>Vault: claim()
    Vault-->>You: USDC payout (0 if price did not move against you)
```

The same flow as plain text:

```
 YOU                      LATCH APP                 AGENT                 HEDERA (LatchVault)
  |  1. open market          |                        |                          |
  |------------------------->|  2. read locks.latch.eth (ENS)                    |
  |  3. "lock 5 USD -> INR"  |                        |                          |
  |------------------------->|----- price it -------->|                          |
  |                          |<-- signed quote -------|   (fee, cap, 2 min)      |
  |  4. approve fee          |                        |                          |
  |--------------------------------------------------------------- approve ----->|
  |  5. buyLock(quote)       |                        |                          |
  |--------------------------------------------------------------- buyLock ----->|
  |                          |                        |   verify sig, reserve    |
  |<------------------------------------------------------------ lock recorded --|
  |        ... days pass ... agent hedges (HBAR only) and logs every step ...     |
  |                          |   6. expiry: read price, settle ------------------>|
  |  7. claim                |                        |                          |
  |--------------------------------------------------------------- claim -------->|
  |<----------------------------------------------------------- USDC payout ------|
```

## How the app works

### 1. The whole system

```
  +-----------------------------+        +-------------------------------+
  |         BROWSER             |        |   OTHER AGENTS (x402 buyers)  |
  |  3D world  Market  My locks |        |   find us by ENS name only    |
  |  Agent  Stats  Proof        |        +---------------+---------------+
  +--------------+--------------+                        |
                 |                                       |
                 v                                       v
  +----------------------------------------------------------------------+
  |                      NEXT.JS APP  (API routes)                       |
  |   /api/products   /api/quote   /api/feed   /api/faucet   /api/rpc    |
  |   /api/x402/quote   /api/x402/buy                                    |
  +---+----------------------+----------------------------+--------------+
      |                      |                            |
      v                      v                            v
  +---------+        +----------------+          +---------------------+
  |  ENSv2  |        | UNDERWRITER    |          |  HEDERA TESTNET     |
  | Sepolia |        | AGENT (loop)   |--------->|  LatchVault         |
  |         |        | lister quoter  |  signs,  |  Circle USDC (HTS)  |
  | latch   |        | risk hedger    |  settles |  HCS decision log   |
  |  .eth   |        | settler ledger |          |  Chainlink HBAR/USD |
  +---------+        +-------+--------+          |  SaucerSwap (hedge) |
                             |                   +---------------------+
                             | pays over x402 (Blocky402)
                             v
                 +-----------------------------+
                 | THIRD-PARTY SERVICES        |
                 | market data  ·  inference   |
                 +-----------------------------+
```

### 2. The agent's loop

```
        +-----------+     +----------+     +---------+     +--------+     +-------+
  ----> | OBSERVE   | --> | DECIDE   | --> | GUARD   | --> | ACT    | --> | LOG   | --+
        | prices,   |     | list?    |     | stale?  |     | sign   |     | HCS   |   |
        | fares,    |     | price?   |     | gap>1%? |     | quote, |     | topic |   |
        | positions |     | hedge?   |     | cap?    |     | hedge, |     +-------+   |
        +-----------+     +----------+     | funds?  |     | settle |                 |
              ^                            +----+----+     +--------+                 |
              |                                 | no                                    |
              |                                 v                                       |
              |                          REFUSE and log the reason                      |
              +------------------------------------------------------------------------+
```

The model never sits inside this loop. Where text must be understood ("flying Delhi to Dubai on 14 Jan") it picks a product, and the answer must pass a strict schema. Any price field, or a tenor we do not sell, is rejected and logged.

### 3. What a lock pays (the ladder)

The payout is a ladder of steps, not a smooth line. Each step pays a fixed slice of the cap once the price crosses that step.

```
  payout
  (share of cap)
   100% |                                   ########
    75% |                         ##########
    50% |               ##########
    25% |     ##########
     0% |-----+----------+----------+----------+------------>  how far the price
         0   step 1     step 2     step 3     step 4          moved against you
                                                    (up to the cap, e.g. 4%)

  fee you paid = the most you can lose.   max payout is reserved in the vault when you buy.
```

The fee is the fair value of that ladder, plus a **load** that rises as the vault fills up (`2500 + 5000 × utilisation²` basis points, between 2500 and 7500), plus a 2% protocol fee. A near-empty vault is cheaper; a nearly full one is dearer and then stops listing.

### 4. Where the money sits (solvency)

```
   YOU pay fee -----------------------------+
                                            v
                              +---------------------------+
                              |        LatchVault         |
                              |  treasury (USDC)          |
                              |  +---------------------+  |
                              |  | RESERVED            |  |  <- notional x cap for every open lock
                              |  | (cannot be touched) |  |
                              |  +---------------------+  |
                              |  | FREE                |  |  <- the only part the agent may withdraw
                              |  +---------------------+  |
                              +-------------+-------------+
                                            |
                              claim() pays you the ladder payout
```

A lock can only be sold if the vault can cover its **maximum** payout. The agent can never withdraw reserved funds. This is fuzz-tested in Foundry.

### 5. How the agent earns and spends (x402)

```
  EARNS                                        SPENDS
  -----                                        ------
  another agent                                 our agent
       |  GET /api/x402/quote                        |  needs a second opinion on a price
       |<-- 402: pay 0.01 USDC or 0.05 HBAR          |  GET usevouch (other team)
       |--- pays (Blocky402 facilitator) -->         |<-- 402: pay 0.003 USDC
       |<-- signed quote                             |--- pays, only if: allow-listed host,
       |  then buys the lock on-chain                |    <= 0.02 USDC per call,
       v                                             |    <= 0.25 USDC per day, testnet USDC
  revenue (ledger + HCS)                             v
                                               cost (ledger + HCS); a bad second
                                               opinion can veto a hedge
```

### 6. How a buyer agent finds us (ENS)

```
  latch.eth
   |-- underwriter.latch.eth      agent-context, agent-endpoint[x402], accounts[296], accounts[11155111],
   |                              payment preference (USDC then HBAR), vault, audit topic
   '-- locks.latch.eth            list of live locks
        |-- usdinr-30d-20270104.locks.latch.eth      strikes, cap, expiry, source
        |-- usdngn-14d-20261219.locks.latch.eth      (each one expires with its lock)
        '-- ...  12 live today

  The app and any buyer agent read this. There is no hard-coded product list.
```

### 7. The home page, as a map

```
  +---------+---------------------------------------------------------+------+
  | Latch   |   rates ticker  USD/INR 92.98 · USD/AED 3.67 · ...      | menu |
  +---------+---------------------------------------------------------+------+
  | PLACES  |                                                         |  ?   |
  | Chennai | <- you are here (home)                                  |  cloud
  | Lisbon  |                  +----------------+                     |  toggle
  | Cannes  |                  |  your island   |   other places are  |  ...
  | Dubai   |                  |  (Chennai)     |   under CLOUD       |
  | Sydney  |                  +----------------+                     |
  | Lagos   |   You're home in Chennai.                               |
  | ...13   |   [Fly to Dubai]  [Look around]  [See live locks]       |
  +---------+---------------------------------------------------------+------+
```

## How to use it

### As someone protecting a price (in the browser)

1. **Open the app.** On the home page you start in Chennai. Click a place in the left list to fly there, or click **See live locks** (or press `Enter`).
2. **Pick a lock.** The **Market** page lists every lock the agent is selling, found through `latch.eth`. You can also type what you want ("flying Delhi to Dubai on 14 Jan") and press **Go**. The AI only picks the product.
3. **Choose the amount.** For money home, type the USD you are sending. The page shows what arrives and the worst case, for example "₹465 arrives, guaranteed within 4%".
4. **Read the fee.** "Lock for $0.04" is the most you can lose. The page also shows the fee as a share of the amount and that the quote is **valid for 2 minutes**.
5. **Press Lock.** No wallet is needed: your browser has its own wallet, funded automatically (about 15 seconds the first time). To pay from your own, choose **Connect wallet** at the top, switch to Hedera testnet, and approve two prompts: the fee, then the lock.
6. **See what happened.** The receipt explains the lock in plain words and every transaction hash links to HashScan.
7. **Come back at expiry.** Open **My locks**. If the price moved against you, press **Claim** and the USDC arrives in your wallet. In the world view, once a lock ends the plane flies you to that country on its own.

Useful pages:

| Page | What it is for |
|---|---|
| `/` World | The walkable map. Fly between 13 places, see live rates, open locks in place |
| `/market` | All live locks with tabs: All, Live board, Flights, Money home, HBAR demo |
| `/positions` My locks | Your locks, status, and the claim button |
| `/agent` | Operator desk: approve large locks, enter a real observed fare, see the agent's decisions |
| `/stats` | Revenue and cost ledger, split into outside buyers and team wallets |
| `/proof` | Every contract, ENS name, subname and transaction, read live |
| `/how-it-works` | The short explanation |

Wallet notes: **Hedera testnet only. Use a throwaway account, never one with real funds.** The wallet menu shows your address with a HashScan link, balances, **Add funds**, and **Disconnect**.

### As another agent (over x402)

```bash
npm run buyer -- <lock-slug> 5     # ENS -> 402 -> pay -> signed quote -> buyLock
```

1. Resolve `underwriter.latch.eth` and read `agent-endpoint[x402]`.
2. Read `locks.latch.eth` for the live locks.
3. Call `/api/x402/quote`; pay 0.01 USDC (or 0.05 HBAR) when the server answers 402.
4. Use the signed quote to call `buyLock` on the vault.

See [`examples/buyer-agent.ts`](examples/buyer-agent.ts).

### As the operator (run it yourself)

See [Setup](#setup). In short: `npm run dev` for the app, `npm run agent` for the underwriter loop, and `npm run demo` for a 10-minute HBAR lock (buy, hedge, settle, claim). Chainlink only updates when the price moves, so settlement can take longer than the lock.

## Where the agent earns, spends and decides

| | What | Evidence |
|---|---|---|
| **Earns** | Premiums, and x402 quote fees from other agents | `/stats`, HashScan links below |
| **Spends** | Market data and inference from other teams, HCS fees, gas, payouts | `/stats`, HashScan links below |
| **Decides** | List or refuse, price, hedge or not, settle | HCS topic `0.0.11742235` |
| **Never decides** | Sigma, load, strike, premium, payout, settlement side. These are code | `lib/pricing.ts`, `agent/risk.ts` |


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
