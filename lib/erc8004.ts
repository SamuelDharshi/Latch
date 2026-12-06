// ERC-8004 (Trustless Agents) identity on Hedera testnet, and the ENSIP-25 record that links it to our ENS name.
// Registry: the canonical ERC-8004 testnet IdentityRegistry, deployed at the same address on every testnet.
// Verified: bytecode present on Hedera testnet (296) and Sepolia (docs/VERIFIED.md §10).
import { parseAbi, type Address, type Hex } from "viem";
import { erc7930, HEDERA_CHAIN } from "@/lib/ensip-records";

export const IDENTITY_REGISTRY: Address = "0x8004A818BFB912233c491871b3d84c89A494BD9e";

export const identityAbi = parseAbi([
  "function register(string agentURI) returns (uint256 agentId)",
  "function setAgentURI(uint256 agentId, string newURI)",
  "function tokenURI(uint256 agentId) view returns (string)",
  "function ownerOf(uint256 agentId) view returns (address)",
  "event Registered(uint256 indexed agentId, string agentURI, address indexed owner)",
]);

/** ENSIP-25: agent-registration[<ERC-7930 registry>][<agentId>]; any non-empty value means "verified". */
export const ensip25Key = (agentId: bigint | number | string, registry: Address = IDENTITY_REGISTRY, chainId = HEDERA_CHAIN) =>
  `agent-registration[${erc7930(chainId, registry)}][${agentId}]`;

export type RegistrationInput = { agentId: string | number; appUrl: string; ensName: string; hederaAccount: string; vault: Hex; topic: string; account: Address };

/** The registration file the agentURI points to (ERC-8004 registration-v1). */
export function registrationFile(i: RegistrationInput) {
  return {
    type: "https://eips.ethereum.org/EIPS/eip-8004#registration-v1",
    name: "Latch underwriter",
    description: "Autonomous price-lock underwriter. Sells fare and currency locks for a small fee and pays the difference if the price moves against the buyer. Prices are deterministic code; every decision is logged to Hedera Consensus Service. Hedera and Sepolia testnet only.",
    image: `${i.appUrl}/logo.svg`,
    services: [
      { name: "web", endpoint: i.appUrl },
      { name: "ENS", endpoint: i.ensName, version: "v1" },
      { name: "x402", endpoint: `${i.appUrl}/api/x402/quote` },
      { name: "HCS", endpoint: `hedera:testnet:topic:${i.topic}` },
    ],
    x402Support: true,
    active: true,
    registrations: [{ agentId: Number(i.agentId), agentRegistry: `eip155:${HEDERA_CHAIN}:${IDENTITY_REGISTRY}` }],
    supportedTrust: ["reputation"],
    agentWallet: `eip155:${HEDERA_CHAIN}:${i.account}`,
    hederaAccount: i.hederaAccount,
    vault: i.vault,
  };
}
