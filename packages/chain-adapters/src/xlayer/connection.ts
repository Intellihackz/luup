import { createPublicClient, createWalletClient, http, type PublicClient, type WalletClient } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import { xlayerMainnet, xlayerTestnet } from "./chains";
import type { XLayerNetwork } from "./tokens";

const publicClients = new Map<string, PublicClient>();

export function getPublicClient(rpcUrl: string, network: XLayerNetwork = "testnet"): PublicClient {
  const key = `${network}:${rpcUrl}`;
  let client = publicClients.get(key);
  if (!client) {
    const chain = network === "mainnet" ? xlayerMainnet : xlayerTestnet;
    client = createPublicClient({ chain, transport: http(rpcUrl) });
    publicClients.set(key, client);
  }
  return client;
}

// Condition reads for price/health_ratio hit real Aave/market data, which
// only exists on X Layer mainnet — see condition.ts and aave.ts. This is a
// read-only client (no signing), so it's safe to point at a different chain
// than where the session/execution machinery actually lives.
let mainnetReadClient: PublicClient | null = null;

export function getMainnetReadClient(): PublicClient {
  if (!mainnetReadClient) {
    mainnetReadClient = createPublicClient({ chain: xlayerMainnet, transport: http() });
  }
  return mainnetReadClient;
}

export function getSessionWalletClient(
  rpcUrl: string,
  secretKey: Uint8Array,
  network: XLayerNetwork = "testnet"
): WalletClient {
  const account = privateKeyToAccount(toHexPrivateKey(secretKey));
  const chain = network === "mainnet" ? xlayerMainnet : xlayerTestnet;
  return createWalletClient({ account, chain, transport: http(rpcUrl) });
}

function toHexPrivateKey(secretKey: Uint8Array): `0x${string}` {
  return `0x${Buffer.from(secretKey).toString("hex")}`;
}
