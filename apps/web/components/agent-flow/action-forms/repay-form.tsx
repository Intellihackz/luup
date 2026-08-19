"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { findToken, fromBaseUnits, toBaseUnits } from "@/lib/xlayer/tokens";
import type { RepayAction } from "@luuup/chain-adapters";

interface RepayActionFormProps {
  initial?: RepayAction;
  onConfirm: (action: RepayAction) => void;
  onBack: () => void;
}

const DEMO_ASSET = findToken("USDT");

export function RepayActionForm({ initial, onConfirm, onBack }: RepayActionFormProps) {
  const [repayFull, setRepayFull] = useState(initial ? initial.amountBaseUnits === null : true);
  const [amount, setAmount] = useState(
    initial?.amountBaseUnits ? fromBaseUnits(initial.amountBaseUnits, DEMO_ASSET.decimals) : ""
  );

  const canConfirm = repayFull || (amount.trim().length > 0 && !Number.isNaN(Number(amount)));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <Label>Debt asset</Label>
        <div className="border-input bg-muted/50 flex h-8 items-center rounded-lg border px-2.5 text-sm">
          {DEMO_ASSET.symbol} on Aave
        </div>
      </div>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => setRepayFull(true)}
          className={`rounded-lg border p-2.5 text-left text-sm transition-colors ${repayFull ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}
        >
          Repay full outstanding debt
        </button>
        <button
          type="button"
          onClick={() => setRepayFull(false)}
          className={`rounded-lg border p-2.5 text-left text-sm transition-colors ${!repayFull ? "border-primary bg-primary/5" : "border-border hover:bg-muted"}`}
        >
          Repay a fixed amount
        </button>
      </div>
      {!repayFull && (
        <div className="flex flex-col gap-1.5">
          <Label>Amount ({DEMO_ASSET.symbol})</Label>
          <Input
            inputMode="decimal"
            placeholder="e.g. 50"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />
        </div>
      )}
      <p className="text-muted-foreground text-xs">
        Repays directly against your Aave position, pulled from your wallet
        only at execution time via the allowance you approve on deploy.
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
              type: "repay",
              protocol: "aave",
              asset: DEMO_ASSET,
              amountBaseUnits: repayFull ? null : toBaseUnits(amount, DEMO_ASSET.decimals),
            })
          }
        >
          Confirm step
        </Button>
      </div>
    </div>
  );
}
