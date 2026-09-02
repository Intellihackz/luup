"use client";

import { GripVerticalIcon } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import {
  ACTION_ICONS,
  ACTION_LABELS,
  CONDITION_ICONS,
  CONDITION_LABELS,
  PROTOCOL_ICONS,
  PROTOCOL_LABELS,
  isLiveConditionType,
  isLiveProtocolAction,
  isLiveSendAction,
  protocolsForChain,
} from "@/lib/agent-ui";
import type { ActionType, Chain, ConditionType, Protocol } from "@luuup/chain-adapters";

export type PaletteKind = "condition" | "action";

export const PALETTE_DRAG_MIME = "application/luuprs-integration";

interface PaletteItemProps {
  kind: PaletteKind;
  type: ConditionType | ActionType;
  protocol?: Protocol;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
  live: boolean;
  onSelect: (kind: PaletteKind, type: string, protocol?: Protocol) => void;
}

function PaletteItem({ kind, type, protocol, label, Icon, live, onSelect }: PaletteItemProps) {
  return (
    <div
      role="button"
      tabIndex={live ? 0 : -1}
      draggable={live}
      onDragStart={(e) => {
        if (!live) return;
        e.dataTransfer.setData(PALETTE_DRAG_MIME, JSON.stringify({ kind, type, protocol }));
        e.dataTransfer.effectAllowed = "copy";
      }}
      onClick={() => live && onSelect(kind, type, protocol)}
      onKeyDown={(e) => {
        if (live && (e.key === "Enter" || e.key === " ")) onSelect(kind, type, protocol);
      }}
      className="border-border bg-card group/item flex items-center gap-2 rounded-lg border p-2.5 text-left transition-colors disabled:opacity-50 not-disabled:hover:border-primary/50 not-disabled:hover:bg-muted disabled:cursor-not-allowed data-disabled:opacity-50"
      data-disabled={!live || undefined}
      aria-disabled={!live}
    >
      <GripVerticalIcon className="text-muted-foreground/40 size-3.5 shrink-0 group-data-disabled/item:opacity-0 not-data-disabled:group-hover/item:opacity-100 opacity-0 transition-opacity" />
      <Icon className="text-muted-foreground size-4 shrink-0" />
      <span className="flex-1 truncate text-sm">{label}</span>
      {!live && (
        <Badge variant="outline" className="shrink-0 text-[10px]">
          Soon
        </Badge>
      )}
    </div>
  );
}

interface IntegrationsSidebarProps {
  chain: Chain;
  onSelect: (kind: PaletteKind, type: string, protocol?: Protocol) => void;
}

export function IntegrationsSidebar({ chain, onSelect }: IntegrationsSidebarProps) {
  const protocols = protocolsForChain(chain);
  return (
    <aside className="bg-card ring-1 ring-foreground/10 absolute top-3 left-3 bottom-3 z-10 flex w-64 flex-col gap-6 overflow-y-auto rounded-xl p-4 shadow-sm">
      <div>
        <h2 className="text-muted-foreground mb-2 px-0.5 text-xs font-medium tracking-wide uppercase">
          Triggers
        </h2>
        <div className="flex flex-col gap-1.5">
          {(Object.keys(CONDITION_LABELS) as ConditionType[]).map((type) => (
            <PaletteItem
              key={type}
              kind="condition"
              type={type}
              label={CONDITION_LABELS[type]}
              Icon={CONDITION_ICONS[type]}
              live={isLiveConditionType(chain, type)}
              onSelect={onSelect}
            />
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-muted-foreground mb-2 px-0.5 text-xs font-medium tracking-wide uppercase">
          Actions
        </h2>
        <div className="flex flex-col gap-4">
          {protocols.map((protocol) => {
            const ProtocolIcon = PROTOCOL_ICONS[protocol.id];
            return (
              <div key={protocol.id}>
                <div className="mb-1.5 flex items-center gap-1.5 px-0.5">
                  <ProtocolIcon className="text-muted-foreground/70 size-3.5 shrink-0" />
                  <span className="text-xs font-medium">{PROTOCOL_LABELS[protocol.id]}</span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {(protocol.actions as ActionType[]).map((type) => (
                    <PaletteItem
                      key={`${protocol.id}-${type}`}
                      kind="action"
                      type={type}
                      protocol={protocol.id}
                      label={ACTION_LABELS[type]}
                      Icon={ACTION_ICONS[type]}
                      live={isLiveProtocolAction(protocol.id, type)}
                      onSelect={onSelect}
                    />
                  ))}
                </div>
              </div>
            );
          })}
          <div>
            <div className="mb-1.5 flex items-center gap-1.5 px-0.5">
              <span className="text-xs font-medium">General</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <PaletteItem
                kind="action"
                type="send"
                label={ACTION_LABELS.send}
                Icon={ACTION_ICONS.send}
                live={isLiveSendAction(chain)}
                onSelect={onSelect}
              />
            </div>
          </div>
        </div>
      </div>

      <p className="text-muted-foreground mt-auto px-0.5 text-xs">
        Drag a trigger or action onto the canvas, or click to configure it directly.
      </p>
    </aside>
  );
}
