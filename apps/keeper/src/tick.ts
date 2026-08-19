import { eq } from "drizzle-orm";
import { Keypair } from "@solana/web3.js";

import {
  agents,
  decryptSecretKey,
  executions,
  getDb,
  sessions,
  type executionStatusEnum,
} from "@luuup/db";
import {
  ConditionNotSupportedError,
  NotImplementedActionError,
  getAdapter,
  type AgentAction,
  type AgentCondition,
} from "@luuup/chain-adapters";

import { fetchOnChainSession, getConnection } from "./program-client";
import { sweepSessionFunds } from "./sweep";

const RPC_URL = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const DRY_RUN = process.env.KEEPER_DRY_RUN !== "false";

type ExecutionStatus = (typeof executionStatusEnum.enumValues)[number];
type AgentRow = typeof agents.$inferSelect;

async function recordExecution(params: {
  agentId: string;
  status: ExecutionStatus;
  txSignature?: string | null;
  observedValue?: unknown;
  errorMessage?: string | null;
}) {
  const db = getDb();
  await db.insert(executions).values({
    agentId: params.agentId,
    status: params.status,
    txSignature: params.txSignature ?? null,
    observedValue: params.observedValue ?? null,
    errorMessage: params.errorMessage ?? null,
  });
}

async function processAgent(agent: AgentRow) {
  const db = getDb();
  const [session] = await db
    .select()
    .from(sessions)
    .where(eq(sessions.sessionPubkey, agent.sessionPubkey));

  if (!session) {
    console.warn(`[keeper] agent ${agent.id} has no matching session row, skipping`);
    return;
  }

  const onChain = await fetchOnChainSession(agent.ownerWallet, agent.sessionPubkey);
  if (!onChain) {
    console.warn(`[keeper] agent ${agent.id} session account not found on-chain, skipping`);
    return;
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const expired = onChain.expiry < nowSeconds;

  // On-chain revoked/expiry is the real security boundary, re-checked every
  // tick regardless of what the DB's status column says.
  if ((onChain.revoked || expired) && !session.sweptAt) {
    const sessionKeypair = Keypair.fromSecretKey(decryptSecretKey(session.encryptedSecretKey));
    try {
      const sig = await sweepSessionFunds({
        connection: getConnection(),
        sessionKeypair,
        ownerWallet: agent.ownerWallet,
      });
      await db.update(sessions).set({ sweptAt: new Date() }).where(eq(sessions.id, session.id));
      console.log(
        sig
          ? `[keeper] swept funds for agent ${agent.id}: ${sig}`
          : `[keeper] agent ${agent.id} had nothing left to sweep`
      );
    } catch (err) {
      console.error(`[keeper] failed to sweep agent ${agent.id}:`, err);
    }
  }

  if (onChain.revoked || expired) {
    if (agent.status !== "revoked") {
      await db.update(agents).set({ status: "revoked" }).where(eq(agents.id, agent.id));
    }
    return;
  }

  const adapter = getAdapter(agent.chain);
  const condition = agent.conditionParams as AgentCondition;
  const action = agent.actionParams as AgentAction;

  let conditionResult;
  try {
    conditionResult = await adapter.checkCondition(condition);
  } catch (err) {
    if (err instanceof ConditionNotSupportedError) {
      await recordExecution({ agentId: agent.id, status: "skipped_unsupported", errorMessage: err.message });
      return;
    }
    throw err;
  }

  await db
    .update(agents)
    .set({ lastCheckedAt: new Date(), lastConditionMet: conditionResult.met })
    .where(eq(agents.id, agent.id));

  // "once" fires the first time the condition is met (it self-pauses right
  // after, so there's only ever one first time). "repeat" only fires on the
  // not-met -> met edge, not on every tick the condition stays true.
  const shouldFire =
    agent.triggerMode === "once"
      ? conditionResult.met
      : conditionResult.met && !agent.lastConditionMet;

  if (!shouldFire) return;

  console.log(`[keeper] condition met for agent ${agent.id}, executing action`);
  const sessionSecretKey = decryptSecretKey(session.encryptedSecretKey);

  try {
    const result = await adapter.executeAction(action, {
      sessionPublicKey: agent.sessionPubkey,
      sessionSecretKey,
      ownerWalletAddress: agent.ownerWallet,
      rpcUrl: RPC_URL,
      dryRun: DRY_RUN,
    });

    await recordExecution({
      agentId: agent.id,
      status: result.success ? "success" : "failed",
      txSignature: result.txSignature,
      observedValue: { conditionValue: conditionResult.observedValue, ...result.details },
    });

    if (result.success) {
      await db
        .update(agents)
        .set({
          lastTriggeredAt: new Date(),
          status: agent.triggerMode === "once" ? "paused" : agent.status,
        })
        .where(eq(agents.id, agent.id));
    }
  } catch (err) {
    if (err instanceof NotImplementedActionError) {
      await recordExecution({
        agentId: agent.id,
        status: "not_implemented",
        observedValue: { conditionValue: conditionResult.observedValue },
        errorMessage: err.message,
      });
      return;
    }
    await recordExecution({
      agentId: agent.id,
      status: "failed",
      observedValue: { conditionValue: conditionResult.observedValue },
      errorMessage: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function tick() {
  const db = getDb();
  const activeAgents = await db.select().from(agents).where(eq(agents.status, "active"));

  for (const agent of activeAgents) {
    try {
      await processAgent(agent);
    } catch (err) {
      console.error(`[keeper] agent ${agent.id} tick failed:`, err);
      await recordExecution({
        agentId: agent.id,
        status: "failed",
        errorMessage: err instanceof Error ? err.message : String(err),
      });
    }
  }
}
