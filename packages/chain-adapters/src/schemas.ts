import { z } from "zod";

export const chainSchema = z.enum(["solana"]);
export const comparatorOpSchema = z.enum(["above", "below"]);
export const protocolSchema = z.enum(["jupiter", "raydium", "kamino", "marginfi"]);

export const tokenRefSchema = z.object({
  mint: z.string().min(1),
  symbol: z.string().min(1),
  decimals: z.number().int().min(0).max(18),
});

export const priceConditionSchema = z.object({
  type: z.literal("price"),
  token: tokenRefSchema,
  comparator: comparatorOpSchema,
  thresholdUsd: z.string().min(1),
});

export const walletBalanceConditionSchema = z.object({
  type: z.literal("wallet_balance"),
  walletAddress: z.string().min(1),
  token: tokenRefSchema,
  comparator: comparatorOpSchema,
  thresholdBaseUnits: z.string().min(1),
});

export const healthRatioConditionSchema = z.object({
  type: z.literal("health_ratio"),
  protocol: z.string().min(1),
  comparator: comparatorOpSchema,
  threshold: z.string().min(1),
});

export const yieldRateConditionSchema = z.object({
  type: z.literal("yield_rate"),
  protocol: z.string().min(1),
  token: tokenRefSchema,
  comparator: comparatorOpSchema,
  thresholdBps: z.number().int().min(0),
});

export const agentConditionSchema = z.discriminatedUnion("type", [
  priceConditionSchema,
  walletBalanceConditionSchema,
  healthRatioConditionSchema,
  yieldRateConditionSchema,
]);

export const swapActionSchema = z.object({
  type: z.literal("swap"),
  protocol: protocolSchema,
  fromToken: tokenRefSchema,
  toToken: tokenRefSchema,
  amountBaseUnits: z.string().min(1),
  slippageBps: z.number().int().min(0).max(10_000),
});

export const repayActionSchema = z.object({
  type: z.literal("repay"),
  protocol: protocolSchema,
});

export const rotateYieldActionSchema = z.object({
  type: z.literal("rotate_yield"),
  protocol: protocolSchema,
});

export const topUpActionSchema = z.object({
  type: z.literal("top_up"),
  protocol: protocolSchema,
});

export const agentActionSchema = z.discriminatedUnion("type", [
  swapActionSchema,
  repayActionSchema,
  rotateYieldActionSchema,
  topUpActionSchema,
]);

export const triggerModeSchema = z.enum(["once", "repeat"]);

export const createAgentRequestSchema = z.object({
  ownerWallet: z.string().min(1),
  chain: chainSchema,
  name: z.string().min(1).max(200),
  condition: agentConditionSchema,
  action: agentActionSchema,
  triggerMode: triggerModeSchema,
  sessionPubkey: z.string().min(1),
  sessionSecretKey: z.array(z.number().int().min(0).max(255)).length(64),
  allowedActions: z.number().int().min(0),
  expiry: z.string().datetime(),
  budgetBaseUnits: z.string().min(1),
});
