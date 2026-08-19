import { PublicKey } from "@solana/web3.js";
import { getAssociatedTokenAddress, getAccount } from "@solana/spl-token";

import { ConditionNotSupportedError } from "../types";
import type { AgentCondition, ConditionCheckResult, ConditionContext } from "../types";
import { checkTimeCondition } from "../time-condition";
import { getConnection } from "./connection";
import { getPrices } from "./jupiter";

const NATIVE_SOL_MINT = "So11111111111111111111111111111111111111112";
const DEFAULT_RPC_URL =
  process.env.SOLANA_RPC_URL ?? "https://api.mainnet-beta.solana.com";

function compare(value: number, comparator: "above" | "below", threshold: number) {
  return comparator === "above" ? value > threshold : value < threshold;
}

export async function getWalletBalance(
  address: string,
  mint?: string,
  rpcUrl: string = DEFAULT_RPC_URL
): Promise<string> {
  const connection = getConnection(rpcUrl);
  const owner = new PublicKey(address);

  if (!mint || mint === NATIVE_SOL_MINT) {
    const lamports = await connection.getBalance(owner);
    return String(lamports);
  }

  const mintKey = new PublicKey(mint);
  const ata = await getAssociatedTokenAddress(mintKey, owner);
  try {
    const account = await getAccount(connection, ata);
    return account.amount.toString();
  } catch {
    return "0";
  }
}

export async function checkCondition(
  condition: AgentCondition,
  context?: ConditionContext
): Promise<ConditionCheckResult> {
  const checkedAt = new Date().toISOString();

  switch (condition.type) {
    case "time":
      return checkTimeCondition(condition, context);

    case "price": {
      const prices = await getPrices([condition.token.mint]);
      const entry = prices[condition.token.mint];
      if (!entry) {
        throw new Error(`No price data returned for mint ${condition.token.mint}`);
      }
      const threshold = Number(condition.thresholdUsd);
      return {
        met: compare(entry.usdPrice, condition.comparator, threshold),
        observedValue: String(entry.usdPrice),
        checkedAt,
      };
    }

    case "wallet_balance": {
      const balance = await getWalletBalance(
        condition.walletAddress,
        condition.token.mint
      );
      const threshold = Number(condition.thresholdBaseUnits);
      return {
        met: compare(Number(balance), condition.comparator, threshold),
        observedValue: balance,
        checkedAt,
      };
    }

    case "health_ratio":
    case "yield_rate":
      throw new ConditionNotSupportedError(condition.type);
  }
}
