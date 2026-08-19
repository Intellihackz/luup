"use client";

import { useState } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { GripHorizontalIcon, PencilIcon, TrendingUpIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  CONDITION_ICONS,
  CONDITION_LABELS,
  conditionSummary,
  isLiveConditionType,
} from "@/lib/agent-ui";
import type { AgentCondition, Chain, ConditionType } from "@luuup/chain-adapters";
import { ComingSoonForm } from "@/components/agent-flow/coming-soon-form";
import { HealthRatioConditionForm } from "@/components/agent-flow/condition-forms/health-ratio-form";
import { PriceConditionForm } from "@/components/agent-flow/condition-forms/price-form";
import { TimeConditionForm } from "@/components/agent-flow/condition-forms/time-form";
import { WalletBalanceConditionForm } from "@/components/agent-flow/condition-forms/wallet-balance-form";

export interface ConditionNodeData extends Record<string, unknown> {
  condition: AgentCondition | null;
  chain: Chain;
  defaultWalletAddress: string;
  onChange: (condition: AgentCondition) => void;
  pendingType: ConditionType | null;
  onPendingTypeHandled: () => void;
}

export function ConditionNode({ data }: NodeProps) {
  const {
    condition = null,
    chain = "solana",
    defaultWalletAddress = "",
    onChange = () => {},
    pendingType = null,
    onPendingTypeHandled = () => {},
  } = data as unknown as ConditionNodeData;
  const [open, setOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<ConditionType | null>(
    condition?.type ?? null
  );

  // A drag/click from the sidebar palette opens this dialog pre-selected on
  // that type, without going through an effect (avoids a setState-in-effect
  // cascade — pendingType is treated as an override, not synced into state).
  const dialogOpen = open || pendingType !== null;
  const activeType = pendingType ?? selectedType;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next && pendingType) onPendingTypeHandled();
  }

  function clearType() {
    setSelectedType(null);
    if (pendingType) onPendingTypeHandled();
  }

  const Icon = condition ? CONDITION_ICONS[condition.type] : TrendingUpIcon;

  function handleConfirm(next: AgentCondition) {
    onChange(next);
    handleOpenChange(false);
  }

  function handleOpen() {
    setSelectedType(condition?.type ?? null);
    setOpen(true);
  }

  return (
    <>
      <div className="w-64 rounded-xl border border-border bg-card shadow-sm transition-colors hover:border-primary/50">
        <div className="drag-handle flex cursor-grab items-center justify-center rounded-t-xl border-b border-border/60 py-1 active:cursor-grabbing">
          <GripHorizontalIcon className="text-muted-foreground/50 size-3.5" />
        </div>
        <button type="button" onClick={handleOpen} className="nodrag w-full cursor-pointer p-3 text-left">
          <div className="flex items-center gap-2">
            <span className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium">
              1
            </span>
            <Icon className="text-muted-foreground size-4 shrink-0" />
            <span className="flex-1 truncate text-sm font-medium">
              {condition ? CONDITION_LABELS[condition.type] : "Watch a condition"}
            </span>
            <PencilIcon className="text-muted-foreground size-3.5 shrink-0" />
          </div>
          <p className="text-muted-foreground mt-1.5 text-xs">
            {condition ? conditionSummary(condition) : "Click to configure"}
          </p>
          {condition && (
            <Badge variant="secondary" className="mt-2 text-[10px]">
              Configured
            </Badge>
          )}
        </button>
      </div>
      <Handle type="source" position={Position.Bottom} className="!bg-primary" />

      <Dialog open={dialogOpen} onOpenChange={handleOpenChange}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              Watch a condition
              <Badge variant="outline" className="capitalize">
                {chain}
              </Badge>
            </DialogTitle>
          </DialogHeader>
          {!activeType && (
            <div className="grid grid-cols-2 gap-2">
              {(Object.keys(CONDITION_LABELS) as ConditionType[]).map((type) => {
                const TypeIcon = CONDITION_ICONS[type];
                const live = isLiveConditionType(chain, type);
                return (
                  <button
                    key={type}
                    type="button"
                    disabled={!live}
                    onClick={() => setSelectedType(type)}
                    className="border-border hover:bg-muted flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
                  >
                    <TypeIcon className="size-4" />
                    <span className="text-sm font-medium">{CONDITION_LABELS[type]}</span>
                    {!live && (
                      <Badge variant="outline" className="text-[10px]">
                        Coming soon
                      </Badge>
                    )}
                  </button>
                );
              })}
            </div>
          )}
          {activeType === "price" && (
            <PriceConditionForm
              initial={condition?.type === "price" ? condition : undefined}
              chain={chain}
              onConfirm={handleConfirm}
              onBack={clearType}
            />
          )}
          {activeType === "wallet_balance" && (
            <WalletBalanceConditionForm
              initial={condition?.type === "wallet_balance" ? condition : undefined}
              chain={chain}
              defaultWalletAddress={defaultWalletAddress}
              onConfirm={handleConfirm}
              onBack={clearType}
            />
          )}
          {activeType === "health_ratio" && chain !== "solana" && (
            <HealthRatioConditionForm
              initial={condition?.type === "health_ratio" ? condition : undefined}
              defaultWalletAddress={defaultWalletAddress}
              onConfirm={handleConfirm}
              onBack={clearType}
            />
          )}
          {activeType === "time" && (
            <TimeConditionForm
              initial={condition?.type === "time" ? condition : undefined}
              onConfirm={handleConfirm}
              onBack={clearType}
            />
          )}
          {((activeType === "health_ratio" && chain === "solana") || activeType === "yield_rate") && (
            <ComingSoonForm label={CONDITION_LABELS[activeType]} onBack={clearType} />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
