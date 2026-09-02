"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { conditionEventSummary, conditionSummary, actionSummary } from "@/lib/agent-ui";
import { createSession as createXLayerSession } from "@/lib/xlayer/session";
import { fundableTokenForNetwork, sessionTokenAddressFor } from "@/lib/xlayer/tokens";
import { fromBaseUnits, toBaseUnits } from "@/lib/tokens";
import { cn } from "@/lib/utils";
import type {
  ActionType,
  AgentAction,
  AgentCondition,
  Chain,
  ConditionType,
  Protocol,
  TriggerMode,
  XLayerNetwork,
} from "@luuup/chain-adapters";
import { FlowEditor } from "@/components/agent-flow/canvas/flow-editor";
import {
  IntegrationsSidebar,
  type PaletteKind,
} from "@/components/agent-flow/canvas/integrations-sidebar";
import { AgentChat } from "@/components/agent-flow/agent-chat";
import { XLayerConnectButton } from "@/components/wallet/xlayer-connect-button";
import { useXLayerWallet } from "@/components/wallet/xlayer-wallet-provider";

const SESSION_EXPIRY_SECONDS = 7 * 24 * 60 * 60; // 7 days

function chainForNetwork(network: XLayerNetwork): Chain {
  return network === "mainnet" ? "xlayer-mainnet" : "xlayer";
}

// On mainnet the session's on-chain approval is always granted in exactly
// whatever token the action needs (real liquidity exists for any of them),
// so there's no decoupling — the budget IS the action's own token. On
// testnet only WETH has a real deployment, so anything else needs its
// allowance denominated in WETH instead, unrelated to the action's own
// amount — see lib/xlayer/tokens.ts's sessionTokenAddressFor.
function usesSessionTokenDirectly(network: XLayerNetwork, action: AgentAction | null): boolean {
  // send needs no DEX/lending liquidity, so it executes for real (and funds
  // directly in its own token) on both networks.
  if (action?.type === "send") return true;
  if (network === "mainnet") return action?.type === "swap" || action?.type === "repay";
  return action?.type === "swap" && action.fromToken.symbol === fundableTokenForNetwork("testnet").symbol;
}

function budgetToken(
  network: XLayerNetwork,
  action: AgentAction | null
): { symbol: string; decimals: number } | null {
  if (action?.type === "send") return action.token;
  if (action?.type === "swap") {
    return usesSessionTokenDirectly(network, action) ? action.fromToken : fundableTokenForNetwork(network);
  }
  if (action?.type === "repay") {
    return usesSessionTokenDirectly(network, action) ? action.asset : fundableTokenForNetwork(network);
  }
  return null;
}

// A manual budget input is only needed when the on-chain approval amount
// isn't already implied by the action itself: a "once" swap/repay/send
// funded directly in its own token spends exactly its own amount (repay
// only when it names a fixed amount, not "repay full debt" — that's never
// statically known). A repeating swap/send, or anything not funded
// directly, needs an explicit cap instead.
function needsBudgetInput(network: XLayerNetwork, action: AgentAction | null, triggerMode: TriggerMode): boolean {
  if (!usesSessionTokenDirectly(network, action)) return action?.type === "swap" || action?.type === "repay";
  if (action?.type === "swap" || action?.type === "send") return triggerMode === "repeat";
  if (action?.type === "repay") return action.amountBaseUnits === null;
  return false;
}

function computeBudgetBaseUnits(
  network: XLayerNetwork,
  action: AgentAction,
  triggerMode: TriggerMode,
  effectiveBudgetAmount: string
): string {
  const sessionDecimals = fundableTokenForNetwork(network).decimals;
  if (action.type === "send") {
    if (triggerMode === "once") return action.amountBaseUnits;
    return toBaseUnits(effectiveBudgetAmount, action.token.decimals);
  }
  if (action.type === "swap") {
    if (usesSessionTokenDirectly(network, action) && triggerMode === "once") return action.amountBaseUnits;
    return toBaseUnits(effectiveBudgetAmount, usesSessionTokenDirectly(network, action) ? action.fromToken.decimals : sessionDecimals);
  }
  if (action.type === "repay") {
    if (usesSessionTokenDirectly(network, action) && action.amountBaseUnits !== null) return action.amountBaseUnits;
    return toBaseUnits(effectiveBudgetAmount, usesSessionTokenDirectly(network, action) ? action.asset.decimals : sessionDecimals);
  }
  throw new Error(`Unsupported action type for deployment: ${action.type}`);
}

