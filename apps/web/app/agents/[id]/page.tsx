import Link from "next/link";
import { notFound } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { ArrowLeftIcon } from "lucide-react";

import { agents, executions, getDb } from "@luuup/db";
import type { AgentAction, AgentCondition } from "@luuup/chain-adapters";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { actionSummary, conditionSummary } from "@/lib/agent-ui";
import { ExecutionRow } from "@/components/agents-dashboard/execution-row";

function formatDate(value: Date | string | null) {
  return value ? new Date(value).toLocaleString() : "Never";
}

export default async function AgentDetailPage(props: PageProps<"/agents/[id]">) {
  const { id } = await props.params;
  const db = getDb();

  const [agent] = await db.select().from(agents).where(eq(agents.id, id));
  if (!agent) notFound();

  const executionRows = await db
    .select()
    .from(executions)
    .where(eq(executions.agentId, id))
    .orderBy(desc(executions.executedAt));

  const condition = agent.conditionParams as AgentCondition;
  const action = agent.actionParams as AgentAction;

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8">
      <Button
        variant="ghost"
        size="sm"
        nativeButton={false}
        render={<Link href="/agents" />}
        className="self-start"
      >
        <ArrowLeftIcon data-icon="inline-start" />
        Back to luupers
      </Button>

      <div className="flex items-start justify-between gap-2">
        <div>
          <h1 className="font-heading text-xl font-medium">{agent.name}</h1>
          <p className="text-muted-foreground text-sm">
            {conditionSummary(condition)} → {actionSummary(action)}
          </p>
        </div>
        <Badge variant={agent.status === "active" ? "default" : "secondary"} className="capitalize">
          {agent.status}
        </Badge>
      </div>

      <Card className="grid grid-cols-2 gap-4 p-4 text-sm sm:grid-cols-5">
        <div>
          <p className="text-muted-foreground text-xs">Chain</p>
          <p className="capitalize">{agent.chain}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Trigger mode</p>
          <p>{agent.triggerMode === "once" ? "Runs once" : "Repeats"}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Created</p>
          <p>{formatDate(agent.createdAt)}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Last checked</p>
          <p>{formatDate(agent.lastCheckedAt)}</p>
        </div>
        <div>
          <p className="text-muted-foreground text-xs">Last triggered</p>
          <p>{formatDate(agent.lastTriggeredAt)}</p>
        </div>
      </Card>

      <div className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">
          Execution log{" "}
          <span className="text-muted-foreground font-normal">
            ({executionRows.length})
          </span>
        </h2>

        {executionRows.length === 0 && (
          <p className="text-muted-foreground rounded-lg border border-dashed border-border p-6 text-center text-sm">
            No executions yet. The keeper checks this luuper&apos;s condition on
            every poll tick and logs a row here each time it triggers.
          </p>
        )}

        <div className="flex flex-col gap-2">
          {executionRows.map((row) => (
            <ExecutionRow key={row.id} execution={row} chain={agent.chain} />
          ))}
        </div>
      </div>
    </div>
  );
}
