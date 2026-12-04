import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: ["@hashgraph/sdk", "@hiero-ledger/sdk", "@x402/hedera"],
  outputFileTracingIncludes: { "/api/**": ["./data/**"] },
};
export default config;
