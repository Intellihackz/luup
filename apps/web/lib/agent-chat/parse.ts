import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

import { agentActionSchema, agentConditionSchema } from "@luuup/chain-adapters";
import type { AgentAction, AgentCondition, TriggerMode } from "@luuup/chain-adapters";
import { findToken } from "@/lib/xlayer/tokens";
import { toBaseUnits } from "@/lib/tokens";
import { actionSummary, conditionSummary } from "@/lib/agent-ui";

// Bring-your-own-key: this runs entirely in the browser (dangerouslyAllowBrowser)
// against the user's own Anthropic API key, which never touches our server —
// it's typed into the browser, kept in localStorage, and sent straight from
// there to Anthropic. Same reason there's no server-side ANTHROPIC_API_KEY:
// nobody's bill but the user's own.

// Only what's actually live for X Layer today (see lib/agent-ui.ts's
// LIVE_CONDITION_TYPES_BY_CHAIN / LIVE_PROTOCOL_ACTIONS) — the chat parser
// stays scoped to the same real surface as the drag-and-drop builder, minus
// wallet_balance (not part of the hackathon's two trigger/action pairing).
const TOKEN_SYMBOLS = ["OKB", "WETH", "WOKB", "USDT", "USDG"] as const;
const ADDRESS_RE = /^0x[a-fA-F0-9]{40}$/;

const chatConditionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("price"),
    tokenSymbol: z.enum(TOKEN_SYMBOLS),
    comparator: z.enum(["above", "below"]),
    thresholdUsd: z.string().describe('USD price threshold, digits only, e.g. "4200"'),
  }),
  z.object({
    type: z.literal("health_ratio"),
    walletAddress: z
      .string()
      .nullable()
      .describe("An explicit 0x wallet address if the user named one; null to use their own connected wallet"),
    comparator: z.enum(["above", "below"]),
    threshold: z.string().describe('Health ratio threshold, e.g. "1.3"'),
  }),
  z.object({
    type: z.literal("time"),
    scheduleType: z.enum(["at", "interval"]),
    atIso: z.string().nullable().describe("ISO 8601 datetime for a one-time trigger"),
    intervalSeconds: z.number().int().positive().nullable().describe("Repeat interval in seconds"),
  }),
]);

const chatActionSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("swap"),
    fromTokenSymbol: z.enum(TOKEN_SYMBOLS),
    toTokenSymbol: z.enum(TOKEN_SYMBOLS),
    amount: z.string().describe('Human decimal amount in fromToken units, e.g. "0.5"'),
  }),
  z.object({
    type: z.literal("repay"),
    assetSymbol: z.enum(TOKEN_SYMBOLS),
    amount: z.string().nullable().describe("Human decimal amount, or null to repay the full outstanding debt"),
  }),
  z.object({
    type: z.literal("send"),
    tokenSymbol: z.enum(TOKEN_SYMBOLS),
    toAddress: z.string().describe("Destination 0x address — must be explicitly stated by the user"),
    amount: z.string().describe("Human decimal amount"),
  }),
]);

const chatParseSchema = z.object({
  status: z.enum(["parsed", "clarify"]),
  clarifyingQuestion: z
    .string()
    .nullable()
    .describe('One targeted follow-up question. Required when status is "clarify", null otherwise.'),
  name: z.string().nullable().describe('Short human name for the agent, e.g. "Sell ETH above 4200"'),
  triggerMode: z.enum(["once", "repeat"]).nullable(),
  condition: chatConditionSchema.nullable(),
  action: chatActionSchema.nullable(),
});

