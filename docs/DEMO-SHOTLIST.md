# Demo video shot list (target 3:30, hard cap 5:00). PRD §12

Before recording, start these in separate terminals: `npm run agent`. Then, 12 minutes before the "live payout" shot, run `npm run demo`, so the 10-minute HBAR product settles on camera. Use a phone viewport (Chrome DevTools, iPhone 14) on the **deployed URL**.

| # | Time | Screen | Action | Say (roughly) |
|---|---|---|---|---|
| 1 | 0:00–0:20 | Title card, then `/` on phone | Show the hero | "Two prices people can't lock. A fare that jumps 20% while you decide. And the lira or rupees your family receives, which nobody will lock for more than 48 hours." |
| 2 | 0:20–0:45 | sepolia.app.ens.domains/underwriter.latch.eth | Show the text records: hedera.account, vault, HCS topic, x402 endpoint. Click through to locks.latch.eth and a product subname, showing its expiry | "This is the agent. It's an underwriter: it sells price locks and runs its own books. Every live lock is an ENS name that expires with the lock." |
| 3 | 0:45–1:20 | `/` (phone) | Type "flying Delhi to Dubai on 14 Jan" → Go → lock page. Point at 3.4% for two weeks and the payout table. Tap **Lock for $…**. The burner funds itself → 🔒 Locked | "The concierge picks the product. The math prices it. No wallet install, no trading screen." |
| 4 | 1:20–1:50 | `/` | "sending $500 to Istanbul" → lira lock: "₺… arrives, guaranteed". Lock | "Same mechanic, opposite direction: it pays when fewer lira arrive." |
| 5 | 1:50–2:35 | `/agent` | Scroll the HCS feed: a **quote** with its *why*, a **refuse** (USD/INR 14d below the 0.5% band, or "LLM proposal rejected by schema"), a **hedge** with its HashScan link (the SaucerSwap swap). Show the exposure gauge and load bps | "It refuses things. Here it rejected a product outside the premium band. Here it hedged its HBAR delta on SaucerSwap. Every decision is on Hedera Consensus Service." |
| 6 | 2:35–3:00 | Terminal | `npm run buyer -- <slug> 100`: ENS resolve → 402 → paid → buyLock tx → refresh `/stats`, which shows the outside wallet | "Another agent finds us through ENS, pays for a quote over x402, and buys a lock." |
| 7 | 3:00–3:25 | Terminal running `npm run demo` + `/positions` | The 10-minute HBAR lock settles from Pyth on-chain → Claim → amount arrives (show the HashScan claim tx) | "Settled from a public oracle, paid out on-chain." |
| 8 | 3:25–3:45 | `/stats` | Revenue vs costs (LLM inference, fare data paid from the treasury), outside vs team wallets | "It pays for its own inference and data. Pays in steps, capped. And fares settle from a trusted operator with evidence on HCS: we say that out loud." |
| 9 | 3:45–3:50 | Close card | | "Hopper built a 100-million-user business on this mechanic, for flights alone, off-chain. This one is an agent, on-chain, and sells to other agents too." |

**Must be visible somewhere:** the HashScan agent account, vault contract, HCS topic, one SaucerSwap hedge tx, one settlement, one claim. Keep the testnet banner on screen.
