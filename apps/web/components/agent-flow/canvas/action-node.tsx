"use client";

import { useState } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { ArrowDownUpIcon, GripHorizontalIcon, PencilIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ACTION_ICONS,
  ACTION_LABELS,
  PROTOCOL_ICONS,
  PROTOCOL_LABELS,
  actionSummary,
  isLiveProtocolAction,
  isLiveSendAction,
  protocolsForChain,
} from "@/lib/agent-ui";
import type { ActionType, AgentAction, Chain, Protocol } from "@luuup/chain-adapters";
import { ComingSoonForm } from "@/components/agent-flow/coming-soon-form";
import { RepayActionForm } from "@/components/agent-flow/action-forms/repay-form";
import { SendActionForm } from "@/components/agent-flow/action-forms/send-form";
import { SwapActionForm } from "@/components/agent-flow/action-forms/swap-form";

export interface ActionNodeData extends Record<string, unknown> {
  action: AgentAction | null;
  chain: Chain;
  onChange: (action: AgentAction) => void;
  pendingType: ActionType | null;
  pendingProtocol: Protocol | null;
  onPendingTypeHandled: () => void;
}

export function ActionNode({ data }: NodeProps) {
  const {
    action = null,
    chain = "solana",
    onChange = () => {},
    pendingType = null,
    pendingProtocol = null,
    onPendingTypeHandled = () => {},
  } = data as unknown as ActionNodeData;
  const protocols = protocolsForChain(chain);
  const [open, setOpen] = useState(false);
  const [selectedType, setSelectedType] = useState<ActionType | null>(action?.type ?? null);
  const [selectedProtocol, setSelectedProtocol] = useState<Protocol | null>(
    (action && "protocol" in action ? action.protocol : null)
  );

  // See condition-node.tsx: pendingType is a render-time override from the
  // sidebar palette, not synced into state via an effect.
  const dialogOpen = open || pendingType !== null;
  const activeType = pendingType ?? selectedType;
  const activeProtocol = pendingProtocol ?? selectedProtocol;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next && pendingType) onPendingTypeHandled();
  }

  function clearType() {
    setSelectedType(null);
    setSelectedProtocol(null);
    if (pendingType) onPendingTypeHandled();
  }

  function pickType(type: ActionType, protocol: Protocol | null) {
    setSelectedType(type);
    setSelectedProtocol(protocol);
  }

  const Icon = action ? ACTION_ICONS[action.type] : ArrowDownUpIcon;

  function handleConfirm(next: AgentAction) {
    onChange(next);
    handleOpenChange(false);
  }

  function handleOpen() {
    setSelectedType(action?.type ?? null);
    setSelectedProtocol((action && "protocol" in action ? action.protocol : null));
    setOpen(true);
  }

  return (
    <>
      <Handle type="target" position={Position.Top} className="!bg-primary" />
      <div className="w-64 rounded-xl border border-border bg-card shadow-sm transition-colors hover:border-primary/50">
        <div className="drag-handle flex cursor-grab items-center justify-center rounded-t-xl border-b border-border/60 py-1 active:cursor-grabbing">
          <GripHorizontalIcon className="text-muted-foreground/50 size-3.5" />
        </div>
        <button
          type="button"
          onClick={handleOpen}
          className="nodrag w-full cursor-pointer p-3 text-left"
        >
          <div className="flex items-center gap-2">
            <span className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium">
              2
            </span>
            <Icon className="text-muted-foreground size-4 shrink-0" />
            <span className="flex-1 truncate text-sm font-medium">
              {action ? ACTION_LABELS[action.type] : "Take an action"}
            </span>
            <PencilIcon className="text-muted-foreground size-3.5 shrink-0" />
          </div>
          <p className="text-muted-foreground mt-1.5 text-xs">
            {action ? actionSummary(action) : "Click to configure"}
          </p>
          {action && (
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
              Take an action
              <Badge variant="outline" className="capitalize">
                {chain}
              </Badge>
            </DialogTitle>
          </DialogHeader>
          {!activeType && (
            <div className="flex flex-col gap-4">
              {protocols.map((protocol) => {
                const ProtocolIcon = PROTOCOL_ICONS[protocol.id];
                return (
                  <div key={protocol.id}>
                    <div className="mb-1.5 flex items-center gap-1.5">
                      <ProtocolIcon className="text-muted-foreground/70 size-3.5 shrink-0" />
                      <span className="text-xs font-medium">
                        {PROTOCOL_LABELS[protocol.id]}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      {(protocol.actions as ActionType[]).map((type) => {
                        const TypeIcon = ACTION_ICONS[type];
                        const live = isLiveProtocolAction(protocol.id, type);
                        return (
                          <button
                            key={`${protocol.id}-${type}`}
                            type="button"
                            disabled={!live}
                            onClick={() => pickType(type, protocol.id)}
                            className="border-border hover:bg-muted flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
                          >
                            <TypeIcon className="size-4" />
                            <span className="text-sm font-medium">{ACTION_LABELS[type]}</span>
                            {!live && (
                              <Badge variant="outline" className="text-[10px]">
                                Coming soon
                              </Badge>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              <div>
                <div className="mb-1.5 flex items-center gap-1.5">
                  <span className="text-xs font-medium">General</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(() => {
                    const TypeIcon = ACTION_ICONS.send;
                    const live = isLiveSendAction(chain);
                    return (
                      <button
                        type="button"
                        disabled={!live}
                        onClick={() => pickType("send", null)}
                        className="border-border hover:bg-muted flex flex-col items-start gap-2 rounded-lg border p-3 text-left transition-colors disabled:opacity-50 disabled:hover:bg-transparent"
                      >
                        <TypeIcon className="size-4" />
                        <span className="text-sm font-medium">{ACTION_LABELS.send}</span>
                        {!live && (
                          <Badge variant="outline" className="text-[10px]">
                            Coming soon
                          </Badge>
                        )}
                      </button>
                    );
                  })()}
                </div>
              </div>
            </div>
          )}
          {activeType === "send" && isLiveSendAction(chain) && (
            <SendActionForm
              initial={action?.type === "send" ? action : undefined}
              onConfirm={handleConfirm}
              onBack={clearType}
            />
          )}
          {activeType === "swap" && (
            <SwapActionForm
              initial={action?.type === "swap" ? action : undefined}
              chain={chain}
              protocol={activeProtocol ?? (chain !== "solana" ? "okx-dex" : "jupiter")}
              onConfirm={handleConfirm}
              onBack={clearType}
            />
          )}
          {activeType === "repay" && chain !== "solana" && (
            <RepayActionForm
              initial={action?.type === "repay" ? action : undefined}
              onConfirm={handleConfirm}
              onBack={clearType}
            />
          )}
          {activeType &&
            activeType !== "swap" &&
            !(activeType === "repay" && chain !== "solana") &&
            !(activeType === "send" && isLiveSendAction(chain)) && (
            <ComingSoonForm
              label={ACTION_LABELS[activeType]}
              protocolName={activeProtocol ? PROTOCOL_LABELS[activeProtocol] : undefined}
              onBack={clearType}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
