import { defineChain } from "viem";

// Execution (session setup, wallet connect, condition polling for the
// on-chain-session-liveness check) happens on testnet, since that's what
// this hackathon build targets. Aave/OKX liquidity only exists on mainnet,
// so price and health_ratio condition checks read from MAINNET_RPC_URL
// instead — see condition.ts and aave.ts.
export const xlayerTestnet = defineChain({
  id: 195,
  name: "X Layer Testnet",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: {
    default: { http: [process.env.XLAYER_TESTNET_RPC_URL ?? "https://testrpc.xlayer.tech"] },
  },
  blockExplorers: {
    default: { name: "OKLink", url: "https://www.oklink.com/x-layer-testnet" },
  },
  testnet: true,
});

export const xlayerMainnet = defineChain({
  id: 196,
  name: "X Layer",
  nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
  rpcUrls: {
    default: { http: [process.env.XLAYER_MAINNET_RPC_URL ?? "https://rpc.xlayer.tech"] },
  },
  blockExplorers: {
    default: { name: "OKLink", url: "https://www.oklink.com/x-layer" },
  },
});
