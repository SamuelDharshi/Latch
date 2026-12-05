// Latch Harbour: island layout and walking routes.
export type V = [number, number]; // x, z
export type PlaceId = "plaza" | "air" | "post" | "clock";

export const ISLANDS: Record<PlaceId, { c: V; size: V }> = {
  plaza: { c: [0, 0], size: [12, 12] },
  air: { c: [-18, 0], size: [13, 11] },
  post: { c: [18, 0], size: [12, 11] },
  clock: { c: [0, -18], size: [11, 11] },
};
// bridge end points: [on the plaza, on the far island]
export const BRIDGES: Record<Exclude<PlaceId, "plaza">, [V, V]> = {
  air: [[-5.4, 1.5], [-12, 1.5]],
  post: [[5.4, 1.5], [12.4, 1.5]],
  clock: [[0, -5.4], [0, -13]],
};

export const PLACES = {
  air: { name: "Airfield", title: "Flight fares", text: "Fare goes up before you book? Latch pays the difference.", cta: "See flight locks", href: "/market", spot: [-17, 2.6] as V, pin: [-19, 6.2, -2] as [number, number, number] },
  post: { name: "Post house", title: "Money home", text: "Guarantee what your family receives next payday.", cta: "See money locks", href: "/market", spot: [17, 2.8] as V, pin: [18.5, 5.6, -1.5] as [number, number, number] },
  clock: { name: "Clock tower", title: "10-minute demo", text: "An HBAR lock that settles while you watch.", cta: "Open market", href: "/market", spot: [1.6, -15.4] as V, pin: [0, 9.4, -19] as [number, number, number] },
  plaza: { name: "Lighthouse", title: "The agent", text: "It prices, sells, hedges and pays. Every decision is public.", cta: "Watch the agent", href: "/agent", spot: [-1.2, 0.6] as V, pin: [-3, 9.6, -3] as [number, number, number] },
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
