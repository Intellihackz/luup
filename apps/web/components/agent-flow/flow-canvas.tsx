"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAnchorWallet, useWallet } from "@solana/wallet-adapter-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { conditionEventSummary, conditionSummary, actionSummary } from "@/lib/agent-ui";
import { createSession } from "@/lib/solana/session";
import { fromBaseUnits, toBaseUnits } from "@/lib/tokens";
import { cn } from "@/lib/utils";
import type {
  ActionType,
  AgentAction,
  AgentCondition,
  ConditionType,
  Protocol,
  TriggerMode,
} from "@luuup/chain-adapters";
import { FlowEditor } from "@/components/agent-flow/canvas/flow-editor";
import {
  IntegrationsSidebar,
  type PaletteKind,
} from "@/components/agent-flow/canvas/integrations-sidebar";

const SESSION_EXPIRY_SECONDS = 7 * 24 * 60 * 60; // 7 days

export function FlowCanvas() {
  const router = useRouter();
  const { publicKey, connected } = useWallet();
  const anchorWallet = useAnchorWallet();

  const [condition, setCondition] = useState<AgentCondition | null>(null);
  const [action, setAction] = useState<AgentAction | null>(null);
  const [triggerMode, setTriggerMode] = useState<TriggerMode>("once");
  const [name, setName] = useState("");
  const [deploying, setDeploying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [pendingConditionType, setPendingConditionType] = useState<ConditionType | null>(null);
  const [pendingActionType, setPendingActionType] = useState<ActionType | null>(null);
  const [pendingActionProtocol, setPendingActionProtocol] = useState<Protocol | null>(null);
  const [budgetSol, setBudgetSol] = useState("");

  // "once" mode only ever spends the swap amount once, so the budget is
  // just that amount — no separate input needed. "repeat" mode can fire
  // many times, so the user picks a total spending cap up front; default it
  // to 5x one swap's worth until they type their own.
  const defaultBudgetSol =
    action?.type === "swap"
      ? (Number(fromBaseUnits(action.amountBaseUnits, action.fromToken.decimals)) * 5).toString()
      : "";
  const effectiveBudgetSol = budgetSol || defaultBudgetSol;

  const canDeploy =
    connected &&
    condition &&
    action &&
    action.type === "swap" &&
    (triggerMode === "once" || Number(effectiveBudgetSol) > 0);

  function handleIntegrationDrop(kind: PaletteKind, type: string, protocol?: Protocol) {
    if (kind === "condition") setPendingConditionType(type as ConditionType);
    else {
      setPendingActionType(type as ActionType);
      setPendingActionProtocol(protocol ?? null);
    }
  }

  async function handleDeploy() {
    if (!publicKey || !anchorWallet || !condition || !action || action.type !== "swap") {
      return;
    }
    const budgetLamports =
      triggerMode === "once" ? action.amountBaseUnits : toBaseUnits(effectiveBudgetSol, 9);
    setDeploying(true);
    setError(null);
    try {
      setStep("Sending the on-chain session transaction (check your wallet)…");
      const session = await createSession({
        wallet: anchorWallet,
        actionType: action.type,
        budgetLamports,
        expirySeconds: SESSION_EXPIRY_SECONDS,
      });

      setStep("Saving your agent…");
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerWallet: publicKey.toBase58(),
          chain: "solana",
          name: name.trim() || `${conditionSummary(condition)} → ${actionSummary(action)}`,
          condition,
          action,
          triggerMode,
          sessionPubkey: session.sessionPubkey,
          sessionSecretKey: session.sessionSecretKey,
          allowedActions: 1, // swap
          expiry: session.expiry,
          budgetBaseUnits: session.budgetLamports,
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error ?? "Failed to save the agent");
      }

      router.push("/agents");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setDeploying(false);
      setStep(null);
    }
  }

  return (
    <div className="relative min-h-0 flex-1">
      <div className="absolute inset-0">
        <FlowEditor
          condition={condition}
          onConditionChange={setCondition}
          action={action}
          onActionChange={setAction}
          defaultWalletAddress={publicKey?.toBase58() ?? ""}
          pendingConditionType={pendingConditionType}
          pendingActionType={pendingActionType}
          pendingActionProtocol={pendingActionProtocol}
          onPendingConditionHandled={() => setPendingConditionType(null)}
          onPendingActionHandled={() => {
            setPendingActionType(null);
            setPendingActionProtocol(null);
          }}
          onIntegrationDrop={handleIntegrationDrop}
        />
      </div>

      <IntegrationsSidebar onSelect={handleIntegrationDrop} />

      <div className="bg-card ring-1 ring-foreground/10 absolute top-3 right-3 bottom-3 z-10 flex w-80 flex-col gap-6 overflow-y-auto rounded-xl p-4 shadow-sm">
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label>When it triggers</Label>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setTriggerMode("once")}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  triggerMode === "once"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-muted"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">Once</p>
                  <Badge variant="outline" className="text-[10px]">
                    Fires 1 time
                  </Badge>
                </div>
                <p className="text-muted-foreground mt-1 text-xs">
                  {condition
                    ? `The first time ${conditionEventSummary(condition)}, then pauses.`
                    : "The first time it happens, then pauses."}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setTriggerMode("repeat")}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  triggerMode === "repeat"
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-muted"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-medium">Repeat</p>
                  <Badge variant="outline" className="text-[10px]">
                    Fires every time
                  </Badge>
                </div>
                <p className="text-muted-foreground mt-1 text-xs">
                  {condition
                    ? `Every time ${conditionEventSummary(condition)}.`
                    : "Every time it happens again — not while it just stays that way."}
                </p>
              </button>
            </div>
          </div>
          {triggerMode === "repeat" && action?.type === "swap" && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="agent-budget">Spending budget (SOL)</Label>
              <Input
                id="agent-budget"
                inputMode="decimal"
                placeholder={defaultBudgetSol}
                value={budgetSol}
                onChange={(e) => setBudgetSol(e.target.value)}
              />
              <p className="text-muted-foreground text-xs">
                The most this agent can ever spend across every run. It stays
                wrapped in your own wallet the whole time — the agent only
                pulls one swap&apos;s worth at a time, and revoking cuts it
                off instantly.
              </p>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="agent-name">Agent name (optional)</Label>
            <Input
              id="agent-name"
              placeholder="e.g. Sell SOL if it dips"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {!connected && (
            <p className="text-muted-foreground text-xs">
              Connect your wallet to deploy this agent.
            </p>
          )}
          {connected && (
            <p className="text-muted-foreground text-xs">
              Deploying sends a real transaction on Solana devnet. Switch your
              wallet&apos;s network to Devnet first.
            </p>
          )}
          {step && <p className="text-muted-foreground text-xs">{step}</p>}
          {error && <p className="text-destructive text-xs">{error}</p>}
          <Button
            type="button"
            disabled={!canDeploy || deploying}
            onClick={handleDeploy}
            className="self-start"
          >
            {deploying ? "Deploying…" : "Deploy agent"}
          </Button>
        </div>
      </div>
    </div>
  );
}
