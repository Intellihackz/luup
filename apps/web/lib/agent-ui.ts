import type { ComponentType } from "react";
import {
  ArrowDownUpIcon,
  ClockIcon,
  HeartPulseIcon,
  LandmarkIcon,
  PercentIcon,
  PlusCircleIcon,
  RefreshCwIcon,
  SendIcon,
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
  Chain,
  ConditionType,
  Protocol,
} from "@luuup/chain-adapters";

import { fromBaseUnits } from "@/lib/tokens";

export const CONDITION_LABELS: Record<ConditionType, string> = {
  price: "Watch price",
  wallet_balance: "Watch wallet balance",
  health_ratio: "Watch health ratio",
  yield_rate: "Watch yield rate",
  time: "Watch time",
};

export const ACTION_LABELS: Record<ActionType, string> = {
  swap: "Swap",
  repay: "Repay loan",
  rotate_yield: "Rotate yield",
  top_up: "Top up position",
  send: "Send",
};

export const CONDITION_ICONS: Record<ConditionType, ComponentType<{ className?: string }>> = {
  price: TrendingUpIcon,
  wallet_balance: WalletIcon,
  health_ratio: HeartPulseIcon,
  yield_rate: PercentIcon,
  time: ClockIcon,
};

export const ACTION_ICONS: Record<ActionType, ComponentType<{ className?: string }>> = {
  swap: ArrowDownUpIcon,
  repay: ShieldCheckIcon,
  rotate_yield: RefreshCwIcon,
  top_up: PlusCircleIcon,
  send: SendIcon,
};

// Which condition types are wired up to a real check is per-chain — X Layer
// implements health_ratio (real Aave read) that Solana doesn't, and vice
// versa neither implements yield_rate yet. "time" needs no chain data at
// all (pure clock math), so it's live everywhere.
const LIVE_CONDITION_TYPES_BY_CHAIN: Record<Chain, ConditionType[]> = {
  solana: ["price", "wallet_balance", "time"],
  xlayer: ["price", "health_ratio", "wallet_balance", "time"],
  "xlayer-mainnet": ["price", "health_ratio", "wallet_balance", "time"],
};

export function isLiveConditionType(chain: Chain, type: ConditionType): boolean {
  return LIVE_CONDITION_TYPES_BY_CHAIN[chain].includes(type);
}

// Actions aren't a flat, general-purpose list — each one runs against a
// specific DeFi protocol. Several protocols can offer the same action type
// (both Kamino and MarginFi offer repay; both Jupiter and Raydium offer
// swap), so this is a protocol -> supported-actions map, not a fixed
// one-protocol-per-action assignment. It's what groups the integrations
// sidebar and the action-node picker into per-protocol sections.
export interface ProtocolInfo {
  id: Protocol;
  chain: Chain;
  name: string;
  description: string;
  actions: ActionType[];
}

export const PROTOCOLS: ProtocolInfo[] = [
  { id: "jupiter", chain: "solana", name: "Jupiter", description: "Swap aggregator", actions: ["swap"] },
  { id: "raydium", chain: "solana", name: "Raydium", description: "AMM & swap", actions: ["swap"] },
  {
    id: "kamino",
    chain: "solana",
    name: "Kamino Finance",
    description: "Lending & yield vaults",
    actions: ["repay", "top_up", "rotate_yield"],
  },
  {
    id: "marginfi",
    chain: "solana",
    name: "MarginFi",
    description: "Lending",
    actions: ["repay", "top_up"],
  },
  {
    id: "okx-dex",
    chain: "xlayer",
    name: "OKX DEX",
    description: "Aggregator swap",
    actions: ["swap"],
  },
  { id: "aave", chain: "xlayer", name: "Aave", description: "Lending", actions: ["repay"] },
];

// "xlayer" and "xlayer-mainnet" are the same protocols at different
// networks (testnet vs. real execution), not different integrations.
function protocolChainKey(chain: Chain): Chain {
  return chain === "xlayer-mainnet" ? "xlayer" : chain;
}

