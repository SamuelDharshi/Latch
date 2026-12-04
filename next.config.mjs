/** @type {import('next').NextConfig} */
const config = {
  serverExternalPackages: ["@hashgraph/sdk", "@hiero-ledger/sdk", "@x402/hedera"],
  outputFileTracingIncludes: { "/api/**": ["./data/**"] },
};
export default config;
