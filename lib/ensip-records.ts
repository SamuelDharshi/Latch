// ENSIP-28 (name-owned accounts with signed consent) and ENSIP-31 (payment preferences) encodings.
// Specs: github.com/ensdomains/ensips (28.md, 31.md), read 2026-12-05.
import { concatHex, encodeAbiParameters, namehash, numberToHex, size, type Address, type Hex } from "viem";

export const HEDERA_CHAIN = 296;
export const SEPOLIA_CHAIN = 11155111;

/** ERC-7930 v1 interoperable address for an eip155 chain. No address = the chain's native asset. */
export function erc7930(chainId: number, address?: Address): Hex {
  const ref = numberToHex(chainId);
  const refHex = (ref.length % 2 ? `0x0${ref.slice(2)}` : ref) as Hex;
  return concatHex(["0x0001", "0x0000", numberToHex(size(refHex), { size: 1 }), refHex, ...(address ? [numberToHex(20, { size: 1 }), address.toLowerCase() as Hex] : ["0x00" as Hex])]);
}

/** ENSIP-31: concatenated entries, earliest = preferred. */
export const paymentPreference = (entries: Hex[]) => concatHex(entries);

export const accountsKey = (chainId: number) => `accounts[${chainId}]`;
export const proofKey = (chainId: number, account: Address) => `accounts[${chainId}][${account.toLowerCase()}]`;
export const accountsValue = (accounts: Address[]) => encodeAbiParameters(accounts.map(() => ({ type: "address" as const })), accounts);
export const chainsValue = (chains: number[]) => encodeAbiParameters(chains.map(() => ({ type: "uint256" as const })), chains.map(BigInt));
export const proofValue = (expiresAt: bigint, signature: Hex) => encodeAbiParameters([{ type: "uint256" }, { type: "bytes" }], [expiresAt, signature]);

export function consent(name: string, accountChainId: number, account: Address, expiresAt: bigint) {
  return {
    domain: { name: "ENS Name Owned Accounts", version: "1", chainId: SEPOLIA_CHAIN },
    types: { Consent: [{ name: "node", type: "bytes32" }, { name: "accountChainId", type: "uint256" }, { name: "account", type: "address" }, { name: "expiresAt", type: "uint256" }] },
    primaryType: "Consent" as const,
    message: { node: namehash(name), accountChainId: BigInt(accountChainId), account, expiresAt },
  };
}
