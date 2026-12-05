// Latch City: island layout and walking routes.
export type V = [number, number]; // x, z
export type PlaceId = "plaza" | "air" | "post" | "clock";

export const ISLANDS: Record<PlaceId, { c: V; size: V; ground: string }> = {
  plaza: { c: [0, 0], size: [20, 18], ground: "#b9b4aa" }, // Manhattan
  air: { c: [-27, 1], size: [18, 16], ground: "#e8cf9d" }, // Dubai
  post: { c: [27, 1], size: [18, 16], ground: "#cfc3ad" }, // China quarter
  clock: { c: [0, -27], size: [18, 14], ground: "#c3a58c" }, // Brooklyn
};
// bridge end points: [on the plaza, on the far island]
export const BRIDGES: Record<Exclude<PlaceId, "plaza">, [V, V]> = {
  air: [[-9.6, 3.5], [-18.4, 3.5]],
  post: [[9.6, 3.5], [18.4, 3.5]],
  clock: [[0, -8.6], [0, -20.4]],
};

export const PLACES = {
  air: { name: "Dubai", title: "Flight fares", text: "Delhi to Dubai gets pricier before you book? Latch pays the difference.", cta: "See flight locks", href: "/market", spot: [-24, 5] as V, pin: [-23, 5, 3] as [number, number, number] },
  post: { name: "Money Quarter", title: "Money home", text: "Guarantee what your family receives next payday.", cta: "See money locks", href: "/market", spot: [24, 5] as V, pin: [24, 5, 3] as [number, number, number] },
  clock: { name: "Brooklyn Clock", title: "10-minute demo", text: "An HBAR lock that settles from the Chainlink feed.", cta: "Open market", href: "/market", spot: [2, -24] as V, pin: [3.5, 5, -24] as [number, number, number] },
  plaza: { name: "Agent Tower", title: "The agent", text: "It prices, sells, hedges and pays. Every decision is public.", cta: "Watch the agent", href: "/agent", spot: [-2, 1.5] as V, pin: [-3, 7, 0] as [number, number, number] },
} as const;

export function islandAt([x, z]: V): PlaceId | null {
  for (const [id, { c, size }] of Object.entries(ISLANDS)) if (Math.abs(x - c[0]) <= size[0] / 2 && Math.abs(z - c[1]) <= size[1] / 2) return id as PlaceId;
  return null;
}

export function route(from: V, to: V): V[] {
  const a = islandAt(from) ?? nearest(from), b = islandAt(to);
  if (!b) return [];
  if (a === b) return [to];
  const path: V[] = [];
  if (a !== "plaza") path.push(BRIDGES[a][1], BRIDGES[a][0]);
  if (b !== "plaza") path.push(BRIDGES[b][0], BRIDGES[b][1]);
  path.push(to);
  return path;
}
function nearest([x, z]: V): PlaceId {
  return (Object.keys(ISLANDS) as PlaceId[]).sort((p, q) => Math.hypot(x - ISLANDS[p].c[0], z - ISLANDS[p].c[1]) - Math.hypot(x - ISLANDS[q].c[0], z - ISLANDS[q].c[1]))[0];
}
