import { Vignette } from "@/components/island/StaticIsland";
export default function How() {
  return (
    <article className="page space-y-4">
      <Vignette show={["airport","demo","agent","money"]} />
      <h1 className="text-2xl font-bold">How Latch works</h1>

      <section className="card space-y-2">
        <h2 className="font-semibold">An underwriter agent, not a market</h2>
        <p>No options market will ever cover one person&apos;s Delhi→Dubai economy fare on 14 January, or the lira a family in Istanbul receives next payday. Latch&apos;s agent quotes them in a second. It sells the lock, holds the full collateral in a vault on Hedera, publishes its catalogue in ENS and every decision on Hedera Consensus Service, and sells to humans and to other agents (over x402).</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">The ladder (midpoint rule)</h2>
        <p>A lock is a ladder of n digital options. With cap c and step = c/n, rung i has strike S·(1 ± step·(i + ½)). Each rung pays notional·step if the price ends beyond it. The +½ (midpoint) makes the ladder an unbiased replication of the loss up to the cap. Edge rungs would overpay by half a step.</p>
        <p className="mono text-xs">d2 = (ln(S/K) − ½σ²T)/(σ√T) · up: Φ(d2) · down: Φ(−d2) · premium = Σ rung·digital × (1 + load) × 1.02</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Both directions</h2>
        <p><b>Fares go up</b>: you&apos;re hurt when the price rises, so rungs sit above today&apos;s fare and pay when the fare ends <i>above</i> them. <b>Remittances go down</b>: you send fixed dollars and are hurt when fewer lira or rupees arrive, so rungs sit below today&apos;s rate and pay when the rate ends <i>below</i> them. One comparison decides every payout (<span className="mono">up ? S_T &gt; K : S_T &lt; K</span>), and it&apos;s unit-tested in TypeScript and Solidity, row by row.</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">LLM proposes, math disposes</h2>
        <p>The concierge (an LLM) turns &ldquo;flying Delhi to Dubai on 14 Jan&rdquo; into a product, an amount and a window. It cannot set volatility, load, strikes, premium, payout or settlement side: its output is schema-checked, and any proposal carrying a price field is rejected and logged. Deterministic rules decide everything else:</p>
        <ul className="list-disc pl-5">
          <li>List only if 0.5% ≤ premium ≤ 4% (Rule 1). Demo products are flagged and exempt.</li>
          <li>Load = 2500 + 5000·utilisation² bps, from 25% up to 75%. It never goes lower.</li>
          <li>Locks above 1,000 USDC wait for a human operator.</li>
          <li>HBAR locks are delta-hedged on SaucerSwap when |Δ| &gt; 25 USD, with 1% max slippage.</li>
          <li>The agent refuses to settle on a print with confidence &gt; 0.5% or more than 120 s from expiry.</li>
        </ul>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Where prices come from</h2>
        <p><b>HBAR locks settle from the Chainlink HBAR/USD feed, on-chain.</b> Anyone can call <span className="mono">settleChainlink</span>, and only one round qualifies: the first update after expiry. Chainlink updates on price movement, so this can take up to about an hour.</p>
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900"><b>Remittance and fare locks settle from our agent&apos;s signed observations</b> (Coinbase public rates; a pinned fare query). The raw evidence is archived and its hash is on Hedera Consensus Service. That is a trusted operator, not a trustless oracle. Productionising it needs a multi-source median and a dispute window.</p>
        <p>The rupee is a managed float: a two-week lock costs about 0.48%, below our 0.5% floor, so the agent refuses that tenor and offers 30 and 90 days instead.</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Fully collateralised</h2>
        <p>Every lock reserves its maximum payout (notional × cap) when it&apos;s bought. The vault can never owe more than it holds: this is a contract invariant, fuzz-tested. The agent can only withdraw the unreserved balance. FX has no hedge venue on Hedera testnet, so that risk is carried unhedged, inside the exposure cap.</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Found through ENS</h2>
        <p>A buyer agent knows one name, <span className="mono">underwriter.latch.eth</span>. From it, the agent finds the vault, the audit log, the payment endpoint and every live lock. Each lock&apos;s name (<span className="mono">&lt;slug&gt;.locks.latch.eth</span>) expires the moment the lock does, so stale products disappear by construction. This app reads its catalogue from ENS too.</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Honest limits & credit</h2>
        <p>Testnet play money. Not insurance, not compliant, not production-ready. We pay cash in steps up to a cap, and the gap between the step and your true loss is shown before you buy. A fare lock does not hold a seat. Credit: Hopper (Price Freeze), jenzylove/freeze (BTC/ETH locks via Hegic, on Arbitrum), Roster Finance (capped-loss options).</p>
      </section>
    </article>
  );
}
