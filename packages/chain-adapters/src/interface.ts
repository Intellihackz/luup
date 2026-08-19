import type {
  AgentAction,
  AgentCondition,
  Chain,
  ConditionCheckResult,
  ExecutionContext,
  ExecutionResult,
} from "./types";

export interface ChainAdapter {
  readonly chain: Chain;

  checkCondition(condition: AgentCondition): Promise<ConditionCheckResult>;

  executeAction(
    action: AgentAction,
    context: ExecutionContext
  ): Promise<ExecutionResult>;

  getWalletBalance(address: string, mint?: string): Promise<string>;

  signAndSendTransaction(
    txBase64: string,
    secretKey: Uint8Array
  ): Promise<string>;
}
