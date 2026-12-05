import type { P } from "../useProducts";

export type DistrictId = "airport" | "money" | "demo";
export const DISTRICTS: Record<DistrictId, { label: string; title: string; blurb: string; pos: [number, number]; has: (assetId: string) => boolean; empty: string }> = {
  airport: { label: "Flight fare: Delhi → Dubai", title: "Flight fare", blurb: "Pays you if the fare rises before you book. Chennai → Dubai too.", pos: [-6.2, 1.6], has: (id) => id.startsWith("fare-"), empty: "No flight lock on sale yet. One is listed once a real fare has been observed." },
  money: { label: "Money home: ₦ / ₹", title: "Money home", blurb: "Guarantee what your family receives.", pos: [6, 0.8], has: (id) => id === "usdngn" || id === "usdinr", empty: "No money lock on sale right now." },
  demo: { label: "Live demo: HBAR, 10 min", title: "Live demo", blurb: "A short HBAR lock that settles from Chainlink. Settlement can take up to an hour.", pos: [0.4, -6.4], has: (id) => id === "hbar", empty: "No demo lock is open right now. The operator starts one for live runs." },
};
export const IDS = Object.keys(DISTRICTS) as DistrictId[];
export const districtOf = (assetId: string) => IDS.find((d) => DISTRICTS[d].has(assetId));
export const productsIn = (d: DistrictId, products: P[]) => products.filter((p) => DISTRICTS[d].has(p.assetId));
export type Marks = Partial<Record<DistrictId, { open: number; paid: boolean }>>;
