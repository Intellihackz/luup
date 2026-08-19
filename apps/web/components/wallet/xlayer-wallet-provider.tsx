"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { createWalletClient, custom, type Chain as ViemChain, type EIP1193Provider, type WalletClient } from "viem";
import { xlayerMainnet, xlayerTestnet, type XLayerNetwork } from "@luuup/chain-adapters";

// Mirrors packages/chain-adapters/src/xlayer/chains.ts, kept separate since
// viem's `defineChain` output isn't meant to cross the server/browser
// package boundary and this only needs the wallet-facing subset (id, name,
// currency, rpc, explorer) for wallet_addEthereumChain.
const CHAIN_PARAMS: Record<XLayerNetwork, ReturnType<typeof chainParams>> = {
  testnet: chainParams({
    chainId: "0xc3", // 195
    chainName: "X Layer Testnet",
    rpcUrl: process.env.NEXT_PUBLIC_XLAYER_TESTNET_RPC_URL ?? "https://testrpc.xlayer.tech",
    explorerUrl: "https://www.oklink.com/x-layer-testnet",
  }),
  mainnet: chainParams({
    chainId: "0xc4", // 196
    chainName: "X Layer",
    rpcUrl: process.env.NEXT_PUBLIC_XLAYER_MAINNET_RPC_URL ?? "https://rpc.xlayer.tech",
    explorerUrl: "https://www.oklink.com/x-layer",
  }),
};

function chainParams(params: { chainId: string; chainName: string; rpcUrl: string; explorerUrl: string }) {
  return {
    chainId: params.chainId,
    chainName: params.chainName,
    nativeCurrency: { name: "OKB", symbol: "OKB", decimals: 18 },
    rpcUrls: [params.rpcUrl],
    blockExplorerUrls: [params.explorerUrl],
  };
}

const VIEM_CHAINS: Record<XLayerNetwork, ViemChain> = {
  testnet: xlayerTestnet,
  mainnet: xlayerMainnet,
};

interface XLayerWalletState {
  address: string | null;
  connected: boolean;
  connecting: boolean;
  connect: (network: XLayerNetwork) => Promise<void>;
  disconnect: () => void;
  // Async: re-confirms (and if needed, re-prompts) the wallet is actually on
  // `network` before handing back a client, since the app's own network
  // toggle can change independently of whatever chain the wallet extension
  // is still sitting on — see flow-canvas.tsx's network selector.
  getWalletClient: (network: XLayerNetwork) => Promise<WalletClient>;
}

const XLayerWalletContext = createContext<XLayerWalletState | null>(null);

function getProvider(): EIP1193Provider | null {
  if (typeof window === "undefined") return null;
  return (window as unknown as { ethereum?: EIP1193Provider }).ethereum ?? null;
}

async function ensureNetwork(provider: EIP1193Provider, network: XLayerNetwork) {
  const params = CHAIN_PARAMS[network];
  try {
    await provider.request({
      method: "wallet_switchEthereumChain",
      params: [{ chainId: params.chainId }],
    });
  } catch (err) {
    // 4902: the wallet doesn't have this chain configured yet.
    if ((err as { code?: number }).code === 4902) {
      await provider.request({ method: "wallet_addEthereumChain", params: [params] });
    } else {
      throw err;
    }
  }
}

export function XLayerWalletProvider({ children }: { children: React.ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    const provider = getProvider();
    if (!provider) return;
    provider
      .request({ method: "eth_accounts" })
      .then((accounts) => {
        if (Array.isArray(accounts) && accounts[0]) setAddress(accounts[0]);
      })
      .catch(() => {});

    const onAccountsChanged = (accounts: unknown) => {
      setAddress(Array.isArray(accounts) && accounts[0] ? accounts[0] : null);
    };
    provider.on?.("accountsChanged", onAccountsChanged);
    return () => provider.removeListener?.("accountsChanged", onAccountsChanged);
  }, []);

  const connect = useCallback(async (network: XLayerNetwork) => {
    const provider = getProvider();
    if (!provider) {
      throw new Error("No EVM wallet found. Install MetaMask or OKX Wallet.");
    }
    setConnecting(true);
    try {
      const accounts = await provider.request({ method: "eth_requestAccounts" });
      await ensureNetwork(provider, network);
      if (Array.isArray(accounts) && accounts[0]) setAddress(accounts[0]);
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => setAddress(null), []);

  const getWalletClient = useCallback(
    async (network: XLayerNetwork): Promise<WalletClient> => {
      const provider = getProvider();
      if (!provider || !address) throw new Error("X Layer wallet not connected");
      await ensureNetwork(provider, network);
      return createWalletClient({
        account: address as `0x${string}`,
        chain: VIEM_CHAINS[network],
        transport: custom(provider),
      });
    },
    [address]
  );

  const value = useMemo<XLayerWalletState>(
    () => ({ address, connected: !!address, connecting, connect, disconnect, getWalletClient }),
    [address, connecting, connect, disconnect, getWalletClient]
  );

  return <XLayerWalletContext.Provider value={value}>{children}</XLayerWalletContext.Provider>;
}

export function useXLayerWallet(): XLayerWalletState {
  const ctx = useContext(XLayerWalletContext);
  if (!ctx) throw new Error("useXLayerWallet must be used within XLayerWalletProvider");
  return ctx;
}
