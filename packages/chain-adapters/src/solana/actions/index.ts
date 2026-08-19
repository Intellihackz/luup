import { NotImplementedActionError } from "../../types";
import type { AgentAction, ExecutionContext, ExecutionResult } from "../../types";
import { executeSwap } from "./swap";

export async function executeAction(
  action: AgentAction,
  context: ExecutionContext
): Promise<ExecutionResult> {
  switch (action.type) {
    case "swap":
      return executeSwap(action, context);
    case "repay":
    case "rotate_yield":
    case "top_up":
    case "send":
      throw new NotImplementedActionError(action.type);
  }
}
