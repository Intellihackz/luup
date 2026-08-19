"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";

import { ConnectWalletButton } from "@/components/wallet/connect-button";
import { useTokenBalances } from "@/lib/use-token-balances";

function BalancePill({ label, value }: { label: string; value: number | null }) {
  return (
    <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 font-mono text-xs">
      {value === null ? "--" : value.toFixed(value < 1 ? 4 : 2)} {label}
    </span>
  );
}

export function ProductNav() {
  const { connected } = useWallet();
  const { sol, usdc } = useTokenBalances();

  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
        <Link
          href="/"
          className="bg-gradient-to-b from-foreground to-foreground/60 bg-clip-text text-lg font-medium text-transparent"
        >
          luuup
        </Link>
        <nav className="flex items-center gap-2">
          {connected && (
            <div className="flex items-center gap-1.5">
              <BalancePill label="SOL" value={sol} />
              <BalancePill label="USDC" value={usdc} />
            </div>
          )}
          <ConnectWalletButton />
        </nav>
      </div>
    </header>
  );
}
