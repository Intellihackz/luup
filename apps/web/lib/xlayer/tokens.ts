import { xlayerTokens } from "@luuup/chain-adapters";
import type { AgentAction, XLayerNetwork } from "@luuup/chain-adapters";

// toBaseUnits/fromBaseUnits are plain decimal math, not chain-specific —
// reused as-is from the Solana token helpers.
export { toBaseUnits, fromBaseUnits } from "@/lib/tokens";

// Real X Layer addresses (mainnet, used for pricing/display and mainnet
// session funding) — see packages/chain-adapters/src/xlayer/tokens.ts for
// provenance.
export const KNOWN_TOKENS = xlayerTokens.KNOWN_TOKENS;
export const APPROVABLE_TOKENS = xlayerTokens.APPROVABLE_TOKENS;
export const findToken = xlayerTokens.findToken;
export const fundableTokenForNetwork = xlayerTokens.fundableTokenForNetwork;
export const OKX_MAINNET_APPROVE_ADDRESS = xlayerTokens.OKX_MAINNET_APPROVE_ADDRESS;
export type { XLayerNetwork };

// Client-bundle-safe (NEXT_PUBLIC_) counterpart of the server-side
// XLAYER_TESTNET_DEMO_TOKEN_ADDRESS env var chain-adapters/keeper read —
// Next.js only inlines NEXT_PUBLIC_-prefixed vars into the browser bundle,
// and session creation runs client-side against the owner's wallet. Real
// X Layer TESTNET WETH deployment (confirmed against OKX's own token
// address table), same as the server-side default.
export const TESTNET_FUNDABLE_TOKEN_ADDRESS =
  process.env.NEXT_PUBLIC_XLAYER_TESTNET_DEMO_TOKEN_ADDRESS ??
  "0xBec7859BC3d0603BeC454F7194173E36BF2Aa5C8";

export function fundableTokenAddressForNetwork(network: XLayerNetwork): string {
  return network === "mainnet" ? fundableTokenForNetwork("mainnet").mint : TESTNET_FUNDABLE_TOKEN_ADDRESS;
}

/**
 * The token a session's on-chain approval is actually granted in.
 *
 * "send" executes for real on both networks (no DEX/lending dependency),
 * so its approval always matches its own token exactly — on testnet that
 * constrains its practical token choice to WETH, the one real deployment.
 *
 * swap/repay only execute for real on mainnet (testnet is dry-run only —
 * see the plan's network reality check), so mainnet grants the exact token
 * the action needs (swap's fromToken, repay's debt asset), while testnet
 * decouples entirely and always funds the fixed WETH testnet deployment,
 * unrelated to what the dry-run plan itself is denominated in.
 */
export function sessionTokenAddressFor(network: XLayerNetwork, action: AgentAction): string {
  if (action.type === "send") return action.token.mint;
  if (network === "testnet") return TESTNET_FUNDABLE_TOKEN_ADDRESS;
  if (action.type === "swap") return action.fromToken.mint;
  if (action.type === "repay") return action.asset.mint;
  throw new Error(`Unsupported action type for X Layer session funding: ${action.type}`);
}
