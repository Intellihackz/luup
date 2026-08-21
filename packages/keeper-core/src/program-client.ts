import { AnchorProvider, Program } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";

import { LUUUP_SESSION_IDL, type LuuupSession } from "@luuup/program";

const RPC_URL = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";

// Read-only: this wallet never signs anything. It only satisfies Anchor's
// Provider shape so program.account.session.fetch() has a connection to
// query and can decode the account against the IDL.
const readOnlyKeypair = Keypair.generate();
const READ_ONLY_WALLET = {
  payer: readOnlyKeypair,
  publicKey: readOnlyKeypair.publicKey,
  signTransaction: async <T>(tx: T) => tx,
  signAllTransactions: async <T>(txs: T[]) => txs,
};

let cached: { connection: Connection; program: Program<LuuupSession> } | null = null;

function getReadOnlyProgram() {
  if (!cached) {
    const connection = new Connection(RPC_URL, "confirmed");
    const provider = new AnchorProvider(connection, READ_ONLY_WALLET, {
      commitment: "confirmed",
    });
    const program = new Program(LUUUP_SESSION_IDL, provider) as Program<LuuupSession>;
    cached = { connection, program };
  }
  return cached;
}

export function getConnection(): Connection {
  return getReadOnlyProgram().connection;
}

export function findSessionPda(programId: PublicKey, owner: PublicKey, sessionPubkey: PublicKey) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("session"), owner.toBuffer(), sessionPubkey.toBuffer()],
    programId
  )[0];
}

export interface OnChainSession {
  owner: string;
  sessionPubkey: string;
  allowedActions: number;
  expiry: number;
  revoked: boolean;
}

export async function fetchOnChainSession(
  ownerWallet: string,
  sessionPubkey: string
): Promise<OnChainSession | null> {
  const { program } = getReadOnlyProgram();
  const owner = new PublicKey(ownerWallet);
  const sessionKey = new PublicKey(sessionPubkey);
  const pda = findSessionPda(program.programId, owner, sessionKey);

  try {
    const account = await program.account.session.fetch(pda);
    return {
      owner: account.owner.toBase58(),
      sessionPubkey: account.sessionPubkey.toBase58(),
      allowedActions: account.allowedActions,
      expiry: Number(account.expiry),
      revoked: account.revoked,
    };
  } catch {
    return null;
  }
}
