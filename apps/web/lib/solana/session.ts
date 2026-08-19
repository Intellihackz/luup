import { AnchorProvider, BN, Program } from "@anchor-lang/core";
import type { AnchorWallet } from "@solana/wallet-adapter-react";
import { Connection, Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import {
  NATIVE_MINT,
  TOKEN_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createSyncNativeInstruction,
  getAssociatedTokenAddress,
} from "@solana/spl-token";

import { LUUUP_SESSION_IDL, type LuuupSession } from "@luuup/program";
import { ACTION_BITFLAGS, type ActionType } from "@luuup/chain-adapters";

const PROGRAM_RPC_URL =
  process.env.NEXT_PUBLIC_PROGRAM_RPC_URL ?? "https://api.devnet.solana.com";

// Native SOL top-up for the session keypair itself (not the delegated wSOL
// budget). The session key signs its own pull/swap/sweep transactions later,
// so it needs a little real SOL of its own for rent and fees — separate
// from, and much smaller than, the spending budget.
const SESSION_GAS_LAMPORTS = 10_000_000; // 0.01 SOL

export function getProgramConnection(): Connection {
  return new Connection(PROGRAM_RPC_URL, "confirmed");
}

function findSessionPda(programId: PublicKey, owner: PublicKey, sessionPubkey: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("session"), owner.toBuffer(), sessionPubkey.toBuffer()],
    programId
  )[0];
}

function getProgram(wallet: AnchorWallet) {
  const connection = getProgramConnection();
  const provider = new AnchorProvider(connection, wallet, { commitment: "confirmed" });
  return { provider, program: new Program(LUUUP_SESSION_IDL, provider) as Program<LuuupSession> };
}

export interface CreateSessionResult {
  signature: string;
  sessionPubkey: string;
  sessionSecretKey: number[];
  expiry: string;
  budgetLamports: string;
}

/**
 * Wraps `budgetLamports` of native SOL into the owner's OWN wSOL associated
 * token account (so the delegate has something real to pull from), then
 * approves the session key as an SPL delegate over that account for up to
 * `budgetLamports`, then tops up the session key's own native SOL balance
 * so it can pay for its own future pull/swap/sweep transactions. Funds stay
 * in the owner's wallet the whole time — the delegate only ever moves
 * exactly what a single execution needs, when it needs it. SOL is the only
 * fundable asset for v0: its mint address is identical on every cluster,
 * which sidesteps devnet/mainnet mint mismatches for other tokens.
 */
export async function createSession(params: {
  wallet: AnchorWallet;
  actionType: ActionType;
  budgetLamports: string;
  expirySeconds: number;
}): Promise<CreateSessionResult> {
  const { provider, program } = getProgram(params.wallet);
  const owner = params.wallet.publicKey;

  const sessionKeypair = Keypair.generate();
  const sessionPda = findSessionPda(program.programId, owner, sessionKeypair.publicKey);
  const ownerTokenAccount = await getAssociatedTokenAddress(NATIVE_MINT, owner);

  const expiryUnixSeconds = Math.floor(Date.now() / 1000) + params.expirySeconds;
  const allowedActions = ACTION_BITFLAGS[params.actionType];

  const createSessionIx = await program.methods
    .createSession(allowedActions, new BN(expiryUnixSeconds), new BN(params.budgetLamports))
    .accountsPartial({
      owner,
      sessionPubkey: sessionKeypair.publicKey,
      session: sessionPda,
      mint: NATIVE_MINT,
      ownerTokenAccount,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .instruction();

  const tx = new Transaction().add(
    createAssociatedTokenAccountIdempotentInstruction(owner, ownerTokenAccount, owner, NATIVE_MINT),
    SystemProgram.transfer({
      fromPubkey: owner,
      toPubkey: ownerTokenAccount,
      lamports: BigInt(params.budgetLamports),
    }),
    createSyncNativeInstruction(ownerTokenAccount),
    SystemProgram.transfer({
      fromPubkey: owner,
      toPubkey: sessionKeypair.publicKey,
      lamports: BigInt(SESSION_GAS_LAMPORTS),
    }),
    createSessionIx
  );

  const signature = await provider.sendAndConfirm(tx);

  return {
    signature,
    sessionPubkey: sessionKeypair.publicKey.toBase58(),
    sessionSecretKey: Array.from(sessionKeypair.secretKey),
    expiry: new Date(expiryUnixSeconds * 1000).toISOString(),
    budgetLamports: params.budgetLamports,
  };
}

/**
 * Flips the on-chain revoked flag AND clears the SPL delegate on the
 * owner's own wSOL account in the same instruction — an immediate,
 * cryptographic cutoff. The session key cannot pull another lamport after
 * this lands, independent of whether the keeper ever notices.
 */
export async function revokeSession(params: {
  wallet: AnchorWallet;
  sessionPubkey: string;
}): Promise<string> {
  const { program } = getProgram(params.wallet);
  const owner = params.wallet.publicKey;
  const sessionPubkey = new PublicKey(params.sessionPubkey);
  const sessionPda = findSessionPda(program.programId, owner, sessionPubkey);
  const ownerTokenAccount = await getAssociatedTokenAddress(NATIVE_MINT, owner);

  return program.methods
    .revokeSession()
    .accountsPartial({ owner, session: sessionPda, ownerTokenAccount, tokenProgram: TOKEN_PROGRAM_ID })
    .rpc();
}

/** Reclaims the session PDA's rent. Only allowed once the session is revoked. */
export async function closeSession(params: {
  wallet: AnchorWallet;
  sessionPubkey: string;
}): Promise<string> {
  const { program } = getProgram(params.wallet);
  const owner = params.wallet.publicKey;
  const sessionPubkey = new PublicKey(params.sessionPubkey);
  const sessionPda = findSessionPda(program.programId, owner, sessionPubkey);

  return program.methods
    .closeSession()
    .accountsPartial({ owner, session: sessionPda })
    .rpc();
}
