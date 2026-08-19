"use client";

import { useCallback, useState } from "react";
import { useWallet, type Wallet } from "@solana/wallet-adapter-react";
import { WalletReadyState } from "@solana/wallet-adapter-base";
import { ChevronDownIcon, CopyIcon, LogOutIcon, WalletIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

function truncate(address: string) {
  return `${address.slice(0, 4)}...${address.slice(-4)}`;
}

export function ConnectWalletButton() {
  const { wallets, select, disconnect, connected, publicKey } = useWallet();
  const [open, setOpen] = useState(false);

  // WalletProvider is mounted with autoConnect, which already connects
  // whenever select() picks an installed wallet. A second manual connect()
  // here raced it, and on any rejected/failed attempt it re-triggered itself
  // every render (connecting flips back to false while wallet/connected
  // stay put), looping the extension popup.
  const handlePick = useCallback(
    (w: Wallet) => {
      select(w.adapter.name);
      setOpen(false);
    },
    [select]
  );

  if (connected && publicKey) {
    const address = publicKey.toBase58();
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
          <DropdownMenuItem
            onClick={() => navigator.clipboard.writeText(address)}
          >
            <CopyIcon data-icon="inline-start" />
            Copy address
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => disconnect()} variant="destructive">
            <LogOutIcon data-icon="inline-start" />
            Disconnect
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <>
      <Button variant="default" size="sm" onClick={() => setOpen(true)}>
        <WalletIcon data-icon="inline-start" />
        Connect wallet
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Connect a wallet</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            {wallets.length === 0 && (
              <p className="text-muted-foreground text-sm">
                No Solana wallets detected. Install Phantom or Solflare to continue.
              </p>
            )}
            {wallets.map((w) => (
              <Button
                key={w.adapter.name}
                variant="outline"
                className="justify-start"
                onClick={() => handlePick(w)}
                disabled={w.readyState === WalletReadyState.Unsupported}
              >
                <img
                  src={w.adapter.icon}
                  alt=""
                  className="size-4"
                  data-icon="inline-start"
                />
                {w.adapter.name}
                {w.readyState !== WalletReadyState.Installed && (
                  <span className="text-muted-foreground ml-auto text-xs">
                    Not installed
                  </span>
                )}
              </Button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
