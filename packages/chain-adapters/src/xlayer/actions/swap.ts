import { getAddress } from "viem";

import type { ExecutionContext, ExecutionResult, SwapAction } from "../../types";
import { xlayerMainnet } from "../chains";
import { getPublicClient, getSessionWalletClient } from "../connection";
import { ERC20_ABI } from "../erc20";
import { getQuote, getSwapTransaction } from "../okx";
import { OKX_MAINNET_APPROVE_ADDRESS, type XLayerNetwork } from "../tokens";

const MAINNET_RPC_URL = process.env.XLAYER_MAINNET_RPC_URL ?? "https://rpc.xlayer.tech";

/**
 * X Layer testnet has no real DEX-aggregator liquidity to execute a swap
 * against, so testnet always returns a dry-run result built from a real OKX
 * quote — never signs or sends a transaction. Mainnet actually executes:
 * session pulls the owner's approved amount, approves OKX's aggregator
 * proxy for its own balance, executes the real swap, sweeps proceeds back.
 */
export async function executeSwap(
  action: SwapAction,
  context: ExecutionContext,
  network: XLayerNetwork
): Promise<ExecutionResult> {
  const quote = await getQuote({
    chainIndex: xlayerMainnet.id,
    fromTokenAddress: action.fromToken.mint,
    toTokenAddress: action.toToken.mint,
    amountBaseUnits: action.amountBaseUnits,
    slippagePercent: (action.slippageBps / 10_000).toString(),
  });

  const details = {
    inAmount: quote.fromTokenAmount,
    outAmount: quote.toTokenAmount,
    priceImpactPct: quote.priceImpactPercent,
  };

  if (network !== "mainnet" || context.dryRun) {
    return { success: true, txSignature: null, details: { ...details, dryRun: true } };
  }

  const wallet = getSessionWalletClient(MAINNET_RPC_URL, context.sessionSecretKey, "mainnet");
  const publicClient = getPublicClient(MAINNET_RPC_URL, "mainnet");
  const session = wallet.account!;
  const owner = getAddress(context.ownerWalletAddress);
  const fromToken = getAddress(action.fromToken.mint);
  const toToken = getAddress(action.toToken.mint);
  const amount = BigInt(action.amountBaseUnits);

  // 1. Pull this execution's amount from the owner, using the ERC20
  // allowance granted when the session was created.
  const pullHash = await wallet.writeContract({
    address: fromToken,
    abi: ERC20_ABI,
    functionName: "transferFrom",
    args: [owner, session.address, amount],
    chain: wallet.chain,
    account: session,
  });
  await publicClient.waitForTransactionReceipt({ hash: pullHash });

  try {
    // 2. Approve OKX's aggregator proxy over the session's own balance.
    const approveHash = await wallet.writeContract({
      address: fromToken,
      abi: ERC20_ABI,
      functionName: "approve",
      args: [getAddress(OKX_MAINNET_APPROVE_ADDRESS), amount],
      chain: wallet.chain,
      account: session,
    });
    await publicClient.waitForTransactionReceipt({ hash: approveHash });

    // 3. Execute the real swap.
    const swap = await getSwapTransaction({
      chainIndex: xlayerMainnet.id,
      fromTokenAddress: action.fromToken.mint,
      toTokenAddress: action.toToken.mint,
      amountBaseUnits: action.amountBaseUnits,
      userWalletAddress: session.address,
      slippagePercent: (action.slippageBps / 10_000).toString(),
    });
    const swapHash = await wallet.sendTransaction({
      to: getAddress(swap.tx.to),
      data: swap.tx.data as `0x${string}`,
      value: BigInt(swap.tx.value || "0"),
      chain: wallet.chain,
      account: session,
    });
    await publicClient.waitForTransactionReceipt({ hash: swapHash });

    // 4. Sweep proceeds back to the owner.
    const proceeds = await publicClient.readContract({
      address: toToken,
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [session.address],
    });
    let sweepHash: string | null = null;
    if (proceeds > BigInt(0)) {
      sweepHash = await wallet.writeContract({
        address: toToken,
        abi: ERC20_ABI,
        functionName: "transfer",
        args: [owner, proceeds],
        chain: wallet.chain,
        account: session,
      });
      await publicClient.waitForTransactionReceipt({ hash: sweepHash as `0x${string}` });
    }

    return { success: true, txSignature: swapHash, details: { ...details, sweepHash } };
  } catch (err) {
    // The swap never landed — return the pulled funds rather than leaving
    // them stranded in the session's own account.
    const balance = await publicClient
      .readContract({ address: fromToken, abi: ERC20_ABI, functionName: "balanceOf", args: [session.address] })
      .catch(() => BigInt(0));
    if (balance > BigInt(0)) {
      await wallet
        .writeContract({
          address: fromToken,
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
