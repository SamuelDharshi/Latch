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

<p align="center">
  <img src="docs/img/logos/hedera.svg" height="44" alt="Hedera"/>&nbsp;&nbsp;
  <img src="docs/img/logos/ens.svg" height="44" alt="ENS"/>&nbsp;&nbsp;
  <img src="docs/img/logos/usdc.svg" height="44" alt="Circle USDC"/>&nbsp;&nbsp;
  <img src="docs/img/logos/chainlink.svg" height="44" alt="Chainlink"/>&nbsp;&nbsp;
  <img src="docs/img/logos/saucerswap.jpg" height="44" alt="SaucerSwap"/>&nbsp;&nbsp;
  <img src="docs/img/logos/ethereum.svg" height="44" alt="Sepolia"/><br/>
  <sub>Built on Hedera, ENSv2, Circle USDC, Chainlink, SaucerSwap, x402 (Blocky402) and Sepolia</sub>
</p>

> **Testnet only.** Not insurance, not compliant, not production-ready. Pays cash in steps up to a cap. It does not sell tickets or hold seats.

## Contents

1. [Use case](#use-case)
2. [The idea](#the-idea)
3. [What you can lock](#what-you-can-lock)
4. [A lock, start to finish](#a-lock-start-to-finish)
5. [How the app works](#how-the-app-works)
6. [How to use it](#how-to-use-it)
7. [Where the agent earns, spends and decides](#where-the-agent-earns-spends-and-decides)
8. [How we use each resource (with code)](#how-we-use-each-resource)
9. [Proof it runs](#proof-it-runs)
10. [Qualification status](#qualification-status) · [Setup](#setup) · [Architecture](#architecture) · [Decision logic](#decision-logic) · [Economic model](#economic-model) · [Honest limits](#honest-limits)

## Use case

Latch protects people from a price moving against them before they pay. A traveller who has seen a ₹8,000 Delhi to Dubai fare but is not ready to book can pay about 3.4% to lock it for two weeks; if the fare rises, Latch pays the difference in cash. A worker sending $500 home to Nigeria can pay about 2.75% to guarantee the naira their family receives; if the rate drops, Latch covers the shortfall.

Nobody else offers these locks. Airlines hold fares for hours, Wise locks FX for at most 48 hours and does not quote volatile pairs, and no options market covers one route on one date. Latch's underwriter agent prices each lock, collateralises it on Hedera, settles it from Chainlink or from signed rate and fare evidence, and logs every decision on HCS. Other AI agents (travel or payments bots) find locks through ENS and buy them over x402, so they can protect their users' prices automatically.

| Who | What they get |
|---|---|
| **Travellers** | Lock a fare while they decide. If it rises, they are paid the difference. Latch pays cash; it does not hold the seat |
| **Families receiving money from abroad** | A guaranteed amount on payday, even if the currency drops |
| **AI agents** (a booking or remittance bot) | Buy a lock for their user without a human, paying over x402 |
| **The underwriter agent itself** | A self-funding business: earns premiums, pays for its own data and AI, hedges its risk |

> One line: *pay a small fee to lock today's flight fare or the amount your family receives. If the price moves against you, Latch's agent pays the difference.* The percentages above are examples of the fee at those sizes, not a promise; the app shows the exact fee before you buy.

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


## How we use each resource

Every snippet below is taken from this repository, not written for the README. The file is named above each one.

<table>
<tr>
<td align="center" width="140"><img src="docs/img/logos/hedera.svg" height="56" alt="Hedera"/><br/><b>Hedera</b><br/><sub>EVM, HTS, HCS, mirror node</sub></td>
<td align="center" width="140"><img src="docs/img/logos/ens.svg" height="56" alt="ENS"/><br/><b>ENSv2</b><br/><sub>names, records, roles</sub></td>
<td align="center" width="140"><img src="docs/img/logos/usdc.svg" height="56" alt="Circle USDC"/><br/><b>Circle USDC</b><br/><sub>the settlement money</sub></td>
<td align="center" width="140"><img src="docs/img/logos/chainlink.svg" height="56" alt="Chainlink"/><br/><b>Chainlink</b><br/><sub>HBAR/USD settlement</sub></td>
<td align="center" width="140"><img src="docs/img/logos/saucerswap.jpg" height="56" alt="SaucerSwap"/><br/><b>SaucerSwap</b><br/><sub>the delta hedge</sub></td>
<td align="center" width="140"><img src="docs/img/logos/ethereum.svg" height="56" alt="Sepolia"/><br/><b>Sepolia</b><br/><sub>where ENSv2 lives</sub></td>
</tr>
</table>

Also used: **x402** with the **Blocky402** facilitator (payments between agents), **Coinbase** public exchange rates (currency locks), and the **Hedera mirror node** (reads and confirmation).

### Hedera EVM: the vault that holds the rules

<img src="docs/img/logos/hedera.svg" height="28" alt="Hedera"/>

`LatchVault` is a Solidity contract on Hedera testnet (chain 296). It does four things and nothing else: it checks the agent's signed quote, reserves the worst case, settles, and pays.

**1. A quote is only valid if the agent signed it** (EIP-712). The buyer cannot change the price, and the agent cannot be forced to sell below its own quote. `contracts/src/LatchVault.sol`:

```solidity
function buyLock(
    bytes32 productId, uint256 notional, uint256 premium,
    uint256 validUntil, uint256 nonce, bytes calldata agentSig
) external notPaused returns (uint256 positionId) {
    Product storage p = _products[productId];
    if (!p.exists || p.status != OPEN || block.timestamp >= p.expiryTs) revert BadProduct();
    if (block.timestamp > validUntil || nonceUsed[nonce] || notional == 0) revert BadQuote();
    address signer = ECDSA.recover(quoteDigest(productId, notional, premium, validUntil, nonce), agentSig);
    if (signer != agent) revert BadQuote();
    nonceUsed[nonce] = true;

    usd.safeTransferFrom(msg.sender, address(this), premium);   // the fee comes in

    uint256 reserve = maxPayout(productId, notional);            // the worst case goes aside
    if (usd.balanceOf(address(this)) - reservedCollateral < reserve) revert Insolvent();
    reservedCollateral += reserve;
    ...
}
```

If the vault could not pay the worst case, the lock does not sell. That one `Insolvent` check is the whole solvency story, and a fuzz test in `contracts/test/LatchVault.t.sol` hammers it.

**2. Units.** Hedera's relay speaks 18-decimal HBAR while contracts see 8-decimal tinybars, so every conversion is in one tested file (`lib/units.ts`) and USDC is always 6 decimals.

**3. Reads and writes from the app** go through viem on the Hedera relay (`https://testnet.hashio.io/api`). The browser reaches it through our own `/api/rpc` proxy, which is allow-listed and retries, because the public relay drops requests under load.

### Hedera Token Service and Circle USDC: real money, not a mock

<img src="docs/img/logos/usdc.svg" height="28" alt="Circle USDC"/> <img src="docs/img/logos/hedera.svg" height="28" alt="Hedera"/>

Locks are bought and paid in **Circle's testnet USDC** (HTS token `0.0.429274`, EVM address `0x…068cDa`, 6 decimals). There is no stand-in token in anything that runs. Foundry tests use a mock only because they run on a local chain.

HTS tokens must be **associated** with an account before it can hold them (HIP-719). The vault does this for itself:

```solidity
/// @notice The vault must be associated with the HTS settlement token before it can hold it.
function associateUsd() external onlyAdmin {
    uint256 code = IHRC719(address(usd)).associate();
    if (code != 22 && code != 194) revert AssociationFailed(); // SUCCESS | already associated
}
```

A new browser wallet is a *hollow account* that Hedera creates when it first receives HBAR. The faucet route sends HBAR first, then USDC, and the app associates a connected wallet once (`lib/burner.ts`, `app/api/faucet/route.ts`). New buyers go from nothing to a confirmed lock in about 33 seconds.

### Hedera Consensus Service: the public decision log

<img src="docs/img/logos/hedera.svg" height="28" alt="Hedera"/>

Every quote, refusal, listing, hedge, settlement, payout, cost and fee is one message on HCS topic [`0.0.11742235`](https://hashscan.io/testnet/topic/0.0.11742235). Anyone can replay the agent's reasoning. `lib/hcs.ts`:

```ts
export async function logDecision(partial) {
  const d: Decision = { v: 1, ts: Math.floor(Date.now() / 1000), ...partial };
  const { TopicMessageSubmitTransaction } = await import("@hashgraph/sdk");
  const c = await hcsClient();
  const resp = await new TopicMessageSubmitTransaction()
    .setTopicId(CONFIG.hcsTopic).setMessage(fit(d)).execute(c);
  const rc = await resp.getReceipt(c);
  seq = Number(rc.topicSequenceNumber);   // the message number you can look up on HashScan
}
```

Logging never throws: a logging failure must not stop the agent from refusing a bad trade. A message such as `#51` in the README is the model's rejected proposal (a 7-day tenor we do not sell).

### Chainlink: settlement nobody can bend

<img src="docs/img/logos/chainlink.svg" height="28" alt="Chainlink"/>

HBAR locks settle from the **Chainlink HBAR/USD aggregator** on Hedera testnet (`0x59bC155EB6c6C415fE43255aF66EcF0523c92B4a`). Anyone can call the settle function, but the contract only accepts **the first round published at or after expiry**, so nobody can pick a favourable price from a later round:

```solidity
function settleChainlink(bytes32 productId, uint80 roundId) external {
    ...
    (, int256 answer,, uint256 updatedAt,) = feed.getRoundData(roundId);
    (,,, uint256 prevUpdatedAt,) = feed.getRoundData(roundId - 1);
    if (answer <= 0 || updatedAt < p.expiryTs || updatedAt - p.expiryTs > CHAINLINK_MAX_LAG) revert BadObservation();
    if (prevUpdatedAt == 0 || prevUpdatedAt >= p.expiryTs) revert BadObservation(); // previous round is BEFORE expiry
    ...
}
```

The agent finds that round off-chain (`lib/sources/chainlink.ts`) by walking back until the previous round is earlier than expiry. The feed updates only when the price moves, so settlement can arrive up to about an hour after expiry. That is why the 10-minute demo took 27 minutes, and we say so.

### Coinbase rates: currency locks, signed and archived

Currency locks have no on-chain feed on Hedera testnet, so they use Coinbase's public exchange rates. That makes these locks **trusted-operator** locks, which we label as such. The agent fetches the rate at expiry, signs the observation (EIP-712 over product, price, time and an evidence hash), archives the raw response, and logs its hash to HCS:

```ts
// lib/sources/attested.ts
if (a.source.kind === "attested" && a.source.adapter === "fx-coinbase") {
  const query = { provider: "coinbase", base: "USD", quote: a.quoteCcy! };
  ...                       // fetch, hash the raw response, archive it, sign, log to HCS
}
```

```solidity
// the vault verifies the agent's signature over the full observation
function settleAttested(bytes32 productId, uint256 price, uint256 publishTime,
                        bytes32 evidenceHash, bytes calldata agentSig) external { ... }
```

### SaucerSwap: the delta hedge

<img src="docs/img/logos/saucerswap.jpg" height="28" alt="SaucerSwap"/>

For HBAR locks the agent is short a price move, so it hedges by swapping on **SaucerSwap V1**. Slippage is capped at 1%, and an independent price bought over x402 can veto the trade. `agent/hedger.ts`:

```ts
const amounts = await hederaPublic.readContract({
  address: CONFIG.saucerRouter, abi: routerAbi, functionName: "getAmountsOut",
  args: [tinybars, [CONFIG.whbar, CONFIG.hedgeStable]],
});
const minOut = (quotedOut * BigInt(Math.round((1 - CONFIG.maxSlippage) * 10_000))) / 10_000n; // quote x (1 - 1% slippage)
tx = await w.writeContract({
  address: CONFIG.saucerRouter, abi: routerAbi, functionName: "swapExactETHForTokens",
  args: [minOut, [CONFIG.whbar, CONFIG.hedgeStable], me, deadline],
  value: tinybarToWeibar(tinybars), gas: 1_500_000n,
});
```

The testnet pool price does not track the market, so hedge results here are illustrative. We say so under Honest limits.

### x402 and Blocky402: how the agent earns and spends

x402 is an HTTP payment standard: a server answers `402 Payment Required`, the client pays and retries. The Blocky402 facilitator verifies and settles the payment on Hedera. We use the official `@x402/core`, `@x402/fetch` and `@x402/hedera` packages.

**Earning.** `/api/x402/quote` sells a signed quote for 0.01 USDC or 0.05 HBAR (`lib/x402.ts`):

```ts
const s = new x402ResourceServer(new HTTPFacilitatorClient({ url: CONFIG.x402Facilitator }));
s.register("hedera:testnet", new ExactHederaScheme({}));

// unpaid request -> 402 with the price list, paid request -> verify, serve, settle
if (!sig) {
  const pr = await s.createPaymentRequiredResponse(accepts, resource);
  return Response.json(pr, { status: 402, headers: { "PAYMENT-REQUIRED": encodePaymentRequiredHeader(pr) } });
}
```

**Spending.** The agent pays other teams for market data and inference, with hard limits that no model can change. `lib/x402-pay.ts`:

```ts
export const MAX_PER_CALL = BigInt(process.env.X402_MAX_PER_CALL_ATOMIC ?? "20000"); // 0.02 USDC
export const DAILY_BUDGET_USD = Number(process.env.X402_DAILY_BUDGET_USD ?? "0.25");
export const ALLOWED_HOSTS = ["api.rhizo.reza.dev", "usevouch.fly.dev"];

// only testnet, only Circle USDC, only under the per-call cap
export function allowed(o) {
  return o.network === "hedera:testnet" && o.asset === USDC_ID && BigInt(o.amount) <= MAX_PER_CALL;
}
```

Those services also advertise mainnet. It is never selectable. The agent's second opinion on a price can **veto its own hedge**, which is how paid data changes a decision.

### ENSv2 on Sepolia: the agent is found by name

<img src="docs/img/logos/ens.svg" height="28" alt="ENS"/> <img src="docs/img/logos/ethereum.svg" height="28" alt="Sepolia"/>

[`latch.eth`](https://sepolia.app.ens.domains/latch.eth) is the project root. Under it, `underwriter.latch.eth` is the agent and `locks.latch.eth` is the catalogue. **Each live lock is its own subname that expires when the lock does**, using ENSv2 expiring subnames and Enhanced Access Control. `lib/ens.ts`:

```ts
// the agent publishes a lock: a subname that expires with the lock, then its records
const h1 = await createSubname(wallet, {
  registryAddress: registry, label: slug, owner: wallet.account.address,
  subregistryAddress: zeroAddress, resolverAddress: resolver, roleBitmap: 0n, expires: BigInt(expiryTs),
});
const h2 = await setRecords(wallet, { name, resolverAddress: resolver,
  texts: Object.entries(records).map(([key, value]) => ({ key, value })) });
```

**The app has no product list.** It resolves the catalogue from ENS every time:

```ts
export async function readCatalogue() {
  const live = (await text(LOCKS(), "latch.live")).split(",");          // CSV of live slugs
  return Promise.all(live.map(async (slug) => {
    const name = `${slug}.${LOCKS()}`;                                  // e.g. usdinr-30d-20270104.locks.latch.eth
    const vals = await Promise.all(PRODUCT_KEYS.map((k) => text(name, k)));
    return { name, slug, records: Object.fromEntries(PRODUCT_KEYS.map((k, i) => [k, vals[i]])) };
  }));
}
```

**What a buyer agent reads from `underwriter.latch.eth`:**

| Record | Meaning |
|---|---|
| `agent-context` | What the agent does, in one paragraph (ENSIP-26) |
| `agent-endpoint[x402]` | The URL that answers 402 and sells quotes (ENSIP-26) |
| `accounts[296]`, `accounts[11155111]` | Accounts it operates, each with an EIP-712 consent proof (ENSIP-28) |
| payment preference | USDC first, then HBAR, ERC-7930 encoded (ENSIP-31) |
| `hedera.account`, `hedera.vault`, `hedera.hcsTopic` | Where to pay, where to buy, where to audit |

The ENSIP-28 proof says "the name's owner agrees this account is ours". `lib/ensip-records.ts` builds it:

```ts
export function consent(name: string, accountChainId: number, account: Address, expiresAt: bigint) {
  return {
    domain: { name: "ENS Name Owned Accounts", version: "1", chainId: SEPOLIA_CHAIN },
    types: { Consent: [{ name: "node", type: "bytes32" }, { name: "accountChainId", type: "uint256" },
                       { name: "account", type: "address" }, { name: "expiresAt", type: "uint256" }] },
    primaryType: "Consent" as const,
    message: { node: namehash(name), accountChainId: BigInt(accountChainId), account, expiresAt },
  };
}
```

Access is least-privilege: the agent key holds only registrar rights on `locks.latch.eth` and text rights on its resolver. The owner key stays off the server.

### Deterministic pricing: where the numbers come from

The price of a lock is a ladder of digital options with strikes at the midpoint of each step. This is plain TypeScript with test vectors, not a model. `lib/pricing.ts`:

```ts
export function strikes(direction: Direction, S: number, cap: number, n: number): number[] {
  const step = cap / n;
  return Array.from({ length: n }, (_, i) =>
    direction === "up" ? S * (1 + step * (i + 0.5)) : S * (1 - step * (i + 0.5)));
}
```

```
fair value  = sum over rungs of  rungNotional x digital(S, K, sigma, T)
load (bps)  = 2500 + 5000 x utilisation^2        (clamped to 2500..7500)
premium     = fair x (1 + load) x 1.02            (2% protocol fee)
list it only if premium is 0.5% to 4% of the notional
```

### The Hedera mirror node: reads and proof of confirmation

A buyer who has paid must never be told the lock failed because a poll timed out. After sending, the app asks both the relay and the mirror node (`lib/burner.ts`):

```ts
const viaMirror = await fetch(`${MIRROR}/api/v1/contracts/results/${hash}`)
  .then((r) => r.ok ? r.json() : null)
  .then((j) => j?.result ? j.result === "SUCCESS" : null);
```

The ledger and `/stats` read the same mirror node, so every number can be checked on HashScan.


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
| ERC-8004 identity | Done: agent **#525** in the ERC-8004 Identity Registry on Hedera testnet, registration file served at `/.well-known/agent-registration.json` | [`lib/erc8004.ts`](lib/erc8004.ts), `scripts/erc8004-register.ts`, [register tx](https://hashscan.io/testnet/transaction/0xc5701eacaa494b8cc80ad79945d5399a782c8f98ffd23ba482614ec4287b28d4) |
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
| ENSIP-25 agent registry link | Done: `underwriter.latch.eth` carries `agent-registration[<registry>][525]`, and the registry entry names the ENS name (both directions) | [set tx](https://sepolia.etherscan.io/tx/0xbdd1b77ac9353ba9f131df79a8c0b2da99f83c3133d09cafa0a0a9f63c285e9b), `lib/erc8004.ts` |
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
npm run erc8004                 # ERC-8004 identity on Hedera + ENSIP-25 record (needs the deployed URL)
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
- **Fare locks need a person.** There is no automatic fare feed (no SerpApi key). The two flight locks on sale (Chennai to Dubai, Chennai to New York) were listed from fares the operator read on Google Flights on 2026-12-06 (evidence files in `data/evidence/`); a fare must be entered again at expiry to settle. Only those two routes exist, and the observed price is a round trip.
- **Payouts are partial.** Steps, capped (25% of the amount for fares), so a large jump is not fully covered.
- **Buyers so far are the team.** Any outside buyers are friends using the built-in browser wallet; their test funds come from our faucet.
- **Built-in wallet.** Every browser gets its own testnet wallet, so buying needs no wallet install. Connecting MetaMask works for some setups but can fail with a "not authorized" error; the built-in wallet is the supported path.
- **The agent loop runs on one machine** (`npm run agent`), not on Vercel. If it is off, nothing is listed or settled.
- **HCS-14 identity is not done**; ERC-8004 (agent #525) and ENSIP-25 are.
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
