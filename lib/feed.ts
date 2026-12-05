export type FeedRow = {
  id: string; label: string; kind: string; ccy?: string; tenorDays: number;
  price: number | null; feePct: number | null;
  status: "on-sale" | "listable" | "refused" | "waiting" | "unavailable";
  note: string; productId?: string;
};
