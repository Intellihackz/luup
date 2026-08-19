import { NotImplementedActionError } from "../../types";
import type { AgentAction, ExecutionContext, ExecutionResult } from "../../types";
import type { XLayerNetwork } from "../tokens";
import { executeRepay } from "./repay";
import { executeSend } from "./send";
import { executeSwap } from "./swap";

export async function executeAction(
  action: AgentAction,
  context: ExecutionContext,
  network: XLayerNetwork
): Promise<ExecutionResult> {
  switch (action.type) {
    case "swap":
      return executeSwap(action, context, network);
    case "repay":
      return executeRepay(action, context, network);
    case "send":
      return executeSend(action, context, network);
    case "rotate_yield":
    case "top_up":
      throw new NotImplementedActionError(action.type);
  }
}
