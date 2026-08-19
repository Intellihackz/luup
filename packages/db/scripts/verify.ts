import { eq } from "drizzle-orm";

import { agents, decryptSecretKey, encryptSecretKey, executions, getDb, sessions } from "../src/index";

async function main() {
  const db = getDb();

  console.log("--- crypto round trip ---");
  const secretKey = new Uint8Array(64).map((_, i) => i);
  const encrypted = encryptSecretKey(secretKey);
  const decrypted = decryptSecretKey(encrypted);
  if (Buffer.compare(Buffer.from(secretKey), Buffer.from(decrypted)) !== 0) {
    throw new Error("Decrypted secret key does not match original");
  }
  console.log("OK, ciphertext:", encrypted.slice(0, 24) + "...");

  const ownerWallet = "VerifyOwnerWallet1111111111111111111111111";
  const sessionPubkey = "VerifySessionPubkey111111111111111111111111";

  console.log("\n--- insert session ---");
  const [session] = await db
    .insert(sessions)
    .values({
      ownerWallet,
      sessionPubkey,
      encryptedSecretKey: encrypted,
      allowedActions: 1, // swap
      expiry: new Date(Date.now() + 1000 * 60 * 60 * 24),
    })
    .returning();
  console.log(session);

  console.log("\n--- insert agent ---");
  const [agent] = await db
    .insert(agents)
    .values({
      ownerWallet,
      chain: "solana",
      name: "Verify agent",
      conditionType: "price",
      conditionParams: { token: { mint: "So11...", symbol: "SOL" }, comparator: "below", thresholdUsd: "100" },
      actionType: "swap",
      actionParams: { fromToken: "SOL", toToken: "USDC", amountBaseUnits: "10000000" },
      sessionPubkey,
    })
    .returning();
  console.log(agent);

  console.log("\n--- insert execution ---");
  const [execution] = await db
    .insert(executions)
    .values({
      agentId: agent.id,
      status: "success",
      txSignature: "verify-fake-signature",
      observedValue: { price: 75.5 },
    })
    .returning();
  console.log(execution);

  console.log("\n--- query agent with owner filter ---");
  const found = await db.select().from(agents).where(eq(agents.ownerWallet, ownerWallet));
  console.log(`found ${found.length} agent(s)`);
  if (found.length !== 1) throw new Error("Expected exactly 1 agent");

  console.log("\n--- cleanup ---");
  await db.delete(executions).where(eq(executions.agentId, agent.id));
  await db.delete(agents).where(eq(agents.id, agent.id));
  await db.delete(sessions).where(eq(sessions.id, session.id));
  console.log("Cleaned up.");

  console.log("\nAll checks passed.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
