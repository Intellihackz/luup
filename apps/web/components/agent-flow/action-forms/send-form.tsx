"use client";

import { useState } from "react";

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
import { APPROVABLE_TOKENS, findToken, fromBaseUnits, toBaseUnits } from "@/lib/xlayer/tokens";
import type { SendAction } from "@luuup/chain-adapters";

interface SendActionFormProps {
  initial?: SendAction;
  onConfirm: (action: SendAction) => void;
  onBack: () => void;
}

export function SendActionForm({ initial, onConfirm, onBack }: SendActionFormProps) {
  const [symbol, setSymbol] = useState(initial?.token.symbol ?? APPROVABLE_TOKENS[0]?.symbol ?? "");
  const [toAddress, setToAddress] = useState(initial?.toAddress ?? "");
  const [amount, setAmount] = useState(
    initial ? fromBaseUnits(initial.amountBaseUnits, initial.token.decimals) : ""
  );

  const canConfirm =
    amount.trim().length > 0 && !Number.isNaN(Number(amount)) && /^0x[a-fA-F0-9]{40}$/.test(toAddress);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label>Token</Label>
        <Select value={symbol} onValueChange={(v) => setSymbol(v as string)}>
          <SelectTrigger className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {APPROVABLE_TOKENS.map((t) => (
              <SelectItem key={t.symbol} value={t.symbol}>
                {t.symbol}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>To address</Label>
        <Input
          placeholder="0x..."
          value={toAddress}
          onChange={(e) => setToAddress(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Amount</Label>
        <Input
          inputMode="decimal"
          placeholder="e.g. 10"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        No DEX or lending protocol involved — a plain transfer, pulled from
        your wallet only at execution time via the allowance you approve on
        deploy.
      </p>
      <div className="flex justify-between pt-1">
        <Button type="button" variant="ghost" size="sm" onClick={onBack}>
          Back
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={!canConfirm}
          onClick={() => {
            const token = findToken(symbol);
            onConfirm({
              type: "send",
              token,
              toAddress,
              amountBaseUnits: toBaseUnits(amount, token.decimals),
            });
          }}
        >
          Confirm step
        </Button>
      </div>
    </div>
  );
}
