/**
 * Proves the missing link between packages/program and packages/chain-adapters:
 * a session created by the real deployed program produces a secret key that
 * actually works when handed to chain-adapters' executeAction(), using the
 * SPL delegate/budget model (approve at creation, pull-then-swap-then-sweep
 * at execution, revoke clears the delegate immediately). Runs against
 * devnet (real transactions, real program, real delegate pull), with the
 * Jupiter swap step in dry-run mode since devnet has no real liquidity.
 */
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

import * as anchor from "@anchor-lang/core";
import { BN, Program } from "@anchor-lang/core";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import {
  createMint,
  createAssociatedTokenAccount,
  mintTo,
  getAccount,
  TOKEN_PROGRAM_ID,
} from "@solana/spl-token";
import { getAdapter } from "@luuup/chain-adapters";

import type { LuuupSession } from "../target/types/luuup_session";
import idl from "../target/idl/luuup_session.json";

const DEVNET_URL = "https://api.devnet.solana.com";
const DECIMALS = 6;
const BUDGET = 1_000_000; // 1 test token

function loadLocalKeypair(): Keypair {
  const raw = fs.readFileSync(
    path.join(os.homedir(), ".config/solana/id.json"),
    "utf-8"
  );
  return Keypair.fromSecretKey(new Uint8Array(JSON.parse(raw)));
}

function findSessionPda(
  programId: PublicKey,
  ownerPk: PublicKey,
  sessionPk: PublicKey
) {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("session"), ownerPk.toBuffer(), sessionPk.toBuffer()],
    programId
  )[0];
}

