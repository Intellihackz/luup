import type { ComponentType } from "react";
import {
  ArrowDownUpIcon,
  HeartPulseIcon,
  LandmarkIcon,
  PercentIcon,
  PlusCircleIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  ShuffleIcon,
  TrendingUpIcon,
  WalletIcon,
  WavesIcon,
} from "lucide-react";

import type {
  ActionType,
  AgentAction,
  AgentCondition,
  ConditionType,
  Protocol,
} from "@luuup/chain-adapters";

import { fromBaseUnits } from "@/lib/tokens";

export const CONDITION_LABELS: Record<ConditionType, string> = {
  price: "Watch price",
  wallet_balance: "Watch wallet balance",
  health_ratio: "Watch health ratio",
  yield_rate: "Watch yield rate",
};

export const ACTION_LABELS: Record<ActionType, string> = {
  swap: "Swap",
  repay: "Repay loan",
  rotate_yield: "Rotate yield",
  top_up: "Top up position",
};

export const CONDITION_ICONS: Record<ConditionType, ComponentType<{ className?: string }>> = {
  price: TrendingUpIcon,
  wallet_balance: WalletIcon,
  health_ratio: HeartPulseIcon,
  yield_rate: PercentIcon,
};

export const ACTION_ICONS: Record<ActionType, ComponentType<{ className?: string }>> = {
  swap: ArrowDownUpIcon,
  repay: ShieldCheckIcon,
  rotate_yield: RefreshCwIcon,
  top_up: PlusCircleIcon,
};

export const LIVE_CONDITION_TYPES: ConditionType[] = ["price", "wallet_balance"];

// Actions aren't a flat, general-purpose list — each one runs against a
// specific DeFi protocol. Several protocols can offer the same action type
// (both Kamino and MarginFi offer repay; both Jupiter and Raydium offer
// swap), so this is a protocol -> supported-actions map, not a fixed
// one-protocol-per-action assignment. It's what groups the integrations
// sidebar and the action-node picker into per-protocol sections.
export interface ProtocolInfo {
  id: Protocol;
  name: string;
  description: string;
  actions: ActionType[];
}

export const PROTOCOLS: ProtocolInfo[] = [
  { id: "jupiter", name: "Jupiter", description: "Swap aggregator", actions: ["swap"] },
  { id: "raydium", name: "Raydium", description: "AMM & swap", actions: ["swap"] },
  {
    id: "kamino",
    name: "Kamino Finance",
    description: "Lending & yield vaults",
    actions: ["repay", "top_up", "rotate_yield"],
  },
  { id: "marginfi", name: "MarginFi", description: "Lending", actions: ["repay", "top_up"] },
];

export const PROTOCOL_LABELS: Record<Protocol, string> = {
  jupiter: "Jupiter",
  raydium: "Raydium",
  kamino: "Kamino Finance",
  marginfi: "MarginFi",
};

export const PROTOCOL_ICONS: Record<Protocol, ComponentType<{ className?: string }>> = {
  jupiter: ShuffleIcon,
  raydium: WavesIcon,
  kamino: LandmarkIcon,
  marginfi: ShieldCheckIcon,
};

// Liveness is per (protocol, action) pair, not per action type — Jupiter's
// swap is real, Raydium's isn't wired up yet, even though both are "swap".
const LIVE_PROTOCOL_ACTIONS = new Set<`${Protocol}:${ActionType}`>(["jupiter:swap"]);

export function isLiveProtocolAction(protocol: Protocol, type: ActionType): boolean {
  return LIVE_PROTOCOL_ACTIONS.has(`${protocol}:${type}`);
}

export function conditionSummary(condition: AgentCondition): string {
  switch (condition.type) {
    case "price":
      return `${condition.token.symbol} price ${condition.comparator} $${condition.thresholdUsd}`;
    case "wallet_balance":
      return `Wallet ${condition.token.symbol} balance ${condition.comparator} ${fromBaseUnits(condition.thresholdBaseUnits, condition.token.decimals)}`;
    case "health_ratio":
      return `${condition.protocol} health ratio ${condition.comparator} ${condition.threshold}`;
    case "yield_rate":
      return `${condition.protocol} ${condition.token.symbol} yield ${condition.comparator} ${condition.thresholdBps / 100}%`;
  }
}

// Execution is edge-triggered — an agent fires on the crossing, not on the
// state. "SOL price above $90" reads like a state you could be sitting in;
// "SOL price rises above $90" reads like the one moment that fires it. Used
// wherever the trigger-mode copy needs to describe what actually fires the
// agent (see flow-canvas.tsx's "When it triggers" panel).
function crossingVerb(comparator: AgentCondition["comparator"]): string {
  return comparator === "above" ? "rises above" : "drops below";
}

export function conditionEventSummary(condition: AgentCondition): string {
  switch (condition.type) {
    case "price":
      return `${condition.token.symbol} price ${crossingVerb(condition.comparator)} $${condition.thresholdUsd}`;
    case "wallet_balance":
      return `Wallet ${condition.token.symbol} balance ${crossingVerb(condition.comparator)} ${fromBaseUnits(condition.thresholdBaseUnits, condition.token.decimals)}`;
    case "health_ratio":
      return `${condition.protocol} health ratio ${crossingVerb(condition.comparator)} ${condition.threshold}`;
    case "yield_rate":
      return `${condition.protocol} ${condition.token.symbol} yield ${crossingVerb(condition.comparator)} ${condition.thresholdBps / 100}%`;
  }
}

export function actionSummary(action: AgentAction): string {
  switch (action.type) {
    case "swap":
      return `Swap ${fromBaseUnits(action.amountBaseUnits, action.fromToken.decimals)} ${action.fromToken.symbol} to ${action.toToken.symbol} via ${PROTOCOL_LABELS[action.protocol]}`;
    case "repay":
      return `Repay loan on ${PROTOCOL_LABELS[action.protocol]}`;
    case "rotate_yield":
      return `Rotate yield on ${PROTOCOL_LABELS[action.protocol]}`;
    case "top_up":
      return `Top up position on ${PROTOCOL_LABELS[action.protocol]}`;
  }
}
