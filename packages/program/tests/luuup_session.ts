import * as anchor from "@anchor-lang/core";
import { Program, BN } from "@anchor-lang/core";
import { Keypair, PublicKey } from "@solana/web3.js";
import {
  TOKEN_PROGRAM_ID,
  createMint,
  createAssociatedTokenAccount,
  mintTo,
  getAccount,
} from "@solana/spl-token";
import { assert } from "chai";

import { LuuupSession } from "../target/types/luuup_session";

describe("luuup_session", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.luuupSession as Program<LuuupSession>;
  const owner = (provider.wallet as anchor.Wallet).payer;
  const sessionKeypair = Keypair.generate();

  const DECIMALS = 6;
  const BUDGET = 1_000_000; // 1 token at 6 decimals

  let mint: PublicKey;
  let ownerTokenAccount: PublicKey;

  function findSessionPda(ownerPk: PublicKey, sessionPk: PublicKey) {
    return PublicKey.findProgramAddressSync(
      [Buffer.from("session"), ownerPk.toBuffer(), sessionPk.toBuffer()],
      program.programId
    );
  }

  before(async () => {
    mint = await createMint(
      provider.connection,
      owner,
      owner.publicKey,
      null,
      DECIMALS
    );
    ownerTokenAccount = await createAssociatedTokenAccount(
      provider.connection,
      owner,
      mint,
      owner.publicKey
    );
    await mintTo(
      provider.connection,
      owner,
      mint,
      ownerTokenAccount,
      owner,
      BUDGET * 10
    );
  });

  it("creates a session and delegates a spending budget on the owner's own account", async () => {
    const [sessionPda] = findSessionPda(
      owner.publicKey,
      sessionKeypair.publicKey
    );
    const expiry = new BN(Math.floor(Date.now() / 1000) + 3600);

    await program.methods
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

    const sessionAccount = await program.account.session.fetch(sessionPda);
    assert.equal(sessionAccount.owner.toBase58(), owner.publicKey.toBase58());
    assert.equal(
      sessionAccount.sessionPubkey.toBase58(),
      sessionKeypair.publicKey.toBase58()
    );
    assert.equal(sessionAccount.allowedActions, 1);
    assert.equal(sessionAccount.revoked, false);
    assert.equal(sessionAccount.budget.toString(), BUDGET.toString());

    // Funds stay in the owner's own account — only a delegate allowance
    // moves, nothing is transferred out at session-creation time.
    const ownerAccountInfo = await getAccount(
      provider.connection,
      ownerTokenAccount
    );
    assert.equal(ownerAccountInfo.amount.toString(), (BUDGET * 10).toString());
    assert.equal(
      ownerAccountInfo.delegate?.toBase58(),
      sessionKeypair.publicKey.toBase58()
    );
    assert.equal(
      ownerAccountInfo.delegatedAmount.toString(),
      BUDGET.toString()
    );
  });

  it("lets the delegate pull up to the approved budget from the owner's account", async () => {
    const { transferChecked, getOrCreateAssociatedTokenAccount } = await import(
      "@solana/spl-token"
    );
    const sessionTokenAccount = await getOrCreateAssociatedTokenAccount(
      provider.connection,
      owner,
      mint,
      sessionKeypair.publicKey
    );

    const pullAmount = BUDGET / 2;
    await transferChecked(
      provider.connection,
      owner,
      ownerTokenAccount,
      mint,
      sessionTokenAccount.address,
      sessionKeypair,
      pullAmount,
      DECIMALS
    );

    const ownerAccountInfo = await getAccount(
      provider.connection,
      ownerTokenAccount
    );
    assert.equal(
      ownerAccountInfo.delegatedAmount.toString(),
      (BUDGET - pullAmount).toString()
    );

    const sessionAccountInfo = await getAccount(
      provider.connection,
      sessionTokenAccount.address
    );
    assert.equal(sessionAccountInfo.amount.toString(), pullAmount.toString());
  });

  it("revokes the session and clears the delegate on the owner's account", async () => {
    const [sessionPda] = findSessionPda(
      owner.publicKey,
      sessionKeypair.publicKey
    );

    await program.methods
      .revokeSession()
      .accountsPartial({
        owner: owner.publicKey,
        session: sessionPda,
        ownerTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

    const sessionAccount = await program.account.session.fetch(sessionPda);
    assert.equal(sessionAccount.revoked, true);

    const ownerAccountInfo = await getAccount(
      provider.connection,
      ownerTokenAccount
    );
    assert.equal(ownerAccountInfo.delegate, null);
    assert.equal(ownerAccountInfo.delegatedAmount.toString(), "0");
  });

  it("rejects revoking an already-revoked session", async () => {
    const [sessionPda] = findSessionPda(
      owner.publicKey,
      sessionKeypair.publicKey
    );

    try {
      await program.methods
        .revokeSession()
        .accountsPartial({
          owner: owner.publicKey,
          session: sessionPda,
          ownerTokenAccount,
          tokenProgram: TOKEN_PROGRAM_ID,
        })
        .rpc();
      assert.fail("expected revoke to throw");
    } catch (err) {
      assert.include(String(err), "AlreadyRevoked");
    }
  });

  it("rejects closing a session that hasn't been revoked", async () => {
    const liveSession = Keypair.generate();
    const [sessionPda] = findSessionPda(owner.publicKey, liveSession.publicKey);
    const expiry = new BN(Math.floor(Date.now() / 1000) + 3600);

    await program.methods
      .createSession(1, expiry, new BN(BUDGET))
      .accountsPartial({
        owner: owner.publicKey,
        sessionPubkey: liveSession.publicKey,
        session: sessionPda,
        mint,
        ownerTokenAccount,
        tokenProgram: TOKEN_PROGRAM_ID,
      })
      .rpc();

    try {
      await program.methods
        .closeSession()
        .accountsPartial({ owner: owner.publicKey, session: sessionPda })
        .rpc();
      assert.fail("expected close to throw");
    } catch (err) {
      assert.include(String(err), "NotRevoked");
    }
  });

  it("closes a revoked session and reclaims its rent", async () => {
    const [sessionPda] = findSessionPda(
      owner.publicKey,
      sessionKeypair.publicKey
    );

    const before = await provider.connection.getAccountInfo(sessionPda);
    assert.isNotNull(before);

    await program.methods
      .closeSession()
      .accountsPartial({ owner: owner.publicKey, session: sessionPda })
      .rpc();

    const after = await provider.connection.getAccountInfo(sessionPda);
    assert.isNull(after);
  });
});
