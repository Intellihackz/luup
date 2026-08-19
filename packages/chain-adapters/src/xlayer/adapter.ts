import type { ChainAdapter } from "../interface";
import type {
  AgentAction,
  AgentCondition,
  Chain,
  ConditionCheckResult,
  ConditionContext,
  ExecutionContext,
  ExecutionResult,
} from "../types";
import { executeAction } from "./actions";
import { checkCondition, getWalletBalance } from "./condition";
import { xlayerMainnet, xlayerTestnet } from "./chains";
import { getSessionWalletClient } from "./connection";
import type { XLayerNetwork } from "./tokens";

/**
 * Same adapter class backs both "xlayer" (testnet, dry-run execution) and
 * "xlayer-mainnet" (real execution) — the network is fixed per instance at
 * registration (see registry.ts), not per call, so nothing downstream has
 * to thread it through.
 */
export class XLayerAdapter implements ChainAdapter {
  readonly chain: Chain;
  private readonly network: XLayerNetwork;
  private readonly rpcUrl: string;

  constructor(network: XLayerNetwork) {
    this.network = network;
    this.chain = network === "mainnet" ? "xlayer-mainnet" : "xlayer";
    this.rpcUrl = (network === "mainnet" ? xlayerMainnet : xlayerTestnet).rpcUrls.default.http[0];
  }

  checkCondition(condition: AgentCondition, context?: ConditionContext): Promise<ConditionCheckResult> {
    return checkCondition(condition, this.network, context);
  }

  executeAction(action: AgentAction, context: ExecutionContext): Promise<ExecutionResult> {
    return executeAction(action, context, this.network);
  }

  getWalletBalance(address: string, tokenAddress?: string): Promise<string> {
    return getWalletBalance(address, tokenAddress, this.network);
  }

  async signAndSendTransaction(txBase64: string, secretKey: Uint8Array): Promise<string> {
    const wallet = getSessionWalletClient(this.rpcUrl, secretKey, this.network);
    const request = JSON.parse(Buffer.from(txBase64, "base64").toString("utf8"));
    return wallet.sendTransaction({ ...request, chain: wallet.chain, account: wallet.account! });
  }
}
