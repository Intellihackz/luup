"use client";

import { useState } from "react";
import { ArrowRightIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { PROTOCOL_LABELS } from "@/lib/agent-ui";
import * as solanaTokens from "@/lib/tokens";
import * as xlayerTokens from "@/lib/xlayer/tokens";
import type { Chain, Protocol, SwapAction, TokenRef } from "@luuup/chain-adapters";

interface TokenModule {
  KNOWN_TOKENS: TokenRef[];
  // Tokens that can actually be approved (excludes X Layer's native-OKB
  // sentinel entry, which has no ERC20 contract to approve — see
  // packages/chain-adapters/src/xlayer/tokens.ts). Falls back to
  // KNOWN_TOKENS for chains (Solana) with no such distinction.
  APPROVABLE_TOKENS?: TokenRef[];
  findToken: (symbol: string) => TokenRef;
  fromBaseUnits: (amount: string, decimals: number) => string;
  toBaseUnits: (amount: string, decimals: number) => string;
}

// Solana can only fund a session in wSOL (see lib/solana/session.ts), so
// "from" stays fixed there. X Layer's session always funds in whatever
// "from" token is picked here (mainnet: real approval in that exact token;
// testnet: decoupled, since only WETH has a real testnet deployment — see
// flow-canvas.tsx and lib/xlayer/tokens.ts), so "from" is freely selectable
// on both X Layer networks, just with a different practical default.
const CHAIN_TOKENS: Record<
  Chain,
  { defaultFromSymbol: string; fixedFrom: boolean; module: TokenModule }
> = {
  solana: { defaultFromSymbol: "SOL", fixedFrom: true, module: solanaTokens },
  xlayer: { defaultFromSymbol: "WETH", fixedFrom: false, module: xlayerTokens },
  "xlayer-mainnet": { defaultFromSymbol: "WOKB", fixedFrom: false, module: xlayerTokens },
};

interface SwapActionFormProps {
  initial?: SwapAction;
  chain: Chain;
  protocol: Protocol;
  onConfirm: (action: SwapAction) => void;
  onBack: () => void;
}

export function SwapActionForm({
  initial,
  chain,
  protocol,
  onConfirm,
  onBack,
}: SwapActionFormProps) {
  const { defaultFromSymbol, fixedFrom, module } = CHAIN_TOKENS[chain];
  const { KNOWN_TOKENS, findToken, fromBaseUnits, toBaseUnits } = module;
  const FROM_OPTIONS = module.APPROVABLE_TOKENS ?? KNOWN_TOKENS;
  const [fromSymbol, setFromSymbol] = useState(initial?.fromToken.symbol ?? defaultFromSymbol);
  const TO_OPTIONS = KNOWN_TOKENS.filter((t) => t.symbol !== fromSymbol);
  const [toSymbol, setToSymbol] = useState(initial?.toToken.symbol ?? TO_OPTIONS[0]?.symbol ?? "");
  const fromToken = findToken(fromSymbol);
  const [amount, setAmount] = useState(
    initial ? fromBaseUnits(initial.amountBaseUnits, initial.fromToken.decimals) : ""
  );

  const canConfirm =
    amount.trim().length > 0 && !Number.isNaN(Number(amount)) && fromSymbol !== toSymbol;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label>From</Label>
          {fixedFrom ? (
            <div className="border-input bg-muted/50 flex h-8 items-center rounded-lg border px-2.5 text-sm">
              {fromSymbol}
            </div>
          ) : (
            <Select
              value={fromSymbol}
              onValueChange={(v) => {
                setFromSymbol(v as string);
                if (v === toSymbol) setToSymbol("");
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {FROM_OPTIONS.map((t) => (
                  <SelectItem key={t.symbol} value={t.symbol}>
                    {t.symbol}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>
        <ArrowRightIcon className="text-muted-foreground mb-2 size-4 shrink-0" />
        <div className="flex flex-1 flex-col gap-1.5">
          <Label>To</Label>
          <Select value={toSymbol} onValueChange={(v) => setToSymbol(v as string)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TO_OPTIONS.map((t) => (
                <SelectItem key={t.symbol} value={t.symbol}>
                  {t.symbol}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Amount ({fromSymbol})</Label>
        <Input
          inputMode="decimal"
          placeholder="e.g. 0.5"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        Routed through {PROTOCOL_LABELS[protocol]} at execution time, with
        0.5% max slippage.
        {fixedFrom && ` Only ${fromSymbol} can fund an agent for now.`}
        {!fixedFrom &&
          chain === "xlayer" &&
          fromSymbol !== defaultFromSymbol &&
          ` The on-chain session allowance is still approved in ${defaultFromSymbol} (the only real X Layer testnet asset available) — you'll set that amount separately.`}
      </p>
      <div className="flex justify-between pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!canConfirm}
          onClick={() =>
            onConfirm({
              type: "swap",
              protocol,
              fromToken,
              toToken: findToken(toSymbol),
              amountBaseUnits: toBaseUnits(amount, fromToken.decimals),
              slippageBps: 50,
            })
          }
        >
          Confirm step
        </Button>
      </div>
    </div>
  );
}
