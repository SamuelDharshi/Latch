// Latch City: twelve places on a 4 × 3 grid of islands, joined by bridges.
export type V = [number, number]; // x, z
export type PlaceId = "newyork" | "dubai" | "chennai" | "singapore" | "malaysia" | "tokyo" | "china" | "cannes" | "portugal" | "taiwan" | "vietnam" | "australia";

export const SIZE: V = [18, 16];
const SPOT: V = [0, 4.5];

type Place = { c: V; ground: string; name: string; title: string; text: string; cta: string; href: string };
const rate = (city: string, money: string) => ({ title: city, text: `Live ${money} rate, and a lock when the rule allows it.`, cta: "See live locks", href: "/market" });

export const PLACES: Record<PlaceId, Place> = {
  portugal: { c: [-42, -26], ground: "#d8c3a0", name: "Lisbon", title: "Portugal", text: "The story of Latch, rung by rung.", cta: "About", href: "/about" },
  cannes: { c: [-14, -26], ground: "#ead9b4", name: "Cannes", title: "How it works", text: "The ladder, both directions, and where prices come from.", cta: "Read the docs", href: "/how-it-works" },
  dubai: { c: [14, -26], ground: "#e8cf9d", name: "Dubai", title: "Flight fares", text: "Chennai or Delhi to Dubai gets pricier before you book? Latch pays the difference.", cta: "See flight locks", href: "/market" },
  chennai: { c: [42, -26], ground: "#d9b98c", name: "Chennai", title: "Chennai", text: "Lock the Chennai to Dubai fare, or the rupees your family receives.", cta: "See locks", href: "/market" },
  australia: { c: [-42, 0], ground: "#cdbb95", name: "Sydney", ...rate("Australia", "Australian dollar") },
  newyork: { c: [-14, 0], ground: "#b9b4aa", name: "New York", title: "The agent", text: "It prices, sells, hedges and pays. Every decision is public.", cta: "Watch the agent", href: "/agent" },
  singapore: { c: [14, 0], ground: "#c8c4b0", name: "Singapore", title: "The market", text: "Every lock the agent is selling now.", cta: "Open market", href: "/market" },
  malaysia: { c: [42, 0], ground: "#bcc4a4", name: "Kuala Lumpur", title: "Your locks", text: "Countdowns, payouts and claims.", cta: "My locks", href: "/positions" },
  vietnam: { c: [-42, 26], ground: "#a9bd8c", name: "Vietnam", ...rate("Vietnam", "dong") },
  taiwan: { c: [-14, 26], ground: "#bfc3b4", name: "Taipei", ...rate("Taiwan", "Taiwan dollar") },
  china: { c: [14, 26], ground: "#cfc3ad", name: "Shanghai", title: "The books", text: "Premiums in, costs and payouts out, each with a transaction.", cta: "Open books", href: "/stats" },
  tokyo: { c: [42, 26], ground: "#c9c2c0", name: "Tokyo", title: "10-minute demo", text: "An HBAR lock that settles from the Chainlink feed.", cta: "Open market", href: "/market" },
};

const CODES: Record<PlaceId, string> = { newyork: "us", dubai: "ae", chennai: "in", singapore: "sg", malaysia: "my", tokyo: "jp", china: "cn", cannes: "fr", portugal: "pt", taiwan: "tw", vietnam: "vn", australia: "au" };
export const flagOf = (id: PlaceId) => `/flags/${CODES[id]}.svg`;

export const MARKETS: Record<PlaceId, string[]> = {
  newyork: ["hbar", "usdngn"], dubai: ["fare-maa-dxb-eco", "fare-del-dxb-eco", "usdaed"], chennai: ["usdinr", "fare-maa-dxb-eco"], singapore: ["usdsgd"], malaysia: ["usdmyr"], tokyo: ["usdjpy", "hbar"],
  china: ["usdcny"], cannes: ["usdeur"], portugal: ["usdeur"], taiwan: ["usdtwd"], vietnam: ["usdvnd"], australia: ["usdaud"],
};

export const IDS = Object.keys(PLACES) as PlaceId[];
export const spotOf = (id: PlaceId): V => [PLACES[id].c[0] + SPOT[0], PLACES[id].c[1] + SPOT[1]];

type Edge = [PlaceId, PlaceId];
export const EDGES: Edge[] = [
  ["portugal", "cannes"], ["cannes", "dubai"], ["dubai", "chennai"],
  ["australia", "newyork"], ["newyork", "singapore"], ["singapore", "malaysia"],
  ["vietnam", "taiwan"], ["taiwan", "china"], ["china", "tokyo"],
  ["cannes", "newyork"], ["newyork", "taiwan"], ["dubai", "singapore"], ["singapore", "china"],
];

/** Bridge end points, [on a, on b]. */
export function ends([a, b]: Edge): [V, V] {
  const p = PLACES[a].c, q = PLACES[b].c;
  if (p[1] === q[1]) return [[p[0] + SIZE[0] / 2 - 0.5, p[1] + 4.5], [q[0] - SIZE[0] / 2 + 0.5, q[1] + 4.5]];
  return [[p[0] + 4.5, p[1] + SIZE[1] / 2 - 0.5], [q[0] + 4.5, q[1] - SIZE[1] / 2 + 0.5]];
}

export function islandAt([x, z]: V): PlaceId | null {
  return IDS.find((id) => Math.abs(x - PLACES[id].c[0]) <= SIZE[0] / 2 && Math.abs(z - PLACES[id].c[1]) <= SIZE[1] / 2) ?? null;
}
const nearest = ([x, z]: V) => [...IDS].sort((a, b) => Math.hypot(x - PLACES[a].c[0], z - PLACES[a].c[1]) - Math.hypot(x - PLACES[b].c[0], z - PLACES[b].c[1]))[0];

/** Walk across as few bridges as possible. */
export function route(from: V, to: V): V[] {
  const a = islandAt(from) ?? nearest(from), b = islandAt(to);
  if (!b) return [];
  const prev = new Map<PlaceId, { id: PlaceId; hop: [V, V] } | null>([[a, null]]);
  const queue: PlaceId[] = [a];
  while (queue.length) {
    const cur = queue.shift()!;
    for (const e of EDGES) {
      const i = e.indexOf(cur);
      if (i < 0) continue;
      const next = e[1 - i];
      if (prev.has(next)) continue;
      const [p, q] = ends(e);
      prev.set(next, { id: cur, hop: i === 0 ? [p, q] : [q, p] });
      queue.push(next);
    }
  }
  const path: V[] = [to];
  for (let s = prev.get(b); s; s = prev.get(s.id)) path.unshift(...s.hop);
  return path;
}