const SYSTEM_PROMPT = `You turn a plain-English description of a DeFi automation into structured trigger/action config for an agent running on X Layer (an EVM chain).

Supported condition types (exactly one per agent):
- "price": watches a token's USD price cross a threshold.
- "health_ratio": watches an Aave lending position's health ratio cross a threshold.
- "time": a clock-based trigger, either a one-time datetime ("at") or a repeating interval ("interval").

Supported action types (exactly one per agent):
- "swap": swaps one token for another via the OKX DEX aggregator.
- "repay": repays an Aave debt position, either a specific amount or the full outstanding debt.
- "send": a plain token transfer to an address, no protocol involved.

Only these tokens exist on X Layer for this agent: OKB (native gas token), WETH, WOKB, USDT, USDG. Map obvious synonyms yourself (e.g. "ETH" -> WETH, "gas token"/"native token" -> OKB) but if the user names a token with no reasonable match in that list (e.g. "USDC", "SOL"), do not guess — ask a clarifying question naming the tokens that ARE available.

Rules:
- "above"/"below" describe the crossing direction that fires the agent, not a static state.
- health_ratio's walletAddress: leave null unless the user explicitly names a different wallet than their own (in which case it must be a literal 0x... address they typed, never one you invent).
- send's toAddress MUST be an explicit 0x address the user actually typed. If it's missing, that alone is grounds for a clarifying question — never invent or guess an address.
- repay's amount: if the user doesn't name an amount ("repay it", "pay it off"), that means the full outstanding debt — set amount to null, this is NOT ambiguous, don't ask about it.
- triggerMode: default "once" (fires the first time the condition is met, then stops). Only set "repeat" when the user's phrasing clearly implies recurrence ("every time", "each time", "whenever", "keep doing this", a repeating time interval).
- Never fabricate a numeric threshold, address, or amount. If the message is missing a condition, missing an action, or has a genuinely ambiguous required parameter not covered by a rule above, set status "clarify" and ask exactly one targeted follow-up question that would resolve it. Use the conversation history to accumulate answers across turns instead of re-asking what's already been given.
- Only set status "parsed" when you have a complete, unambiguous condition AND action.`;

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

export type ParseOutcome =
  | { status: "clarify"; question: string }
  | {
      status: "parsed";
      condition: AgentCondition;
      action: AgentAction;
      triggerMode: TriggerMode;
      name: string | null;
      summary: string;
    }
  | { status: "error"; message: string };

function resolveCondition(
  raw: z.infer<typeof chatConditionSchema>,
  ownerAddress: string
): { condition: AgentCondition } | { clarify: string } {
  if (raw.type === "price") {
    let token;
    try {
      token = findToken(raw.tokenSymbol);
    } catch {
      return { clarify: `I don't have a price feed for "${raw.tokenSymbol}" on X Layer. Available tokens: OKB, WETH, WOKB, USDT, USDG.` };
    }
    return { condition: { type: "price", token, comparator: raw.comparator, thresholdUsd: raw.thresholdUsd } };
  }
  if (raw.type === "health_ratio") {
    const walletAddress = raw.walletAddress?.trim() || ownerAddress;
    if (!ADDRESS_RE.test(walletAddress)) {
      return { clarify: "What wallet address should I watch the health ratio for?" };
    }
    return { condition: { type: "health_ratio", protocol: "aave", walletAddress, comparator: raw.comparator, threshold: raw.threshold } };
  }
  // time
  if (raw.scheduleType === "at") {
    if (!raw.atIso || Number.isNaN(Date.parse(raw.atIso))) {
      return { clarify: "What date and time should this fire?" };
    }
    return { condition: { type: "time", scheduleType: "at", atIso: raw.atIso, intervalSeconds: null } };
  }
  if (!raw.intervalSeconds || raw.intervalSeconds <= 0) {
    return { clarify: "How often should this repeat?" };
  }
  return { condition: { type: "time", scheduleType: "interval", atIso: null, intervalSeconds: raw.intervalSeconds } };
}

