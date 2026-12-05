export type Observation = {
  price: number;
  conf: number; // confidence half-width, same units
  publishTime: number; // unix seconds
  sourceKind: "pyth" | "attested" | "chainlink";
  query?: Record<string, string | number>;
  evidence?: string; // sha256:<hex> of raw payload
  signature?: string;
  cost?: { amount: number; currency: string; tx?: string };
  updateData?: `0x${string}`[]; // pyth: binary update for on-chain settlement
};

export interface PriceSource {
  readonly kind: "pyth" | "attested";
  getSpot(assetId: string): Promise<Observation>;
  getSettlement(assetId: string, atTs: number): Promise<Observation>;
}
