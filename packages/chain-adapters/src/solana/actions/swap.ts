import { Connection, Keypair, PublicKey, Transaction, VersionedTransaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAccount,
  getAssociatedTokenAddress,
} from "@solana/spl-token";

import type { ExecutionContext, ExecutionResult, SwapAction } from "../../types";
import { getConnection } from "../connection";
import { getQuote, getSwapTransaction } from "../jupiter";

async function sendSigned(connection: Connection, tx: Transaction, signer: Keypair): Promise<string> {
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  tx.recentBlockhash = blockhash;
  tx.feePayer = signer.publicKey;
  tx.sign(signer);
  const signature = await connection.sendRawTransaction(tx.serialize());
  await connection.confirmTransaction({ signature, blockhash, lastValidBlockHeight }, "confirmed");
  return signature;
}

/**
 * Pulls exactly this execution's amount out of the owner's own token
 * account into the session's own account, using the SPL delegate authority
 * granted at session creation. The owner never signs this — that's the
 * whole point of the delegate model: nothing sits pre-funded in the
 * session between executions, and this fails outright (SPL enforces it)
 * if it would exceed the approved budget.
 */
async function pullFromOwner(params: {
  connection: Connection;
  sessionKeypair: Keypair;
  ownerWallet: PublicKey;
  mint: PublicKey;
  decimals: number;
  amount: bigint;
}): Promise<void> {
  const ownerAta = await getAssociatedTokenAddress(params.mint, params.ownerWallet);
  const sessionAta = await getAssociatedTokenAddress(params.mint, params.sessionKeypair.publicKey);

  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(
      params.sessionKeypair.publicKey,
      sessionAta,
      params.sessionKeypair.publicKey,
      params.mint
    ),
    createTransferCheckedInstruction(
      ownerAta,
      params.mint,
      sessionAta,
      params.sessionKeypair.publicKey,
      params.amount,
      params.decimals
    )
  );
  await sendSigned(params.connection, tx, params.sessionKeypair);
}

/**
 * Sends the session's entire balance of `mint` back to the owner. Used both
 * to return swap proceeds after a successful swap, and to undo a pull if
 * the swap after it fails, so a failed execution never stays stranded
 * outside the owner's wallet.
 */
async function sweepToOwner(params: {
  connection: Connection;
  sessionKeypair: Keypair;
  ownerWallet: PublicKey;
  mint: PublicKey;
  decimals: number;
}): Promise<string | null> {
  const sessionAta = await getAssociatedTokenAddress(params.mint, params.sessionKeypair.publicKey);
  const account = await getAccount(params.connection, sessionAta).catch(() => null);
  if (!account || account.amount === BigInt(0)) return null;

  const ownerAta = await getAssociatedTokenAddress(params.mint, params.ownerWallet);
  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(
      params.sessionKeypair.publicKey,
      ownerAta,
      params.ownerWallet,
      params.mint
    ),
    createTransferCheckedInstruction(
      sessionAta,
      params.mint,
      ownerAta,
      params.sessionKeypair.publicKey,
      account.amount,
      params.decimals
    )
  );
  return sendSigned(params.connection, tx, params.sessionKeypair);
}

export async function executeSwap(
  action: SwapAction,
  context: ExecutionContext
): Promise<ExecutionResult> {
  const quote = await getQuote({
    inputMint: action.fromToken.mint,
    outputMint: action.toToken.mint,
    amountBaseUnits: action.amountBaseUnits,
    slippageBps: action.slippageBps,
  });

  const details = {
    inAmount: quote.inAmount,
    outAmount: quote.outAmount,
    priceImpactPct: quote.priceImpactPct,
  };

  if (context.dryRun) {
    return { success: true, txSignature: null, details: { ...details, dryRun: true } };
  }

  const sessionKeypair = Keypair.fromSecretKey(context.sessionSecretKey);
  const connection = getConnection(context.rpcUrl);
  const ownerWallet = new PublicKey(context.ownerWalletAddress);
  const fromMint = new PublicKey(action.fromToken.mint);

  await pullFromOwner({
    connection,
    sessionKeypair,
    ownerWallet,
    mint: fromMint,
    decimals: action.fromToken.decimals,
    amount: BigInt(action.amountBaseUnits),
  });

  try {
    const { swapTransaction } = await getSwapTransaction({
      quoteResponse: quote,
      userPublicKey: sessionKeypair.publicKey.toBase58(),
    });

    const transaction = VersionedTransaction.deserialize(Buffer.from(swapTransaction, "base64"));
    transaction.sign([sessionKeypair]);

    const signature = await connection.sendTransaction(transaction, { maxRetries: 3 });
    await connection.confirmTransaction(signature, "confirmed");

    const sweepSignature = await sweepToOwner({
      connection,
      sessionKeypair,
      ownerWallet,
      mint: new PublicKey(action.toToken.mint),
      decimals: action.toToken.decimals,
    });

    return { success: true, txSignature: signature, details: { ...details, sweepSignature } };
  } catch (err) {
    // The swap never landed — return the pulled funds rather than leaving
    // them stranded in the session's own account.
    await sweepToOwner({
      connection,
      sessionKeypair,
      ownerWallet,
      mint: fromMint,
      decimals: action.fromToken.decimals,
    }).catch(() => {});
    throw err;
  }
}
