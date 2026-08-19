import { getAddress } from "viem";

import type { ExecutionContext, ExecutionResult, RepayAction } from "../../types";
import { AAVE_XLAYER_POOL, POOL_ABI, VARIABLE_RATE_MODE, getUserAccountData } from "../aave";
import { getPublicClient, getSessionWalletClient } from "../connection";
import { ERC20_ABI } from "../erc20";
import type { XLayerNetwork } from "../tokens";

const MAINNET_RPC_URL = process.env.XLAYER_MAINNET_RPC_URL ?? "https://rpc.xlayer.tech";

/**
 * Same dry-run-only shape as executeSwap on testnet (there's no testnet
 * Aave to execute against). On mainnet, actually repays: session pulls the
 * debt asset from the owner (the session's on-chain approval is granted in
 * this exact asset on mainnet — see lib/xlayer/session.ts), approves
 * Aave's Pool for its own balance, and calls repay with onBehalfOf=owner,
 * which reduces the OWNER's debt directly.
 */
export async function executeRepay(
  action: RepayAction,
  context: ExecutionContext,
  network: XLayerNetwork
): Promise<ExecutionResult> {
  const { totalDebtBase } = await getUserAccountData(context.ownerWalletAddress);
  const plannedAmountBaseUnits = action.amountBaseUnits ?? totalDebtBase.toString();

  const details = {
    asset: action.asset.symbol,
    plannedAmountBaseUnits,
    totalDebtBase: totalDebtBase.toString(),
    onBehalfOf: context.ownerWalletAddress,
  };

  if (network !== "mainnet" || context.dryRun) {
    return { success: true, txSignature: null, details: { ...details, dryRun: true } };
  }

  const wallet = getSessionWalletClient(MAINNET_RPC_URL, context.sessionSecretKey, "mainnet");
  const publicClient = getPublicClient(MAINNET_RPC_URL, "mainnet");
  const session = wallet.account!;
  const owner = getAddress(context.ownerWalletAddress);
  const asset = getAddress(action.asset.mint);
  const amount = BigInt(plannedAmountBaseUnits);

  const pullHash = await wallet.writeContract({
    address: asset,
    abi: ERC20_ABI,
    functionName: "transferFrom",
    args: [owner, session.address, amount],
    chain: wallet.chain,
    account: session,
  });
  await publicClient.waitForTransactionReceipt({ hash: pullHash });

  try {
    const approveHash = await wallet.writeContract({
      address: asset,
      abi: ERC20_ABI,
      functionName: "approve",
      args: [AAVE_XLAYER_POOL, amount],
      chain: wallet.chain,
      account: session,
    });
    await publicClient.waitForTransactionReceipt({ hash: approveHash });

    const repayHash = await wallet.writeContract({
      address: AAVE_XLAYER_POOL,
      abi: POOL_ABI,
      functionName: "repay",
      args: [asset, amount, VARIABLE_RATE_MODE, owner],
      chain: wallet.chain,
      account: session,
    });
    await publicClient.waitForTransactionReceipt({ hash: repayHash });

    return { success: true, txSignature: repayHash, details };
  } catch (err) {
    // Repay never landed — return the pulled asset rather than leaving it
    // stranded in the session's own account.
    const balance = await publicClient
      .readContract({ address: asset, abi: ERC20_ABI, functionName: "balanceOf", args: [session.address] })
      .catch(() => BigInt(0));
    if (balance > BigInt(0)) {
      await wallet
        .writeContract({
          address: asset,
          abi: ERC20_ABI,
          functionName: "transfer",
          args: [owner, balance],
          chain: wallet.chain,
          account: session,
        })
        .catch(() => {});
    }
    throw err;
  }
}
