"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDownUpIcon, ClockIcon, ScrollTextIcon, TrendingUpIcon, WalletIcon } from "lucide-react";
import { useAnchorWallet } from "@solana/wallet-adapter-react";

import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useAgents, type UiAgent } from "@/lib/use-agents";
import { actionSummary, conditionSummary } from "@/lib/agent-ui";
import { closeSession, revokeSession } from "@/lib/solana/session";

const CONDITION_ICONS = {
  price: TrendingUpIcon,
  wallet_balance: WalletIcon,
  health_ratio: TrendingUpIcon,
  yield_rate: TrendingUpIcon,
} as const;

const STATUS_LABEL: Record<UiAgent["status"], string> = {
  active: "Active",
  paused: "Paused",
  revoked: "Revoked",
};

function formatRelative(iso: string | null) {
  if (!iso) return "Never";
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function AgentCard({ agent }: { agent: UiAgent }) {
  const { setStatus } = useAgents();
  const anchorWallet = useAnchorWallet();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rentReclaimed, setRentReclaimed] = useState(false);
  const Icon = CONDITION_ICONS[agent.condition.type];

  async function togglePause() {
    setBusy(true);
    setError(null);
    try {
      await setStatus(agent.id, agent.status === "active" ? "paused" : "active");
    } catch {
      setError("Failed to update agent");
    } finally {
      setBusy(false);
    }
  }

  async function revoke() {
    if (!anchorWallet) return;
    setBusy(true);
    setError(null);
    try {
      await revokeSession({ wallet: anchorWallet, sessionPubkey: agent.sessionPubkey });
      await setStatus(agent.id, "revoked");
    } catch {
      setError("Failed to revoke on-chain session");
    } finally {
      setBusy(false);
    }
  }

  async function reclaimRent() {
    if (!anchorWallet) return;
    setBusy(true);
    setError(null);
    try {
      await closeSession({ wallet: anchorWallet, sessionPubkey: agent.sessionPubkey });
      setRentReclaimed(true);
    } catch {
      setError("Failed to reclaim session rent");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="bg-primary/10 flex size-8 items-center justify-center rounded-full">
            <Icon className="size-4" />
          </span>
          <div>
            <p className="text-sm font-medium">{agent.name}</p>
            <div className="mt-0.5 flex gap-1">
              <Badge variant="outline" className="text-[10px] capitalize">
                {agent.chain}
              </Badge>
              <Badge variant="outline" className="text-[10px]">
                {agent.triggerMode === "once" ? "Runs once" : "Repeats"}
              </Badge>
            </div>
          </div>
        </div>
        <Badge variant={agent.status === "active" ? "default" : "secondary"}>
          {STATUS_LABEL[agent.status]}
        </Badge>
      </div>

      <div className="flex flex-col gap-1 text-sm">
        <p className="text-muted-foreground">
          <span className="text-foreground font-medium">Watches:</span>{" "}
          {conditionSummary(agent.condition)}
        </p>
        <p className="text-muted-foreground flex items-center gap-1">
          <ArrowDownUpIcon className="size-3" />
          {actionSummary(agent.action)}
        </p>
      </div>

      <div className="text-muted-foreground flex items-center gap-1 text-xs">
        <ClockIcon className="size-3" />
        Last triggered {formatRelative(agent.lastTriggeredAt)}
      </div>

      {error && <p className="text-destructive text-xs">{error}</p>}

      <div className="flex gap-2 border-t border-border pt-3">
        <Button
          size="sm"
          variant="outline"
          nativeButton={false}
          render={<Link href={`/agents/${agent.id}`} />}
        >
          <ScrollTextIcon data-icon="inline-start" />
          View log
        </Button>
        {agent.status !== "revoked" && (
          <>
            <Button size="sm" variant="outline" disabled={busy} onClick={togglePause}>
              {agent.status === "active" ? "Pause" : "Resume"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy || !anchorWallet}
              className="text-destructive hover:text-destructive"
              onClick={revoke}
            >
              Revoke
            </Button>
          </>
        )}
        {agent.status === "revoked" && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy || !anchorWallet || rentReclaimed}
            onClick={reclaimRent}
          >
            {rentReclaimed ? "Rent reclaimed" : "Reclaim rent"}
          </Button>
        )}
      </div>
    </Card>
  );
}
