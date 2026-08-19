import { getAddress } from "viem";

import { getMainnetReadClient } from "./connection";

// Verified directly from aave-dao/aave-address-book's AaveV3XLayer.sol
// (X Layer mainnet, ~$78M TVL per DefiLlama at the time this was pulled).
export const AAVE_XLAYER_POOL = getAddress("0xE3F3Caefdd7180F884c01E57f65Df979Af84f116");

const POOL_ABI = [
  {
    type: "function",
    name: "getUserAccountData",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [
      { name: "totalCollateralBase", type: "uint256" },
      { name: "totalDebtBase", type: "uint256" },
      { name: "availableBorrowsBase", type: "uint256" },
      { name: "currentLiquidationThreshold", type: "uint256" },
      { name: "ltv", type: "uint256" },
      { name: "healthFactor", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "repay",
    stateMutability: "nonpayable",
    inputs: [
      { name: "asset", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "interestRateMode", type: "uint256" },
      { name: "onBehalfOf", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

export { POOL_ABI };

// Stable-rate borrowing is gone in modern Aave v3.x deployments; variable is
// the only real rate mode left.
export const VARIABLE_RATE_MODE = BigInt(2);

export interface AaveAccountData {
  totalCollateralBase: bigint;
  totalDebtBase: bigint;
  healthFactor: bigint;
}

/** Reads the owner's real Aave position on X Layer MAINNET (free, read-only). */
export async function getUserAccountData(ownerAddress: string): Promise<AaveAccountData> {
  const client = getMainnetReadClient();
  const [totalCollateralBase, totalDebtBase, , , , healthFactor] = await client.readContract({
    address: AAVE_XLAYER_POOL,
    abi: POOL_ABI,
    functionName: "getUserAccountData",
    args: [getAddress(ownerAddress)],
  });
  return { totalCollateralBase, totalDebtBase, healthFactor };
}

/** healthFactor is 1e18-scaled; uint256 max means "no debt, no liquidation risk". */
export function healthFactorToDecimalString(healthFactor: bigint): string {
  const UINT256_MAX = BigInt(2) ** BigInt(256) - BigInt(1);
  if (healthFactor === UINT256_MAX) return "Infinity";
  return (Number(healthFactor) / 1e18).toString();
}
