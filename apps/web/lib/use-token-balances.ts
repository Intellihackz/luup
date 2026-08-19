"use client";

import { useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { getAssociatedTokenAddress, getAccount } from "@solana/spl-token";
import { PublicKey } from "@solana/web3.js";

import { findToken } from "@/lib/tokens";

const USDC_MINT = new PublicKey(findToken("USDC").mint);
const REFRESH_MS = 30_000;

interface TokenBalances {
  sol: number | null;
  usdc: number | null;
  loading: boolean;
}

interface Result {
  owner: string;
  sol: number;
  usdc: number;
}

export function useTokenBalances(): TokenBalances {
  const { connection } = useConnection();
  const { publicKey } = useWallet();
  const owner = publicKey?.toBase58() ?? null;

  const [result, setResult] = useState<Result | null>(null);

  useEffect(() => {
    if (!publicKey) return;
    let cancelled = false;

    async function load() {
      const [lamports, usdcAmount] = await Promise.all([
        connection.getBalance(publicKey!).catch(() => 0),
        (async () => {
          try {
            const ata = await getAssociatedTokenAddress(USDC_MINT, publicKey!);
            const account = await getAccount(connection, ata);
            return Number(account.amount) / 1e6;
          } catch {
            return 0;
          }
        })(),
      ]);
      if (!cancelled) {
        setResult({ owner: publicKey!.toBase58(), sol: lamports / 1e9, usdc: usdcAmount });
      }
    }

    load();
    const interval = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [connection, publicKey]);

  if (!owner) return { sol: null, usdc: null, loading: false };

  const current = result?.owner === owner ? result : null;
  return {
    sol: current?.sol ?? null,
    usdc: current?.usdc ?? null,
    loading: current === null,
  };
}
