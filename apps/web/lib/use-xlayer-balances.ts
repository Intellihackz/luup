"use client";

import { useEffect, useState } from "react";
import { createPublicClient, formatEther, formatUnits, http } from "viem";
import { ERC20_ABI } from "@luuup/chain-adapters";

import { useXLayerWallet } from "@/components/wallet/xlayer-wallet-provider";
import { fundableTokenAddressForNetwork, fundableTokenForNetwork } from "@/lib/xlayer/tokens";

// Matches flow-canvas.tsx's default network — mainnet is the one that's
// actually verified working end to end, so that's what the header balance
// pills reflect too.
const NETWORK = "mainnet" as const;
const fundableToken = fundableTokenForNetwork(NETWORK);
const FUNDABLE_TOKEN_ADDRESS = fundableTokenAddressForNetwork(NETWORK);

const RPC_URL = process.env.NEXT_PUBLIC_XLAYER_MAINNET_RPC_URL ?? "https://rpc.xlayer.tech";
const REFRESH_MS = 30_000;

interface TokenBalances {
  okb: number | null;
  demoToken: number | null;
}

interface Result {
  owner: string;
  okb: number;
  demoToken: number;
}

export function useXLayerBalances(): TokenBalances {
  const { address } = useXLayerWallet();
  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!address) return;
    const owner = address;
    let cancelled = false;
    const client = createPublicClient({ transport: http(RPC_URL) });

    async function load() {
      const [wei, tokenBaseUnits] = await Promise.all([
        client.getBalance({ address: owner as `0x${string}` }).catch(() => BigInt(0)),
        client
          .readContract({
            address: FUNDABLE_TOKEN_ADDRESS as `0x${string}`,
            abi: ERC20_ABI,
            functionName: "balanceOf",
            args: [owner as `0x${string}`],
          })
          .catch(() => BigInt(0)),
      ]);
      if (!cancelled) {
        setResult({
          owner,
          okb: Number(formatEther(wei)),
          demoToken: Number(formatUnits(tokenBaseUnits, fundableToken.decimals)),
        });
      }
    }

    load();
    const interval = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [address]);

  if (!address) return { okb: null, demoToken: null };
  const current = result?.owner === address ? result : null;
  return { okb: current?.okb ?? null, demoToken: current?.demoToken ?? null };
}
