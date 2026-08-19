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
  xlayerTokens,
  type AgentAction,
  type AgentCondition,
  type Chain,
  type RepayAction,
  type SendAction,
  type SwapAction,
  type XLayerNetwork,
} from "@luuup/chain-adapters";

import { fetchOnChainSession, getConnection } from "./program-client";
import { sweepSessionFunds } from "./sweep";
import { fetchXLayerAllowance, sweepXLayerSession } from "./xlayer-client";

const SOLANA_RPC_URL = process.env.SOLANA_RPC_URL ?? "https://api.devnet.solana.com";
const XLAYER_TESTNET_RPC_URL = process.env.XLAYER_TESTNET_RPC_URL ?? "https://testrpc.xlayer.tech";
const XLAYER_MAINNET_RPC_URL = process.env.XLAYER_MAINNET_RPC_URL ?? "https://rpc.xlayer.tech";
const DRY_RUN = process.env.KEEPER_DRY_RUN !== "false";

type ExecutionStatus = (typeof executionStatusEnum.enumValues)[number];
type AgentRow = typeof agents.$inferSelect;

function rpcUrlForChain(chain: Chain): string {
  if (chain === "xlayer-mainnet") return XLAYER_MAINNET_RPC_URL;
  if (chain === "xlayer") return XLAYER_TESTNET_RPC_URL;
  return SOLANA_RPC_URL;
}

// What token the session's on-chain approval was actually granted in. Send
// executes for real on both networks (no DEX/lending dependency), so it
// always funds in its own token exactly. Swap/repay only execute for real
// on mainnet, funding in whatever the action needs there; testnet is
// dry-run only, so it always funds the fixed WETH testnet deployment
// instead — see lib/xlayer/tokens.ts's sessionTokenAddressFor (same logic,
// web-side).
function xlayerSessionTokenAddress(network: XLayerNetwork, agent: AgentRow): string {
  const action = agent.actionParams as AgentAction;
  if (action.type === "send") return (action as SendAction).token.mint;
  if (network === "testnet") return xlayerTokens.TESTNET_FUNDABLE_TOKEN_ADDRESS;
  if (action.type === "swap") return (action as SwapAction).fromToken.mint;
  return (action as RepayAction).asset.mint;
}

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

  const rpcUrl = rpcUrlForChain(agent.chain);
  const xlayerNetwork: XLayerNetwork | null =
    agent.chain === "xlayer-mainnet" ? "mainnet" : agent.chain === "xlayer" ? "testnet" : null;

  // The real security boundary is chain-specific plumbing that predates the
  // ChainAdapter abstraction (it was never behind it, even for Solana) — see
  // the plan's note on this. Solana checks its on-chain Session PDA's
  // revoked flag + expiry; X Layer has no equivalent program, so its real
  // check is the live ERC20 allowance the owner granted the session, with
  // expiry enforced only in the DB (see xlayer-client.ts).
  let revoked: boolean;
  let expired: boolean;

  if (agent.chain === "solana") {
    const onChain = await fetchOnChainSession(agent.ownerWallet, agent.sessionPubkey);
    if (!onChain) {
      console.warn(`[keeper] agent ${agent.id} session account not found on-chain, skipping`);
      return;
    }
    revoked = onChain.revoked;
    expired = onChain.expiry < Math.floor(Date.now() / 1000);
  } else {
    const tokenAddress = xlayerSessionTokenAddress(xlayerNetwork!, agent);
    const allowance = await fetchXLayerAllowance({
      ownerWallet: agent.ownerWallet,
      sessionPubkey: agent.sessionPubkey,
      tokenAddress,
      rpcUrl,
      network: xlayerNetwork!,
    });
    revoked = allowance === BigInt(0);
    expired = session.expiry.getTime() < Date.now();
  }

  // Re-checked every tick regardless of what the DB's status column says.
  if ((revoked || expired) && !session.sweptAt) {
    try {
      const sig =
        agent.chain === "solana"
          ? await sweepSessionFunds({
              connection: getConnection(),
              sessionKeypair: Keypair.fromSecretKey(decryptSecretKey(session.encryptedSecretKey)),
              ownerWallet: agent.ownerWallet,
            })
          : await sweepXLayerSession({
              ownerWallet: agent.ownerWallet,
              sessionPubkey: agent.sessionPubkey,
              sessionSecretKey: decryptSecretKey(session.encryptedSecretKey),
              tokenAddress: xlayerSessionTokenAddress(xlayerNetwork!, agent),
              rpcUrl,
              network: xlayerNetwork!,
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

  if (revoked || expired) {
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
    conditionResult = await adapter.checkCondition(condition, {
      lastCheckedAt: agent.lastCheckedAt?.toISOString() ?? null,
      lastTriggeredAt: agent.lastTriggeredAt?.toISOString() ?? null,
    });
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

  // Real execution is only ever attempted for Solana mainnet (gated by
  // KEEPER_DRY_RUN) and X Layer mainnet (gated inside executeSwap/executeRepay
  // by which adapter instance this is — see registry.ts). X Layer testnet
  // agents always dry-run regardless of this flag EXCEPT "send", which needs
  // no DEX/lending liquidity and so executes for real on testnet too.
  const dryRun = agent.chain === "xlayer" && action.type !== "send" ? true : DRY_RUN;

  try {
    const result = await adapter.executeAction(action, {
      sessionPublicKey: agent.sessionPubkey,
      sessionSecretKey,
      ownerWalletAddress: agent.ownerWallet,
      rpcUrl,
      dryRun,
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