async function main() {
  const connection = new Connection(DEVNET_URL, "confirmed");
  const owner = loadLocalKeypair();
  const wallet = new anchor.Wallet(owner);
  const provider = new anchor.AnchorProvider(connection, wallet, {
    commitment: "confirmed",
  });
  anchor.setProvider(provider);

  const program = new Program(idl, provider) as Program<LuuupSession>;
  console.log("Program ID:", program.programId.toBase58());
  console.log("Owner:", owner.publicKey.toBase58());

  console.log("\n--- setting up a test mint on devnet ---");
  const mint = await createMint(
    connection,
    owner,
    owner.publicKey,
    null,
    DECIMALS
  );
  const ownerTokenAccount = await createAssociatedTokenAccount(
    connection,
    owner,
    mint,
    owner.publicKey
  );
  await mintTo(connection, owner, mint, ownerTokenAccount, owner, BUDGET * 10);
  console.log("mint:", mint.toBase58());

  console.log(
    "\n--- creating a real session via the deployed program (approve, not transfer) ---"
  );
  const sessionKeypair = Keypair.generate();
  const sessionPda = findSessionPda(
    program.programId,
    owner.publicKey,
    sessionKeypair.publicKey
  );
  const expiry = new BN(Math.floor(Date.now() / 1000) + 3600);

  const createSig = await program.methods
    .createSession(1, expiry, new BN(BUDGET))
    .accountsPartial({
      owner: owner.publicKey,
      sessionPubkey: sessionKeypair.publicKey,
      session: sessionPda,
      mint,
      ownerTokenAccount,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();
  console.log("create_session tx:", createSig);

  const sessionAccount = await program.account.session.fetch(sessionPda);
  console.log("on-chain session:", {
    owner: sessionAccount.owner.toBase58(),
    sessionPubkey: sessionAccount.sessionPubkey.toBase58(),
    allowedActions: sessionAccount.allowedActions,
    budget: sessionAccount.budget.toString(),
    revoked: sessionAccount.revoked,
  });
  if (
    sessionAccount.sessionPubkey.toBase58() !==
    sessionKeypair.publicKey.toBase58()
  ) {
    throw new Error(
      "on-chain session_pubkey does not match the burner keypair"
    );
  }

  const ownerAccountAfterCreate = await getAccount(
    connection,
    ownerTokenAccount
  );
  console.log(
    "owner token account:",
    ownerAccountAfterCreate.amount.toString(),
    "delegate:",
    ownerAccountAfterCreate.delegate?.toBase58() ?? null,
    "delegated amount:",
    ownerAccountAfterCreate.delegatedAmount.toString()
  );
  if (ownerAccountAfterCreate.amount.toString() !== (BUDGET * 10).toString()) {
    throw new Error(
      "funds should never leave the owner's account at creation time"
    );
  }
  if (
    ownerAccountAfterCreate.delegate?.toBase58() !==
    sessionKeypair.publicKey.toBase58()
  ) {
    throw new Error(
      "session key should be the delegate on the owner's own account"
    );
  }

  console.log(
    "\n--- handing the real session secret key to chain-adapters.executeAction (dry run) ---"
  );
  const adapter = getAdapter("solana");
  const swapResult = await adapter.executeAction(
    {
      type: "swap",
      protocol: "jupiter",
      fromToken: {
        mint: "So11111111111111111111111111111111111111112",
        symbol: "SOL",
        decimals: 9,
      },
      toToken: {
        mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
        symbol: "USDC",
        decimals: 6,
      },
      amountBaseUnits: "10000000",
      slippageBps: 50,
    },
    {
      sessionPublicKey: sessionKeypair.publicKey.toBase58(),
      sessionSecretKey: sessionKeypair.secretKey,
      ownerWalletAddress: owner.publicKey.toBase58(),
      rpcUrl: DEVNET_URL,
      dryRun: true,
    }
  );
  console.log("executeAction result (dry run, no real pull):", swapResult);
  if (!swapResult.success || swapResult.txSignature !== null) {
    throw new Error("expected a successful dry run with no tx signature");
  }

  console.log(
    "\n--- pulling from the owner's account via the delegate authority (real on-chain transfer) ---"
  );
  const { transferChecked, getOrCreateAssociatedTokenAccount } = await import(
    "@solana/spl-token"
  );
  const sessionTokenAccount = await getOrCreateAssociatedTokenAccount(
    connection,
    owner,
    mint,
    sessionKeypair.publicKey
  );
  const pullAmount = BUDGET / 2;
  const pullSig = await transferChecked(
    connection,
    owner,
    ownerTokenAccount,
    mint,
    sessionTokenAccount.address,
    sessionKeypair,
    pullAmount,
    DECIMALS
  );
  console.log("delegate pull tx:", pullSig);

  const ownerAccountAfterPull = await getAccount(connection, ownerTokenAccount);
  console.log(
    "owner delegated amount remaining:",
    ownerAccountAfterPull.delegatedAmount.toString()
  );
  if (
    ownerAccountAfterPull.delegatedAmount.toString() !==
    (BUDGET - pullAmount).toString()
  ) {
    throw new Error(
      "delegated amount should decrease by exactly the pulled amount"
    );
  }

  console.log(
    "\n--- revoking the session (clears the delegate immediately) ---"
  );
  const revokeSig = await program.methods
    .revokeSession()
    .accountsPartial({
      owner: owner.publicKey,
      session: sessionPda,
      ownerTokenAccount,
      tokenProgram: TOKEN_PROGRAM_ID,
    })
    .rpc();
  console.log("revoke_session tx:", revokeSig);

  const revokedAccount = await program.account.session.fetch(sessionPda);
  console.log("revoked:", revokedAccount.revoked);
  if (!revokedAccount.revoked)
    throw new Error("expected session to be revoked");

  const ownerAccountAfterRevoke = await getAccount(
    connection,
    ownerTokenAccount
  );
  if (ownerAccountAfterRevoke.delegate !== null) {
    throw new Error("expected the delegate to be cleared after revoke");
  }
  console.log("delegate cleared on the owner's account: confirmed");

  console.log("\n--- closing the revoked session PDA to reclaim its rent ---");
  const closeSig = await program.methods
    .closeSession()
    .accountsPartial({ owner: owner.publicKey, session: sessionPda })
    .rpc();
  console.log("close_session tx:", closeSig);
  const closedAccount = await connection.getAccountInfo(sessionPda);
  if (closedAccount !== null)
    throw new Error("expected the session PDA to be closed");

  console.log(
    "\nAll checks passed. The program and chain-adapters wire together correctly."
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