export function FlowCanvas() {
  const router = useRouter();
  const xlayerWallet = useXLayerWallet();

  const [network, setNetwork] = useState<XLayerNetwork>("mainnet");
  const chain = chainForNetwork(network);
  const [mode, setMode] = useState<"visual" | "chat">("visual");
  const [condition, setCondition] = useState<AgentCondition | null>(null);
  const [action, setAction] = useState<AgentAction | null>(null);
  const [triggerMode, setTriggerMode] = useState<TriggerMode>("once");
  const [name, setName] = useState("");
  // Only set when the current condition/action came from the chat parser —
  // logged alongside the agent for reference/debugging, cleared the moment
  // either gets touched through the visual builder instead.
  const [chatSourcePrompt, setChatSourcePrompt] = useState<string | null>(null);
  const [deploying, setDeploying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState<string | null>(null);
  const [pendingConditionType, setPendingConditionType] = useState<ConditionType | null>(null);
  const [pendingActionType, setPendingActionType] = useState<ActionType | null>(null);
  const [pendingActionProtocol, setPendingActionProtocol] = useState<Protocol | null>(null);
  const [budgetAmount, setBudgetAmount] = useState("");

  const connected = xlayerWallet.connected;
  const ownerAddress = xlayerWallet.address ?? "";

  // A time condition's schedule already implies which trigger mode makes
  // sense ("at" only ever fires once; "interval" is inherently repeating),
  // so picking one sets the other automatically instead of leaving it on
  // whatever default was there before.
  function handleConditionChange(next: AgentCondition) {
    setChatSourcePrompt(null);
    setCondition(next);
    if (next.type === "time") {
      setTriggerMode(next.scheduleType === "interval" ? "repeat" : "once");
    }
  }

  function handleActionChange(next: AgentAction) {
    setChatSourcePrompt(null);
    setAction(next);
  }

  function handleChatConfirm(
    result: { condition: AgentCondition; action: AgentAction; triggerMode: TriggerMode; name: string | null },
    sourcePrompt: string
  ) {
    setCondition(result.condition);
    setAction(result.action);
    setTriggerMode(result.triggerMode);
    if (result.name) setName(result.name);
    setChatSourcePrompt(sourcePrompt);
    setBudgetAmount("");
  }

  const budget = budgetToken(network, action);
  const defaultBudgetAmount =
    (action?.type === "swap" || action?.type === "send") &&
    triggerMode === "repeat" &&
    usesSessionTokenDirectly(network, action)
      ? (
          Number(
            fromBaseUnits(
              action.amountBaseUnits,
              action.type === "swap" ? action.fromToken.decimals : action.token.decimals
            )
          ) * 5
        ).toString()
      : "";
  const effectiveBudgetAmount = budgetAmount || defaultBudgetAmount;
  const showBudgetInput = needsBudgetInput(network, action, triggerMode);

  const canDeploy =
    connected &&
    condition &&
    action &&
    (action.type === "swap" || action.type === "repay" || action.type === "send") &&
    (!showBudgetInput || Number(effectiveBudgetAmount) > 0);

  function handleNetworkChange(next: XLayerNetwork) {
    setNetwork(next);
    setCondition(null);
    setAction(null);
    setBudgetAmount("");
  }

  function handleIntegrationDrop(kind: PaletteKind, type: string, protocol?: Protocol) {
    if (kind === "condition") setPendingConditionType(type as ConditionType);
    else {
      setPendingActionType(type as ActionType);
      setPendingActionProtocol(protocol ?? null);
    }
  }

  async function handleDeploy() {
    if (
      !ownerAddress ||
      !condition ||
      !action ||
      (action.type !== "swap" && action.type !== "repay" && action.type !== "send")
    ) {
      return;
    }
    const budgetBaseUnits = computeBudgetBaseUnits(network, action, triggerMode, effectiveBudgetAmount);
    setDeploying(true);
    setError(null);
    try {
      setStep(
        network === "mainnet"
          ? "Sending the on-chain approval + gas top-up on X Layer MAINNET — real funds (check your wallet)…"
          : "Sending the on-chain approval + gas top-up (check your wallet)…"
      );
      const session = await createXLayerSession({
        walletClient: await xlayerWallet.getWalletClient(network),
        network,
        tokenAddress: sessionTokenAddressFor(network, action),
        budgetBaseUnits,
        expirySeconds: SESSION_EXPIRY_SECONDS,
      });

      setStep("Saving your luuper…");
      const res = await fetch("/api/agents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ownerWallet: ownerAddress,
          chain,
          name: name.trim() || `${conditionSummary(condition)} → ${actionSummary(action)}`,
          condition,
          action,
          triggerMode,
          sessionPubkey: session.sessionPubkey,
          sessionSecretKey: session.sessionSecretKey,
          allowedActions: 1,
          expiry: session.expiry,
          budgetBaseUnits: session.budgetBaseUnits,
          sourcePrompt: chatSourcePrompt,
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
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-border bg-card flex shrink-0 items-center gap-3 border-b px-4 py-2.5">
        <span className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
          Deploying on
        </span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => handleNetworkChange("testnet")}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors",
              network === "testnet"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-muted"
            )}
          >
            <span className="size-1.5 rounded-full bg-current" />
            X Layer Testnet
          </button>
          <button
            type="button"
            onClick={() => handleNetworkChange("mainnet")}
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-medium transition-colors",
              network === "mainnet"
                ? "border-destructive bg-destructive text-white"
                : "border-border text-muted-foreground hover:bg-muted"
            )}
          >
            <span className="size-1.5 rounded-full bg-current" />
            X Layer Mainnet
          </button>
        </div>
        {network === "mainnet" && (
          <span className="text-destructive text-xs font-medium">
            Real funds. Real execution. Not dry-run.
          </span>
        )}
        <div className="ml-auto flex gap-1.5">
          <button
            type="button"
            onClick={() => setMode("visual")}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
              mode === "visual"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-muted"
            )}
          >
            Build visually
          </button>
          <button
            type="button"
            onClick={() => setMode("chat")}
            className={cn(
              "rounded-full border px-3 py-1 text-sm font-medium transition-colors",
              mode === "chat"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border text-muted-foreground hover:bg-muted"
            )}
          >
            Describe it
          </button>
        </div>
      </div>
      <div className="relative min-h-0 flex-1">
      {mode === "visual" ? (
        <>
          <div className="absolute inset-0">
            <FlowEditor
              chain={chain}
              condition={condition}
              onConditionChange={handleConditionChange}
              action={action}
              onActionChange={handleActionChange}
              defaultWalletAddress={ownerAddress}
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

          <IntegrationsSidebar chain={chain} onSelect={handleIntegrationDrop} />
        </>
      ) : (
        <div className="absolute inset-0 mr-80">
          <AgentChat ownerAddress={ownerAddress} onConfirm={handleChatConfirm} />
        </div>
      )}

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
          {showBudgetInput && budget && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="agent-budget">Spending budget ({budget.symbol})</Label>
              <Input
                id="agent-budget"
                inputMode="decimal"
                placeholder={defaultBudgetAmount || "e.g. 50"}
                value={budgetAmount}
                onChange={(e) => setBudgetAmount(e.target.value)}
              />
              <p className="text-muted-foreground text-xs">
                The most this luuper can ever spend across every run. It stays
                in your own wallet the whole time. The luuper only pulls one
                run&apos;s worth at a time, and revoking cuts it off
                instantly.
                {action &&
                  !usesSessionTokenDirectly(network, action) &&
                  ` Approved in ${fundableTokenForNetwork(network).symbol} since that's the only real X Layer testnet asset available right now, unrelated to the ${action.type === "swap" ? "swap amount" : "debt amount"} above, which the luuper reasons about separately.`}
              </p>
            </div>
          )}
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="agent-name">Luuper name (optional)</Label>
            <Input
              id="agent-name"
              placeholder="e.g. Sell SOL if it dips"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          {!connected && <XLayerConnectButton network={network} />}
          {connected && network === "testnet" && (
            <p className="text-muted-foreground text-xs">
              Deploying sends a real approval on X Layer testnet. The luuper
              itself only ever runs in dry-run mode against real X Layer
              mainnet data. See the luuper detail page for what that means.
            </p>
          )}
          {connected && network === "mainnet" && (
            <p className="text-destructive text-xs">
              Deploying sends a real approval on X Layer MAINNET, and the
              luuper will actually execute real transactions with real funds
              when its condition fires. Double-check the amounts above.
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
            {deploying ? "Deploying…" : "Deploy luuper"}
          </Button>
        </div>
      </div>
      </div>
    </div>
  );
}
