// Every unit conversion in the repo goes through here (PRD §7.3).
// USDC = 6 dp. Prices = 1e8 fixed point. HBAR: tinybar 8 dp (in-contract), weibar 18 dp (JSON-RPC relay).

export const USD_DECIMALS = 6;
export const PRICE_DECIMALS = 8;

function toFixed(x: number, dp: number): bigint {
  if (!Number.isFinite(x)) throw new Error(`non-finite amount: ${x}`);
  if (x < 0) throw new Error(`negative amount: ${x}`);
  // round half up at dp, via string to avoid float drift on large values
  const s = x.toFixed(dp);
  const [i, f = ""] = s.split(".");
  return BigInt(i + f.padEnd(dp, "0"));
}

function fromFixed(v: bigint, dp: number): number {
  const neg = v < 0n;
  const a = neg ? -v : v;
  const s = a.toString().padStart(dp + 1, "0");
  const n = Number(`${s.slice(0, -dp)}.${s.slice(-dp)}`);
  return neg ? -n : n;
}

/** USDC human → 6dp units */
export const toUnits = (usd: number): bigint => toFixed(usd, USD_DECIMALS);
/** 6dp units → USDC human */
export const fromUnits = (u: bigint): number => fromFixed(u, USD_DECIMALS);

/** price → 1e8 */
export const toPrice8 = (p: number): bigint => toFixed(p, PRICE_DECIMALS);
export const fromPrice8 = (p: bigint): number => fromFixed(p, PRICE_DECIMALS);

/** Pyth (price, expo) → 1e8 */
export function pythTo8(price: bigint, expo: number): bigint {
  const shift = expo + PRICE_DECIMALS;
  return shift >= 0 ? price * 10n ** BigInt(shift) : price / 10n ** BigInt(-shift);
}

export const TINYBAR_PER_HBAR = 100_000_000n;
/** in-contract tinybars → relay `value` weibars */
export const tinybarToWeibar = (t: bigint): bigint => t * 10_000_000_000n;
export const hbarToWeibar = (h: number): bigint => tinybarToWeibar(toFixed(h, 8));

export const bpsOf = (frac: number): number => Math.round(frac * 10_000);
