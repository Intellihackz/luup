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
import type { ComparatorOp, HealthRatioCondition } from "@luuup/chain-adapters";

interface HealthRatioConditionFormProps {
  initial?: HealthRatioCondition;
  defaultWalletAddress: string;
  onConfirm: (condition: HealthRatioCondition) => void;
  onBack: () => void;
}

export function HealthRatioConditionForm({
  initial,
  defaultWalletAddress,
  onConfirm,
  onBack,
}: HealthRatioConditionFormProps) {
  const [comparator, setComparator] = useState<ComparatorOp>(initial?.comparator ?? "below");
  const [threshold, setThreshold] = useState(initial?.threshold ?? "1.5");

  const canConfirm = threshold.trim().length > 0 && !Number.isNaN(Number(threshold));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>Protocol</Label>
          <div className="border-input bg-muted/50 flex h-8 items-center rounded-lg border px-2.5 text-sm">
            Aave
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Direction</Label>
          <Select value={comparator} onValueChange={(v) => setComparator(v as ComparatorOp)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="above">Goes above</SelectItem>
              <SelectItem value="below">Goes below</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label>Health factor threshold</Label>
        <Input
          inputMode="decimal"
          placeholder="e.g. 1.5"
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        Reads your real Aave position on X Layer mainnet. A health factor
        below 1.0 means the position is liquidatable.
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
              type: "health_ratio",
              protocol: "aave",
              walletAddress: initial?.walletAddress ?? defaultWalletAddress,
              comparator,
              threshold,
            })
          }
        >
          Confirm step
        </Button>
      </div>
    </div>
  );
}
