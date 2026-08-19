import type { ConditionCheckResult, ConditionContext, TimeCondition } from "./types";

/**
 * Chain-agnostic — a clock check needs no RPC/API call, so both Solana's and
 * X Layer's checkCondition just delegate here for "time".
 */
export function checkTimeCondition(
  condition: TimeCondition,
  context: ConditionContext | undefined
): ConditionCheckResult {
  const now = Date.now();
  const checkedAt = new Date(now).toISOString();

  if (condition.scheduleType === "at") {
    const target = condition.atIso ? new Date(condition.atIso).getTime() : Infinity;
    return { met: now >= target, observedValue: checkedAt, checkedAt };
  }

  const intervalMs = (condition.intervalSeconds ?? Infinity) * 1000;
  const lastTriggeredAt = context?.lastTriggeredAt ? new Date(context.lastTriggeredAt).getTime() : null;
  const met = lastTriggeredAt === null || now - lastTriggeredAt >= intervalMs;
  return { met, observedValue: checkedAt, checkedAt };
}
