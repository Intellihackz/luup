"use client";

import { useCallback, useEffect, useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import type { AgentAction, AgentCondition, Chain, TriggerMode } from "@luuup/chain-adapters";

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
  owner: string;
  agents: UiAgent[];
}

export function useAgents() {
  const { publicKey } = useWallet();
  const owner = publicKey?.toBase58() ?? null;

  const [result, setResult] = useState<Result | null>(null);
  const [refreshToken, setRefreshToken] = useState(0);

  useEffect(() => {
    if (!owner) return;
    let cancelled = false;

    fetch(`/api/agents?ownerWallet=${owner}`)
      .then((res) => res.json())
      .then((data) => {
        if (cancelled) return;
        const rows = (data.agents ?? []) as Record<string, unknown>[];
        setResult({ owner, agents: rows.map(mapAgentRow) });
      });

    return () => {
      cancelled = true;
    };
  }, [owner, refreshToken]);

  const current = result?.owner === owner ? result : null;
  const agents = current?.agents ?? [];
  const loading = owner !== null && current === null;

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

  return { agents, loading, refresh, setStatus };
}
