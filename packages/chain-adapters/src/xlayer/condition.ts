import { getAddress, parseUnits } from "viem";

import { ConditionNotSupportedError } from "../types";
import type { AgentCondition, ConditionCheckResult, ConditionContext } from "../types";
import { checkTimeCondition } from "../time-condition";
import { getUserAccountData, healthFactorToDecimalString } from "./aave";
import { xlayerMainnet } from "./chains";
import { getPublicClient } from "./connection";
import { ERC20_ABI } from "./erc20";
import { getMarketPrice, getTokenBalance } from "./okx";
import { NATIVE_TOKEN_ADDRESS, findToken, type XLayerNetwork } from "./tokens";

const TESTNET_RPC_URL = process.env.XLAYER_TESTNET_RPC_URL ?? "https://testrpc.xlayer.tech";
const MAINNET_RPC_URL = process.env.XLAYER_MAINNET_RPC_URL ?? "https://rpc.xlayer.tech";

// OKX's own aggregator/balance products index X Layer TESTNET under
// chainIndex 1952 — confirmed live against the aggregator's
// supported-chains list — NOT its real EVM chain ID (195). Mainnet's
// chainIndex does match its real chain ID (196).
const OKX_CHAIN_INDEX: Record<XLayerNetwork, number> = { testnet: 1952, mainnet: xlayerMainnet.id };

function compare(value: number, comparator: "above" | "below", threshold: number) {
  return comparator === "above" ? value > threshold : value < threshold;
}

export async function getWalletBalance(
  address: string,
  tokenAddress?: string,
  network: XLayerNetwork = "testnet"
): Promise<string> {
  const rpcUrl = network === "mainnet" ? MAINNET_RPC_URL : TESTNET_RPC_URL;
  const client = getPublicClient(rpcUrl, network);
  const owner = getAddress(address);

  if (!tokenAddress) {
    const balance = await client.getBalance({ address: owner });
    return balance.toString();
  }

  const balance = await client.readContract({
    address: getAddress(tokenAddress),
    abi: ERC20_ABI,
    functionName: "balanceOf",
    args: [owner],
  });
  return balance.toString();
}

/**
 * Reads a token's real USD price via OKX's dedicated Market Price API,
 * against X Layer MAINNET (chain 196) — real market data, independent of
 * which chain the agent's session lives on.
 */
async function getUsdPrice(tokenAddress: string): Promise<number> {
  const usdt = findToken("USDT");
  if (tokenAddress.toLowerCase() === usdt.mint.toLowerCase()) return 1;

  // The Market Price API prices real ERC20 contracts, not the native-token
  // sentinel address the aggregator accepts — OKB and WOKB trade 1:1, so
  // this substitutes the wrapped contract when pricing native OKB.
  const priceTokenAddress =
    tokenAddress.toLowerCase() === NATIVE_TOKEN_ADDRESS.toLowerCase()
      ? findToken("WOKB").mint
      : tokenAddress;

  const result = await getMarketPrice({
    chainIndex: xlayerMainnet.id,
    tokenContractAddress: priceTokenAddress,
  });
  return Number(result.price);
}

/**
 * Real balance data via OKX's Balance API, for whichever chain the wallet
 * actually lives on. Falls back to a direct RPC read if the OKX call fails
 * for any reason, so the condition still works either way.
 */
async function getWalletBalanceViaOkx(
  address: string,
  tokenAddress: string | undefined,
  decimals: number,
  network: XLayerNetwork
): Promise<string> {
  try {
    const isNative = !tokenAddress || tokenAddress.toLowerCase() === NATIVE_TOKEN_ADDRESS.toLowerCase();
    const result = await getTokenBalance({
      address,
      chainIndex: OKX_CHAIN_INDEX[network],
      tokenContractAddress: isNative ? "" : tokenAddress,
    });
    if (!result) throw new Error("no balance data returned");
    return parseUnits(result.balance, decimals).toString();
  } catch (err) {
    console.warn(`[xlayer] OKX balance lookup failed, falling back to direct RPC read:`, err);
    return getWalletBalance(address, tokenAddress, network);
  }
}

export async function checkCondition(
  condition: AgentCondition,
  network: XLayerNetwork = "testnet",
  context?: ConditionContext
): Promise<ConditionCheckResult> {
  const checkedAt = new Date().toISOString();

  switch (condition.type) {
    case "time":
      return checkTimeCondition(condition, context);

    case "price": {
      const usdPrice = await getUsdPrice(condition.token.mint);
      const threshold = Number(condition.thresholdUsd);
      return {
        met: compare(usdPrice, condition.comparator, threshold),
        observedValue: String(usdPrice),
        checkedAt,
      };
    }

    case "wallet_balance": {
      const balance = await getWalletBalanceViaOkx(
        condition.walletAddress,
        condition.token.mint,
        condition.token.decimals,
        network
      );
      const threshold = Number(condition.thresholdBaseUnits);
      return {
        met: compare(Number(balance), condition.comparator, threshold),
        observedValue: balance,
        checkedAt,
      };
    }

    case "health_ratio": {
      const { healthFactor } = await getUserAccountData(condition.walletAddress);
      const observed = healthFactorToDecimalString(healthFactor);
      const threshold = Number(condition.threshold);
      const value = observed === "Infinity" ? Number.POSITIVE_INFINITY : Number(observed);
      return {
        met: compare(value, condition.comparator, threshold),
        observedValue: observed,
        checkedAt,
      };
    }

    case "yield_rate":
      throw new ConditionNotSupportedError(condition.type);
  }
}
