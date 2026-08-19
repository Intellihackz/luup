"use client";

import { useState } from "react";
import { ChevronDownIcon, CopyIcon, LogOutIcon, WalletIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useXLayerWallet } from "@/components/wallet/xlayer-wallet-provider";
import type { XLayerNetwork } from "@luuup/chain-adapters";

function truncate(address: string) {
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function XLayerConnectButton({ network = "testnet" }: { network?: XLayerNetwork }) {
  const { address, connected, connecting, connect, disconnect } = useXLayerWallet();
  const [error, setError] = useState<string | null>(null);

  async function handleConnect() {
    setError(null);
    try {
      await connect(network);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to connect");
    }
  }

  if (connected && address) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button variant="outline" size="sm">
              <WalletIcon data-icon="inline-start" />
              {truncate(address)}
              <ChevronDownIcon data-icon="inline-end" />
            </Button>
          }
        />
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => navigator.clipboard.writeText(address)}>
            <CopyIcon data-icon="inline-start" />
            Copy address
          </DropdownMenuItem>
          <DropdownMenuItem onClick={disconnect} variant="destructive">
            <LogOutIcon data-icon="inline-start" />
            Disconnect
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="default" size="sm" onClick={handleConnect} disabled={connecting}>
        <WalletIcon data-icon="inline-start" />
        {connecting ? "Connecting…" : "Connect X Layer wallet"}
      </Button>
      {error && <p className="text-destructive text-xs">{error}</p>}
    </div>
  );
}
