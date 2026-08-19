import { Connection, Keypair, PublicKey, Transaction, sendAndConfirmTransaction } from "@solana/web3.js";
import { NATIVE_MINT, createCloseAccountInstruction, getAccount, getAssociatedTokenAddress } from "@solana/spl-token";

/**
 * Closes the session's wrapped-SOL account, if it exists, sending its full
 * lamport balance (funds plus the reclaimed rent) straight to the owner.
 * Under the just-in-time pull model this account is normally near-empty
 * between executions (executeSwap sweeps its own proceeds), and is only
 * ever created lazily on first pull — so a session that's revoked before
 * its first execution never had one at all. This is still the only way any
 * leftover funds move back to the owner post-revoke: the session's token
 * account is authorized by the session keypair itself, not a
 * program-controlled PDA, so only this keypair can move funds out of it.
 */
export async function sweepSessionFunds(params: {
  connection: Connection;
  sessionKeypair: Keypair;
  ownerWallet: string;
}): Promise<string | null> {
  const sessionTokenAccount = await getAssociatedTokenAddress(
    NATIVE_MINT,
    params.sessionKeypair.publicKey
  );

  const exists = await getAccount(params.connection, sessionTokenAccount).catch(() => null);
  if (!exists) return null;

  const owner = new PublicKey(params.ownerWallet);
  const tx = new Transaction().add(
    createCloseAccountInstruction(sessionTokenAccount, owner, params.sessionKeypair.publicKey)
  );

  return sendAndConfirmTransaction(params.connection, tx, [params.sessionKeypair]);
}
