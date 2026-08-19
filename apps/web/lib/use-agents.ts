"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { AgentAction, AgentCondition, Chain, TriggerMode } from "@luuup/chain-adapters";

import { useXLayerWallet } from "@/components/wallet/xlayer-wallet-provider";

export interface UiAgent {
  id: string;
  ownerWallet: string;
  chain: Chain;
  name: string;
  condition: AgentCondition;
  action: AgentAction;
  status: "active" | "paused" | "revoked";
  triggerMode: TriggerMode;
  sessionPubkey: string;
  lastCheckedAt: string | null;
  lastTriggeredAt: string | null;
  createdAt: string;
}

function mapAgentRow(row: Record<string, unknown>): UiAgent {
  return {
    id: row.id as string,
    ownerWallet: row.ownerWallet as string,
    chain: row.chain as Chain,
    name: row.name as string,
    condition: row.conditionParams as AgentCondition,
    action: row.actionParams as AgentAction,
    status: row.status as UiAgent["status"],
    triggerMode: row.triggerMode as TriggerMode,
    sessionPubkey: row.sessionPubkey as string,
    lastCheckedAt: row.lastCheckedAt as string | null,
    lastTriggeredAt: row.lastTriggeredAt as string | null,
    createdAt: row.createdAt as string,
  };
}

interface Result {
  ownersKey: string;
  agents: UiAgent[];
}

// An owner can have agents on either chain simultaneously (a connected
// Solana wallet and a connected X Layer wallet at once), so this fetches
// per connected owner address and merges — not scoped to a single chain.
export function useAgents() {
  const { publicKey } = useWallet();
  const xlayerWallet = useXLayerWallet();
  const owners = [publicKey?.toBase58(), xlayerWallet.address].filter(
    (o): o is string => !!o
  );
  const ownersKey = owners.join(",");

  const [result, setResult] = useState<Result | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    if (owners.length === 0) return;
    let cancelled = false;

    Promise.all(
      owners.map((owner) =>
        fetch(`/api/agents?ownerWallet=${owner}`)
          .then((res) => res.json())
          .then((data) => (data.agents ?? []) as Record<string, unknown>[])
      )
    ).then((rowsByOwner) => {
      if (cancelled) return;
      const agents = rowsByOwner
        .flat()
        .map(mapAgentRow)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      setResult({ ownersKey, agents });
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownersKey, refreshToken]);

  const current = result?.ownersKey === ownersKey ? result : null;
  const agents = current?.agents ?? [];
  const loading = owners.length > 0 && current === null;

  const refresh = useCallback(() => setRefreshToken((t) => t + 1), []);

  const setStatus = useCallback(async (id: string, status: UiAgent["status"]) => {
    const res = await fetch(`/api/agents/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) throw new Error("Failed to update agent status");
    const data = await res.json();
    setResult((prev) =>
      prev
        ? { ...prev, agents: prev.agents.map((a) => (a.id === id ? mapAgentRow(data.agent) : a)) }
        : prev
    );
  }, []);

  return { agents, loading, connected: owners.length > 0, refresh, setStatus };
}
