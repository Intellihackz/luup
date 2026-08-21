import { z } from "zod";

export const chainSchema = z.enum(["solana", "xlayer", "xlayer-mainnet"]);
export const comparatorOpSchema = z.enum(["above", "below"]);
export const protocolSchema = z.enum([
  "jupiter",
  "raydium",
  "kamino",
  "marginfi",
  "okx-dex",
  "aave",
]);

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
  walletAddress: z.string().min(1),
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

export const timeConditionSchema = z.object({
  type: z.literal("time"),
  scheduleType: z.enum(["at", "interval"]),
  atIso: z.string().datetime().nullable(),
  intervalSeconds: z.number().int().positive().nullable(),
});

export const agentConditionSchema = z.discriminatedUnion("type", [
  priceConditionSchema,
  walletBalanceConditionSchema,
  healthRatioConditionSchema,
  yieldRateConditionSchema,
  timeConditionSchema,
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
  asset: tokenRefSchema,
  amountBaseUnits: z.string().min(1).nullable(),
});

export const rotateYieldActionSchema = z.object({
  type: z.literal("rotate_yield"),
  protocol: protocolSchema,
});

export const topUpActionSchema = z.object({
  type: z.literal("top_up"),
  protocol: protocolSchema,
});

export const sendActionSchema = z.object({
  type: z.literal("send"),
  token: tokenRefSchema,
  toAddress: z.string().min(1),
  amountBaseUnits: z.string().min(1),
});

export const agentActionSchema = z.discriminatedUnion("type", [
  swapActionSchema,
  repayActionSchema,
  rotateYieldActionSchema,
  topUpActionSchema,
  sendActionSchema,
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
  // 32 bytes for an EVM (secp256k1) session key, 64 for a Solana ed25519
  // keypair (which embeds the public key alongside the secret key).
  sessionSecretKey: z.array(z.number().int().min(0).max(255)).min(32).max(64),
  allowedActions: z.number().int().min(0),
  expiry: z.string().datetime(),
  budgetBaseUnits: z.string().min(1),
  // Set only when this agent was created via the chat entry point — the
  // literal prompt that produced condition/action below, kept for
  // reference/debugging. Absent for the drag-and-drop builder.
  sourcePrompt: z.string().min(1).nullable().optional(),
});
