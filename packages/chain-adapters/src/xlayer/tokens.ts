import type { TokenRef } from "../types";

// MAINNET addresses (chain 196) — verified against aave-dao/aave-address-book's
// AaveV3XLayerAssets and cross-checked against okx/xlayer-tokenlist. Used for
// price quotes (OKX aggregator) and Aave health-ratio reads, which both read
// real mainnet state regardless of which chain the session itself lives on
// (see connection.ts's getMainnetReadClient).
// 0xEeee...EEeE is the standard sentinel address DEX aggregators (OKX
// included) use to mean "the chain's native token" in a quote/swap request
// — there's no ERC20 contract for it.
export const NATIVE_TOKEN_ADDRESS = "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE";

export const KNOWN_TOKENS: TokenRef[] = [
  { mint: NATIVE_TOKEN_ADDRESS, symbol: "OKB", decimals: 18 },
  { mint: "0x5A77f1443D16ee5761d310e38b62f77f726bC71c", symbol: "WETH", decimals: 18 },
  { mint: "0xe538905cf8410324e03A5A23C1c177a474D59b2b", symbol: "WOKB", decimals: 18 },
  { mint: "0x779Ded0c9e1022225f8E0630b35a9b54bE713736", symbol: "USDT", decimals: 6 },
  { mint: "0x4ae46a509F6b1D9056937BA4500cb143933D2dc8", symbol: "USDG", decimals: 6 },
];

export function findToken(symbol: string): TokenRef {
  const token = KNOWN_TOKENS.find((t) => t.symbol === symbol);
  if (!token) throw new Error(`Unknown token symbol: ${symbol}`);
  return token;
}

// Native OKB has no ERC20 contract, so it can never be approved — anywhere
// the UI needs a token the session can actually pull via transferFrom
// (swap's "from", send's token), it must pick from this list, not the full
// KNOWN_TOKENS (which also includes OKB for quote/price/"to" purposes,
// where a plain read or the sentinel address is fine).
export const APPROVABLE_TOKENS: TokenRef[] = KNOWN_TOKENS.filter(
  (t) => t.mint.toLowerCase() !== NATIVE_TOKEN_ADDRESS.toLowerCase()
);

export type XLayerNetwork = "testnet" | "mainnet";

// The token the session's on-chain approve funds against. Testnet: WETH is
// the only asset with a real testnet deployment (confirmed against OKX's
// own token address table — WOKB/USDT/USDG are mainnet-only). Mainnet: WOKB
// is the natural choice (wraps the native gas token, real Uniswap V3
// liquidity confirmed live against OKX's aggregator this session).
export function fundableTokenForNetwork(network: XLayerNetwork): TokenRef {
  return findToken(network === "mainnet" ? "WOKB" : "WETH");
}

// Real X Layer TESTNET WETH deployment (confirmed against OKX's official
// token address table). Overridable via env in case that changes.
export const TESTNET_FUNDABLE_TOKEN_ADDRESS =
  process.env.XLAYER_TESTNET_DEMO_TOKEN_ADDRESS ?? "0xBec7859BC3d0603BeC454F7194173E36BF2Aa5C8";

// OKX's DEX aggregator's own approval-proxy contract on X Layer mainnet —
// this is the spender a token's ERC20 approve must target before calling
// swap (confirmed live: matches both the aggregator's supported-chains
// `dexTokenApproveAddress` field and the approve-transaction endpoint's
// `dexContractAddress` for chainIndex 196). NOT the same contract as the
// swap tx's `to` address.
export const OKX_MAINNET_APPROVE_ADDRESS = "0x8b773D83bc66Be128c60e07E17C8901f7a64F000";
