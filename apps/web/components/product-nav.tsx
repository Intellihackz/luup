"use client";

import Link from "next/link";

import { XLayerConnectButton } from "@/components/wallet/xlayer-connect-button";
import { useXLayerWallet } from "@/components/wallet/xlayer-wallet-provider";
import { useXLayerBalances } from "@/lib/use-xlayer-balances";
import { Luuper } from "@/components/luuper";

function BalancePill({ label, value }: { label: string; value: number | null }) {
  return (
    <span className="bg-muted text-muted-foreground rounded-full px-2.5 py-1 font-mono text-xs">
      {value === null ? "--" : value.toFixed(value < 1 ? 4 : 2)} {label}
    </span>
  );
}

export function ProductNav() {
  const { connected } = useXLayerWallet();
  const { okb, demoToken } = useXLayerBalances();

  return (
    <header className="border-b border-border">
      <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3">
        <Link href="/" className="flex items-center gap-2">
          <Luuper size={24} />
          <span className="bg-gradient-to-b from-foreground to-foreground/60 bg-clip-text text-lg font-medium text-transparent">
            luuprs
          </span>
        </Link>
        <nav className="flex items-center gap-2">
          {connected && (
            <div className="flex items-center gap-1.5">
              <BalancePill label="OKB" value={okb} />
              <BalancePill label="WOKB" value={demoToken} />
            </div>
          )}
          <XLayerConnectButton network="mainnet" />
        </nav>
      </div>
    </header>
  );
}
