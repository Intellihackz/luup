import { getAddress } from "viem";

import type { ExecutionContext, ExecutionResult, SendAction } from "../../types";
import { getPublicClient, getSessionWalletClient } from "../connection";
import { ERC20_ABI } from "../erc20";
import type { XLayerNetwork } from "../tokens";

const TESTNET_RPC_URL = process.env.XLAYER_TESTNET_RPC_URL ?? "https://testrpc.xlayer.tech";
const MAINNET_RPC_URL = process.env.XLAYER_MAINNET_RPC_URL ?? "https://rpc.xlayer.tech";

/**
 * A plain transfer needs no DEX or lending liquidity, so unlike swap/repay
 * this executes for real on BOTH X Layer networks — testnet has a real
 * WETH deployment to actually move (see lib/xlayer/tokens.ts), so there's
 * nothing to dry-run around here.
 */
export async function executeSend(action: SendAction, context: ExecutionContext, network: XLayerNetwork): Promise<ExecutionResult> {
  const rpcUrl = network === "mainnet" ? MAINNET_RPC_URL : TESTNET_RPC_URL;

  if (context.dryRun) {
    return {
      success: true,
      txSignature: null,
      details: { token: action.token.symbol, to: action.toAddress, amountBaseUnits: action.amountBaseUnits, dryRun: true },
    };
  }

  const wallet = getSessionWalletClient(rpcUrl, context.sessionSecretKey, network);
  const publicClient = getPublicClient(rpcUrl, network);
  const session = wallet.account!;
  const owner = getAddress(context.ownerWalletAddress);
  const token = getAddress(action.token.mint);
  const to = getAddress(action.toAddress);
  const amount = BigInt(action.amountBaseUnits);

  // Pull from the owner using the session's existing allowance, then send
  // straight on to the destination — no intermediate swap/protocol step.
  const pullHash = await wallet.writeContract({
    address: token,
    abi: ERC20_ABI,
    functionName: "transferFrom",
    args: [owner, session.address, amount],
    chain: wallet.chain,
    account: session,
  });
  await publicClient.waitForTransactionReceipt({ hash: pullHash });

  const sendHash = await wallet.writeContract({
    address: token,
    abi: ERC20_ABI,
    functionName: "transfer",
    args: [to, amount],
    chain: wallet.chain,
    account: session,
  });
  await publicClient.waitForTransactionReceipt({ hash: sendHash });

  return {
    success: true,
    txSignature: sendHash,
    details: { token: action.token.symbol, to: action.toAddress, amountBaseUnits: action.amountBaseUnits },
  };
}
