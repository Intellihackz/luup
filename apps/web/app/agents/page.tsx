"use client";

import Link from "next/link";
import { useWallet } from "@solana/wallet-adapter-react";
import { PlusIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useAgents } from "@/lib/use-agents";
import { AgentCard } from "@/components/agents-dashboard/agent-card";

export default function AgentsPage() {
  const { connected } = useWallet();
  const { agents, loading } = useAgents();

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="font-heading text-xl font-medium">Your agents</h1>
        <Button size="sm" nativeButton={false} render={<Link href="/agents/new" />}>
          <PlusIcon data-icon="inline-start" />
          New agent
        </Button>
      </div>

      {!connected && (
        <p className="text-muted-foreground rounded-lg border border-dashed border-border p-6 text-center text-sm">
          Connect your wallet to see the agents you&apos;ve deployed.
        </p>
      )}

      {connected && !loading && agents.length === 0 && (
        <p className="text-muted-foreground rounded-lg border border-dashed border-border p-6 text-center text-sm">
          No agents yet. Deploy one to get started.
        </p>
      )}

      {connected && agents.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2">
          {agents.map((agent) => (
            <AgentCard key={agent.id} agent={agent} />
          ))}
        </div>
      )}
    </div>
  );
}
