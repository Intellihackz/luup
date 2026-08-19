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
import * as solanaTokens from "@/lib/tokens";
import * as xlayerTokens from "@/lib/xlayer/tokens";
import type { Chain, ComparatorOp, PriceCondition, TokenRef } from "@luuup/chain-adapters";

interface TokenModule {
  KNOWN_TOKENS: TokenRef[];
  findToken: (symbol: string) => TokenRef;
}

const CHAIN_TOKEN_MODULES: Record<Chain, TokenModule> = {
  solana: solanaTokens,
  xlayer: xlayerTokens,
  "xlayer-mainnet": xlayerTokens,
};

interface PriceConditionFormProps {
  initial?: PriceCondition;
  chain: Chain;
  onConfirm: (condition: PriceCondition) => void;
  onBack: () => void;
}

export function PriceConditionForm({
  initial,
  chain,
  onConfirm,
  onBack,
}: PriceConditionFormProps) {
  const { KNOWN_TOKENS, findToken } = CHAIN_TOKEN_MODULES[chain];
  const [symbol, setSymbol] = useState(initial?.token.symbol ?? KNOWN_TOKENS[0]?.symbol ?? "");
  const [comparator, setComparator] = useState<ComparatorOp>(
    initial?.comparator ?? "below"
  );
  const [threshold, setThreshold] = useState(initial?.thresholdUsd ?? "");

  const canConfirm =
    threshold.trim().length > 0 && !Number.isNaN(Number(threshold));

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1.5">
          <Label>Token</Label>
          <Select value={symbol} onValueChange={(v) => setSymbol(v as string)}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {KNOWN_TOKENS.map((t) => (
                <SelectItem key={t.symbol} value={t.symbol}>
                  {t.symbol}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Direction</Label>
          <Select
            value={comparator}
            onValueChange={(v) => setComparator(v as ComparatorOp)}
          >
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
        <Label>Price threshold (USD)</Label>
        <Input
          inputMode="decimal"
          placeholder="e.g. 150"
          value={threshold}
          onChange={(e) => setThreshold(e.target.value)}
        />
      </div>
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
              type: "price",
              token: findToken(symbol),
              comparator,
              thresholdUsd: threshold,
            })
          }
        >
          Confirm step
        </Button>
      </div>
    </div>
  );
}