export function protocolsForChain(chain: Chain): ProtocolInfo[] {
  const key = protocolChainKey(chain);
  return PROTOCOLS.filter((p) => p.chain === key);
}

export const PROTOCOL_LABELS: Record<Protocol, string> = {
  jupiter: "Jupiter",
  raydium: "Raydium",
  kamino: "Kamino Finance",
  marginfi: "MarginFi",
  "okx-dex": "OKX DEX",
  aave: "Aave",
};

export const PROTOCOL_ICONS: Record<Protocol, ComponentType<{ className?: string }>> = {
  jupiter: ShuffleIcon,
  raydium: WavesIcon,
  kamino: LandmarkIcon,
  marginfi: ShieldCheckIcon,
  "okx-dex": ShuffleIcon,
  aave: LandmarkIcon,
};

// Liveness is per (protocol, action) pair, not per action type — Jupiter's
// swap is real, Raydium's isn't wired up yet, even though both are "swap".
const LIVE_PROTOCOL_ACTIONS = new Set<`${Protocol}:${ActionType}`>([
  "jupiter:swap",
  "okx-dex:swap",
  "aave:repay",
]);

export function isLiveProtocolAction(protocol: Protocol, type: ActionType): boolean {
  return LIVE_PROTOCOL_ACTIONS.has(`${protocol}:${type}`);
}

// "send" has no protocol (see types.ts's SendAction) — it's a plain
// transfer that works anywhere the session model supports a real ERC20
// pull, i.e. both X Layer networks, not Solana yet.
export function isLiveSendAction(chain: Chain): boolean {
  return chain !== "solana";
}

function timeConditionText(condition: Extract<AgentCondition, { type: "time" }>): string {
  if (condition.scheduleType === "at") {
    return condition.atIso ? new Date(condition.atIso).toLocaleString() : "a set time";
  }
  const seconds = condition.intervalSeconds ?? 0;
  const minutes = Math.round(seconds / 60);
  return minutes >= 60 ? `${Math.round(minutes / 60)}h` : `${minutes}m`;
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
    case "time":
      return condition.scheduleType === "at"
        ? `At ${timeConditionText(condition)}`
        : `Every ${timeConditionText(condition)}`;
  }
}

// Execution is edge-triggered — an agent fires on the crossing, not on the
// state. "SOL price above $90" reads like a state you could be sitting in;
// "SOL price rises above $90" reads like the one moment that fires it. Used
// wherever the trigger-mode copy needs to describe what actually fires the
// agent (see flow-canvas.tsx's "When it triggers" panel).
function crossingVerb(comparator: "above" | "below"): string {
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
    // Phrased to read naturally inside both wrapper templates ("The first
    // time ..., then pauses." / "Every time ..."), not just one of them.
    case "time":
      return condition.scheduleType === "at"
        ? `it reaches ${timeConditionText(condition)}`
        : `${timeConditionText(condition)} passes`;
  }
}

export function actionSummary(action: AgentAction): string {
  switch (action.type) {
    case "swap":
      return `Swap ${fromBaseUnits(action.amountBaseUnits, action.fromToken.decimals)} ${action.fromToken.symbol} to ${action.toToken.symbol} via ${PROTOCOL_LABELS[action.protocol]}`;
    case "repay":
      return `Repay ${action.amountBaseUnits ? `${fromBaseUnits(action.amountBaseUnits, action.asset.decimals)} ${action.asset.symbol}` : `all outstanding ${action.asset.symbol}`} debt on ${PROTOCOL_LABELS[action.protocol]}`;
    case "send":
      return `Send ${fromBaseUnits(action.amountBaseUnits, action.token.decimals)} ${action.token.symbol} to ${action.toAddress.slice(0, 6)}...${action.toAddress.slice(-4)}`;
    case "rotate_yield":
      return `Rotate yield on ${PROTOCOL_LABELS[action.protocol]}`;
    case "top_up":
      return `Top up position on ${PROTOCOL_LABELS[action.protocol]}`;
  }
}
