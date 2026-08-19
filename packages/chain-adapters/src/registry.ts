import type { ChainAdapter } from "./interface";
import { SolanaAdapter } from "./solana/adapter";
import type { Chain } from "./types";

const adapters: Record<Chain, ChainAdapter> = {
  solana: new SolanaAdapter(),
};

export function getAdapter(chain: Chain): ChainAdapter {
  const adapter = adapters[chain];
  if (!adapter) {
    throw new Error(`No chain adapter registered for chain: ${chain}`);
  }
  return adapter;
}
