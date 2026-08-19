import { Keypair, VersionedTransaction } from "@solana/web3.js";

import type { ChainAdapter } from "../interface";
import type {
  AgentAction,
  AgentCondition,
  ConditionCheckResult,
  ConditionContext,
  ExecutionContext,
  ExecutionResult,
} from "../types";
import { executeAction } from "./actions";
import { checkCondition, getWalletBalance } from "./condition";
import { getConnection } from "./connection";

const DEFAULT_RPC_URL =
  process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";

export class SolanaAdapter implements ChainAdapter {
  readonly chain = "solana" as const;

  checkCondition(condition: AgentCondition, context?: ConditionContext): Promise<ConditionCheckResult> {
    return checkCondition(condition, context);
  }

  executeAction(action: AgentAction, context: ExecutionContext): Promise<ExecutionResult> {
    return executeAction(action, context);
  }

  getWalletBalance(address: string, mint?: string): Promise<string> {
    return getWalletBalance(address, mint);
  }

  async signAndSendTransaction(txBase64: string, secretKey: Uint8Array): Promise<string> {
    const keypair = Keypair.fromSecretKey(secretKey);
    const transaction = VersionedTransaction.deserialize(Buffer.from(txBase64, "base64"));
    transaction.sign([keypair]);

    const connection = getConnection(DEFAULT_RPC_URL);
    const signature = await connection.sendTransaction(transaction);
    await connection.confirmTransaction(signature, "confirmed");
    return signature;
  }
}
