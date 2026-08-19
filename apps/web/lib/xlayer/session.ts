import { getAddress, parseEther, type WalletClient } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

import { ERC20_ABI } from "@luuup/chain-adapters";

// Same idea as lib/solana/session.ts's SESSION_GAS_LAMPORTS: a small native
// top-up so the session key can pay gas for its own future txs, separate
// from (and much smaller than) the ERC20 spending budget. Mainnet gas costs
// real money, so its top-up is deliberately smaller than testnet's.
const SESSION_GAS_WEI: Record<"testnet" | "mainnet", bigint> = {
  testnet: parseEther("0.002"),
  mainnet: parseEther("0.0003"),
};

export interface CreateXLayerSessionResult {
  approveTxHash: string;
  fundTxHash: string;
  sessionPubkey: string;
  sessionSecretKey: number[];
  expiry: string;
  budgetBaseUnits: string;
}

/**
 * Generates a burner EOA (the session key), has the owner wallet approve it
 * as an ERC20 spender over the fundable token up to `budgetBaseUnits`, and
 * tops it up with a little native OKB for gas. Funds stay in the owner's
 * own wallet the whole time — approve is a delegate allowance, not a
 * transfer — mirroring the Solana build's SPL-delegate session exactly,
 * just with the EVM-native primitive instead of a custom program.
 */
export async function createSession(params: {
  walletClient: WalletClient;
  network: "testnet" | "mainnet";
  tokenAddress: string;
  budgetBaseUnits: string;
  expirySeconds: number;
}): Promise<CreateXLayerSessionResult> {
  const owner = params.walletClient.account;
  if (!owner) throw new Error("Wallet client has no connected account");

  const sessionPrivateKey = generatePrivateKey();
  const sessionAccount = privateKeyToAccount(sessionPrivateKey);

  const approveTxHash = await params.walletClient.writeContract({
    address: getAddress(params.tokenAddress),
    abi: ERC20_ABI,
    functionName: "approve",
    args: [sessionAccount.address, BigInt(params.budgetBaseUnits)],
    chain: params.walletClient.chain,
    account: owner,
  });

  const fundTxHash = await params.walletClient.sendTransaction({
    to: sessionAccount.address,
    value: SESSION_GAS_WEI[params.network],
    chain: params.walletClient.chain,
    account: owner,
  });

  const expiry = new Date(Date.now() + params.expirySeconds * 1000).toISOString();
  const secretKeyBytes = Buffer.from(sessionPrivateKey.slice(2), "hex");

  return {
    approveTxHash,
    fundTxHash,
    sessionPubkey: sessionAccount.address,
    sessionSecretKey: Array.from(secretKeyBytes),
    expiry,
    budgetBaseUnits: params.budgetBaseUnits,
  };
}

/** Real, on-chain, immediate cutoff — same cryptographic property as Solana's revoke. */
export async function revokeSession(params: {
  walletClient: WalletClient;
  sessionPubkey: string;
  tokenAddress: string;
}): Promise<string> {
  const owner = params.walletClient.account;
  if (!owner) throw new Error("Wallet client has no connected account");

  return params.walletClient.writeContract({
    address: getAddress(params.tokenAddress),
    abi: ERC20_ABI,
    functionName: "approve",
    args: [getAddress(params.sessionPubkey), BigInt(0)],
    chain: params.walletClient.chain,
    account: owner,
  });
}
