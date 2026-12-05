# Demo video shot list (target 4:00, hard cap 5:00)

Before recording: deploy the app, run `npm run ens:agent` with the live URL, run `npm run agent`, and start `npm run demo` **about an hour before** the payout shot (Chainlink timing varies).

| # | Time | Screen | Do | Say |
|---|---|---|---|---|
| 1 | 0:00–0:20 | Home (Chennai) | Show the world and places list | "Two prices people can't lock: a fare that jumps while you decide, and the money your family receives next payday." |
| 2 | 0:20–0:55 | sepolia.app.ens.domains/underwriter.latch.eth | Show text records, payment preference, accounts; open one subname of locks.latch.eth | "One name tells another agent where we are, how to pay us and every lock on sale. Each lock's name expires with it." |
| 3 | 0:55–1:40 | App | Click Chennai, See live locks, Lock it, Lock for $…; plane flies; "what happened" card; open HashScan | "A small fee. The maximum payout is set aside on-chain immediately." |
| 4 | 1:40–2:15 | Terminal | `npm run x402-selftest`: ENS → 402 → pay → buy | "Another agent finds us by name, pays for a quote over x402, and buys." (Say: this buyer is ours.) |
| 5 | 2:15–2:50 | Terminal | `npm run buy-inputs`; open both HashScan payments | "Our agent pays other teams for market data and inference." |
| 6 | 2:50–3:30 | /agent | A quote, a refusal (dirham below the rule), the rejected model proposal, the hedge and its HashScan link | "It refuses things. The model proposes; the math decides. A paid price can veto a trade." |
| 7 | 3:30–3:50 | /positions | Claim the settled HBAR demo | "Settled from Chainlink, paid out on-chain." |
| 8 | 3:50–4:10 | /stats | Revenue, costs, outside vs team | "Currency and fare locks settle from our signed observations, and we say so." |

Must be visible: agent account, vault, HCS topic, one x402 payment in, one x402 payment out, the SaucerSwap swap, a settlement and a claim.
