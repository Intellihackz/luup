// "xlayer" = X Layer testnet (session setup is real on-chain, but execution
// stays dry-run — there's no real liquidity to execute against there).
// "xlayer-mainnet" = X Layer mainnet, real money, real execution.
export type Chain = "solana" | "xlayer" | "xlayer-mainnet";

export type TriggerMode = "once" | "repeat";

export type ComparatorOp = "above" | "below";

export type ConditionType = "price" | "wallet_balance" | "health_ratio" | "yield_rate" | "time";
export type ActionType = "swap" | "repay" | "rotate_yield" | "top_up" | "send";

// Actions aren't generic — each one runs against a specific DeFi protocol.
// Several protocols can offer the same action type (e.g. both Kamino and
// MarginFi offer repay), so protocol is a free choice on every action, not
// tied to the action type at the type level. See apps/web/lib/agent-ui.ts's
// PROTOCOLS for the UI-facing protocol -> supported-actions map used to
// group the integrations sidebar.
export type Protocol = "jupiter" | "raydium" | "kamino" | "marginfi" | "okx-dex" | "aave";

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
  walletAddress: string;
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

// Local, no external data source — met is computed purely from the clock
// plus the agent's own lastCheckedAt/lastTriggeredAt (see ConditionContext).
// "at" fires once when now >= atIso (pair with triggerMode "once"). "interval"
// fires every intervalSeconds since the last actual trigger (pair with
// triggerMode "repeat" — it naturally produces the not-met -> met edge
// repeat mode needs: met stays true from intervalSeconds elapsed until the
// next execution resets lastTriggeredAt).
export interface TimeCondition {
  type: "time";
  scheduleType: "at" | "interval";
  atIso: string | null;
  intervalSeconds: number | null;
}

export type AgentCondition =
  | PriceCondition
  | WalletBalanceCondition
  | HealthRatioCondition
  | YieldRateCondition
  | TimeCondition;

/** Per-agent bookkeeping a condition check may need beyond its own params (currently just TimeCondition's "interval" mode). */
export interface ConditionContext {
  lastCheckedAt: string | null;
  lastTriggeredAt: string | null;
}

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
  asset: TokenRef;
  /** null repays the full outstanding debt at execution time. */
  amountBaseUnits: string | null;
}

export interface RotateYieldAction {
  type: "rotate_yield";
  protocol: Protocol;
}

export interface TopUpAction {
  type: "top_up";
  protocol: Protocol;
}

// Plain transfer, no protocol — pulls from the owner via the session's
// existing allowance and sends straight to toAddress. No DEX/lending
// dependency, so unlike swap/repay this can execute for real on X Layer
// testnet too, not just mainnet.
export interface SendAction {
  type: "send";
  token: TokenRef;
  toAddress: string;
  amountBaseUnits: string;
}

export type AgentAction = SwapAction | RepayAction | RotateYieldAction | TopUpAction | SendAction;

// Bitflags matching packages/program's constants.rs. Session.allowed_actions
// is scoped to exactly the one action an agent is configured with in v0.
export const ACTION_BITFLAGS: Record<ActionType, number> = {
  swap: 1,
  repay: 1 << 1,
  rotate_yield: 1 << 2,
  top_up: 1 << 3,
  send: 1 << 4,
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
