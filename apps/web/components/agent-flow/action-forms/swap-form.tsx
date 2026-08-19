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
import { KNOWN_TOKENS, findToken, fromBaseUnits, toBaseUnits } from "@/lib/tokens";
import type { Protocol, SwapAction } from "@luuup/chain-adapters";

const FROM_SYMBOL = "SOL";
const TO_OPTIONS = KNOWN_TOKENS.filter((t) => t.symbol !== FROM_SYMBOL);

interface SwapActionFormProps {
  initial?: SwapAction;
  protocol: Protocol;
  onConfirm: (action: SwapAction) => void;
  onBack: () => void;
}

export function SwapActionForm({
  initial,
  protocol,
  onConfirm,
  onBack,
}: SwapActionFormProps) {
  const [toSymbol, setToSymbol] = useState(initial?.toToken.symbol ?? "USDC");
  const fromToken = findToken(FROM_SYMBOL);
  const [amount, setAmount] = useState(
    initial ? fromBaseUnits(initial.amountBaseUnits, initial.fromToken.decimals) : ""
  );

  const canConfirm = amount.trim().length > 0 && !Number.isNaN(Number(amount));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label>From</Label>
          <div className="border-input bg-muted/50 flex h-8 items-center rounded-lg border px-2.5 text-sm">
            SOL
          </div>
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
        <Label>Amount (SOL)</Label>
        <Input
          inputMode="decimal"
          placeholder="e.g. 0.5"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        Routed through {PROTOCOL_LABELS[protocol]} at execution time, with
        0.5% max slippage. Only SOL can fund an agent for now, since its mint
        address is the same on every network.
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
