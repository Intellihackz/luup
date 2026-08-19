export type Chain = "solana";

export type TriggerMode = "once" | "repeat";

export type ComparatorOp = "above" | "below";

export type ConditionType = "price" | "wallet_balance" | "health_ratio" | "yield_rate";
export type ActionType = "swap" | "repay" | "rotate_yield" | "top_up";

// Actions aren't generic — each one runs against a specific DeFi protocol.
// Several protocols can offer the same action type (e.g. both Kamino and
// MarginFi offer repay), so protocol is a free choice on every action, not
// tied to the action type at the type level. See apps/web/lib/agent-ui.ts's
// PROTOCOLS for the UI-facing protocol -> supported-actions map used to
// group the integrations sidebar.
export type Protocol = "jupiter" | "raydium" | "kamino" | "marginfi";

export interface TokenRef {
  mint: string;
  symbol: string;
  decimals: number;
}

// Amounts are strings in base units (the smallest denomination for the token's
// decimals) everywhere at this boundary, to avoid float precision loss. Only
// UI display code parses these into human-readable decimals.

export interface PriceCondition {
  type: "price";
  token: TokenRef;
  comparator: ComparatorOp;
  thresholdUsd: string;
}

export interface WalletBalanceCondition {
  type: "wallet_balance";
  walletAddress: string;
  token: TokenRef;
  comparator: ComparatorOp;
  thresholdBaseUnits: string;
}

export interface HealthRatioCondition {
  type: "health_ratio";
  protocol: string;
  comparator: ComparatorOp;
  threshold: string;
}

export interface YieldRateCondition {
  type: "yield_rate";
  protocol: string;
  token: TokenRef;
  comparator: ComparatorOp;
  thresholdBps: number;
}

export type AgentCondition =
  | PriceCondition
  | WalletBalanceCondition
  | HealthRatioCondition
  | YieldRateCondition;

export interface SwapAction {
  type: "swap";
  protocol: Protocol;
  fromToken: TokenRef;
  toToken: TokenRef;
  amountBaseUnits: string;
  slippageBps: number;
}

export interface RepayAction {
  type: "repay";
  protocol: Protocol;
}

export interface RotateYieldAction {
  type: "rotate_yield";
  protocol: Protocol;
}

export interface TopUpAction {
  type: "top_up";
  protocol: Protocol;
}

export type AgentAction = SwapAction | RepayAction | RotateYieldAction | TopUpAction;

// Bitflags matching packages/program's constants.rs. Session.allowed_actions
// is scoped to exactly the one action an agent is configured with in v0.
export const ACTION_BITFLAGS: Record<ActionType, number> = {
  swap: 1,
  repay: 1 << 1,
  rotate_yield: 1 << 2,
  top_up: 1 << 3,
};

export interface ConditionCheckResult {
  met: boolean;
  observedValue: string;
  checkedAt: string;
}

export interface ExecutionContext {
  sessionPublicKey: string;
  sessionSecretKey: Uint8Array;
  /** Where a delegate-authorized action pulls funds from and sweeps proceeds back to. */
  ownerWalletAddress: string;
  rpcUrl: string;
  /** When true, build and quote the action but never submit a transaction. */
  dryRun?: boolean;
}

export interface ExecutionResult {
  success: boolean;
  txSignature: string | null;
  details: Record<string, unknown>;
}

export class ConditionNotSupportedError extends Error {
  constructor(public readonly conditionType: ConditionType) {
    super(`Condition type "${conditionType}" is not supported yet.`);
    this.name = "ConditionNotSupportedError";
  }
}

export class NotImplementedActionError extends Error {
  constructor(public readonly actionType: ActionType) {
    super(`Action type "${actionType}" is not implemented yet.`);
    this.name = "NotImplementedActionError";
  }
}
