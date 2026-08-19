import type { TokenRef } from "@luuup/chain-adapters";

// Devnet-friendly mint list for the v0 create-agent flow. Real token discovery
// (Jupiter token list / user-entered mint) comes later; this is enough to
// exercise the UI end to end.
export const KNOWN_TOKENS: TokenRef[] = [
  { mint: "So11111111111111111111111111111111111111112", symbol: "SOL", decimals: 9 },
  { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", decimals: 6 },
  { mint: "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", symbol: "USDT", decimals: 6 },
  { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", symbol: "BONK", decimals: 5 },
  { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", symbol: "JUP", decimals: 6 },
];

// v0 only supports funding sessions with native SOL (see lib/solana/session.ts)
// since its mint address is identical on every cluster, sidestepping the
// devnet/mainnet mint mismatch every other token here has. Other tokens are
// fine as swap destinations or watch targets, just not funding sources.
export const FUNDABLE_TOKENS: TokenRef[] = KNOWN_TOKENS.filter((t) => t.symbol === "SOL");

export function findToken(symbol: string): TokenRef {
  const token = KNOWN_TOKENS.find((t) => t.symbol === symbol);
  if (!token) throw new Error(`Unknown token symbol: ${symbol}`);
  return token;
}

export function toBaseUnits(amount: string, decimals: number): string {
  return Math.round(Number(amount) * 10 ** decimals).toString();
}

export function fromBaseUnits(amount: string, decimals: number): string {
  return (Number(amount) / 10 ** decimals).toString();
}