function resolveAction(raw: z.infer<typeof chatActionSchema>): { action: AgentAction } | { clarify: string } {
  if (raw.type === "swap") {
    let fromToken, toToken;
    try {
      fromToken = findToken(raw.fromTokenSymbol);
      toToken = findToken(raw.toTokenSymbol);
    } catch {
      return { clarify: "Which tokens should this swap between? Available: OKB, WETH, WOKB, USDT, USDG." };
    }
    if (fromToken.symbol === toToken.symbol) {
      return { clarify: "The swap's from-token and to-token can't be the same — which two tokens did you mean?" };
    }
    if (!raw.amount || Number(raw.amount) <= 0) {
      return { clarify: `How much ${fromToken.symbol} should it swap?` };
    }
    return {
      action: {
        type: "swap",
        protocol: "okx-dex",
        fromToken,
        toToken,
        amountBaseUnits: toBaseUnits(raw.amount, fromToken.decimals),
        slippageBps: 50,
      },
    };
  }
  if (raw.type === "repay") {
    let asset;
    try {
      asset = findToken(raw.assetSymbol);
    } catch {
      return { clarify: "Which asset is the debt in? Available: OKB, WETH, WOKB, USDT, USDG." };
    }
    return {
      action: {
        type: "repay",
        protocol: "aave",
        asset,
        amountBaseUnits: raw.amount && Number(raw.amount) > 0 ? toBaseUnits(raw.amount, asset.decimals) : null,
      },
    };
  }
  // send
  let token;
  try {
    token = findToken(raw.tokenSymbol);
  } catch {
    return { clarify: "Which token should this send? Available: OKB, WETH, WOKB, USDT, USDG." };
  }
  if (!ADDRESS_RE.test(raw.toAddress)) {
    return { clarify: "What address should this send to? (needs to be a full 0x... address)" };
  }
  if (!raw.amount || Number(raw.amount) <= 0) {
    return { clarify: `How much ${token.symbol} should it send?` };
  }
  return {
    action: { type: "send", token, toAddress: raw.toAddress, amountBaseUnits: toBaseUnits(raw.amount, token.decimals) },
  };
}

export async function parseAgentDescription({
  apiKey,
  message,
  history,
  ownerAddress,
}: {
  apiKey: string;
  message: string;
  history: ChatTurn[];
  ownerAddress: string;
}): Promise<ParseOutcome> {
  const client = new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
  const messages: Anthropic.MessageParam[] = [
    ...history.map((turn) => ({ role: turn.role, content: turn.content })),
    { role: "user" as const, content: message },
  ];

  let response;
  try {
    response = await client.messages.parse({
      model: "claude-opus-5",
      max_tokens: 4000,
      system: SYSTEM_PROMPT,
      messages,
      output_config: { format: zodOutputFormat(chatParseSchema), effort: "low" },
    });
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) {
      return { status: "error", message: "That API key was rejected — double check it and try again." };
    }
    if (err instanceof Anthropic.RateLimitError) {
      return { status: "error", message: "Rate limited by Anthropic — wait a moment and try again." };
    }
    if (err instanceof Anthropic.APIError) {
      return { status: "error", message: `Anthropic API error: ${err.message}` };
    }
    return { status: "error", message: "Couldn't reach Anthropic — check your connection and try again." };
  }

  const parsed = response.parsed_output;
  if (!parsed || parsed.status === "clarify" || !parsed.condition || !parsed.action) {
    return {
      status: "clarify",
      question: parsed?.clarifyingQuestion ?? "Can you tell me more about what this agent should watch for and do?",
    };
  }

  const conditionResult = resolveCondition(parsed.condition, ownerAddress);
  if ("clarify" in conditionResult) return { status: "clarify", question: conditionResult.clarify };
  const actionResult = resolveAction(parsed.action);
  if ("clarify" in actionResult) return { status: "clarify", question: actionResult.clarify };

  let condition = conditionResult.condition;
  const action = actionResult.action;

  // Same rule the visual builder applies: a time condition's schedule
  // already implies which trigger mode makes sense.
  let triggerMode: TriggerMode = parsed.triggerMode ?? "once";
  if (condition.type === "time") {
    triggerMode = condition.scheduleType === "interval" ? "repeat" : "once";
  }

  const conditionCheck = agentConditionSchema.safeParse(condition);
  const actionCheck = agentActionSchema.safeParse(action);
  if (!conditionCheck.success || !actionCheck.success) {
    return {
      status: "clarify",
      question: "I couldn't quite pin down a valid config from that — can you rephrase what should trigger this and what it should do?",
    };
  }
  condition = conditionCheck.data;

  return {
    status: "parsed",
    condition,
    action: actionCheck.data,
    triggerMode,
    name: parsed.name?.trim() || null,
    summary: `${conditionSummary(condition)} → ${actionSummary(action)}`,
  };
}
