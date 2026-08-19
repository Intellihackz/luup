import { getAddress, parseEther } from "viem";
import { getPublicClient, getSessionWalletClient, ERC20_ABI, type XLayerNetwork } from "@luuup/chain-adapters";

// Reserved for the sweep transaction's own gas so it doesn't fail trying to
// send its entire balance to zero.
const GAS_RESERVE_WEI = parseEther("0.0005");

/**
 * The real security check for an X Layer agent: how much of the session's
 * funding token the owner has actually approved this session to pull, read
 * live on-chain every tick — same role as Solana's on-chain `revoked` flag.
 * `tokenAddress` is whichever token the session was actually funded in —
 * always the fixed testnet WETH on testnet, or the agent's own
 * action-specific token on mainnet (see tick.ts).
 */
export async function fetchXLayerAllowance(params: {
  ownerWallet: string;
  sessionPubkey: string;
  tokenAddress: string;
  rpcUrl: string;
  network: XLayerNetwork;
}): Promise<bigint> {
  const client = getPublicClient(params.rpcUrl, params.network);
  return client.readContract({
    address: getAddress(params.tokenAddress),
    abi: ERC20_ABI,
    functionName: "allowance",
    args: [getAddress(params.ownerWallet), getAddress(params.sessionPubkey)],
  });
}

/**
 * Sends back whatever native gas top-up (and, if any, leftover funding
 * token) is left in the session wallet once it's revoked/expired — same
 * role as Solana's sweepSessionFunds. On mainnet a leftover token balance
 * would mean a real execution crashed mid-flow before its own sweep step;
 * on testnet there's never a real balance to begin with (execution is
 * always dry-run there).
 */
export async function sweepXLayerSession(params: {
  ownerWallet: string;
  sessionPubkey: string;
  sessionSecretKey: Uint8Array;
  tokenAddress: string;
  rpcUrl: string;
  network: XLayerNetwork;
}): Promise<string | null> {
  const client = getPublicClient(params.rpcUrl, params.network);
  const wallet = getSessionWalletClient(params.rpcUrl, params.sessionSecretKey, params.network);
  const session = wallet.account!;
  const owner = getAddress(params.ownerWallet);

  const tokenBalance = await client
    .readContract({
      address: getAddress(params.tokenAddress),
      abi: ERC20_ABI,
      functionName: "balanceOf",
      args: [session.address],
    })
    .catch(() => BigInt(0));
  if (tokenBalance > BigInt(0)) {
    await wallet.writeContract({
      address: getAddress(params.tokenAddress),
      abi: ERC20_ABI,
      functionName: "transfer",
      args: [owner, tokenBalance],
      chain: wallet.chain,
      account: session,
    });
  }

  const balance = await client.getBalance({ address: session.address });
  if (balance <= GAS_RESERVE_WEI) return tokenBalance > BigInt(0) ? "swept token balance" : null;

  return wallet.sendTransaction({
    to: owner,
    value: balance - GAS_RESERVE_WEI,
    chain: wallet.chain,
    account: session,
  });
}
