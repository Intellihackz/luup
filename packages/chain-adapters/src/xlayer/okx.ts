import { createHmac } from "node:crypto";

// OKX's DEX Aggregator + Market API (same auth scheme as OKX's main
// exchange API), all under web3.okx.com/api/v6 — the v5 aggregator on
// www.okx.com is deprecated (confirmed live: it now returns code 50050).
// Needs real developer credentials — OKX_API_KEY / OKX_API_SECRET /
// OKX_API_PASSPHRASE.
const BASE_URL = process.env.OKX_API_BASE_URL ?? "https://web3.okx.com";
const API_KEY = process.env.OKX_API_KEY ?? "";
const API_SECRET = process.env.OKX_API_SECRET ?? "";
const API_PASSPHRASE = process.env.OKX_API_PASSPHRASE ?? "";

function sign(timestamp: string, method: string, requestPath: string, body: string): string {
  const prehash = `${timestamp}${method}${requestPath}${body}`;
  return createHmac("sha256", API_SECRET).update(prehash).digest("base64");
}

function authHeaders(method: string, requestPath: string, body = ""): Record<string, string> {
  const timestamp = new Date().toISOString();
  return {
    "OK-ACCESS-KEY": API_KEY,
    "OK-ACCESS-SIGN": sign(timestamp, method, requestPath, body),
    "OK-ACCESS-TIMESTAMP": timestamp,
    "OK-ACCESS-PASSPHRASE": API_PASSPHRASE,
  };
}

async function okxGet<T>(requestPath: string): Promise<T[]> {
  const res = await fetch(`${BASE_URL}${requestPath}`, {
    headers: { "Content-Type": "application/json", ...authHeaders("GET", requestPath) },
  });
  if (!res.ok) {
    throw new Error(`OKX request failed (${res.status}): ${await res.text()}`);
  }
  const body = (await res.json()) as { code: string; msg: string; data: T[] };
  if (body.code !== "0" || !body.data?.length) {
    throw new Error(`OKX request error: ${body.msg || "empty response"}`);
  }
  return body.data;
}

async function okxPost<T>(requestPath: string, payload: unknown): Promise<T[]> {
  const requestBody = JSON.stringify(payload);
  const res = await fetch(`${BASE_URL}${requestPath}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders("POST", requestPath, requestBody) },
    body: requestBody,
  });
  if (!res.ok) {
    throw new Error(`OKX request failed (${res.status}): ${await res.text()}`);
  }
  const body = (await res.json()) as { code: string; msg: string; data: T[] };
  if (body.code !== "0") {
    throw new Error(`OKX request error: ${body.msg || "unknown error"}`);
  }
  return body.data ?? [];
}

interface OkxQuoteToken {
  tokenContractAddress: string;
  tokenSymbol: string;
  tokenUnitPrice: string;
  decimal: string;
}

export interface OkxQuoteResponse {
  chainIndex: string;
  fromToken: OkxQuoteToken;
  toToken: OkxQuoteToken;
  fromTokenAmount: string;
  toTokenAmount: string;
  priceImpactPercent: string;
  estimateGasFee: string;
  [key: string]: unknown;
}

/**
 * Real market quote from OKX's DEX aggregator (`chainIndex` == the chain's
 * numeric chain ID for standard EVM chains, e.g. 196 for X Layer mainnet —
 * confirmed against OKX's own supported-chains list; NOTE X Layer testnet
 * is indexed under chainIndex 1952, not its real chain ID 195).
 */
export async function getQuote(params: {
  chainIndex: number;
  fromTokenAddress: string;
  toTokenAddress: string;
  amountBaseUnits: string;
  slippagePercent?: string;
}): Promise<OkxQuoteResponse> {
  const query = new URLSearchParams({
    chainIndex: String(params.chainIndex),
    fromTokenAddress: params.fromTokenAddress,
    toTokenAddress: params.toTokenAddress,
    amount: params.amountBaseUnits,
    slippagePercent: params.slippagePercent ?? "0.005",
  });
  const [quote] = await okxGet<OkxQuoteResponse>(`/api/v6/dex/aggregator/quote?${query}`);
  return quote;
}

export interface OkxApproveTransaction {
  data: string;
  dexContractAddress: string;
  gasLimit: string;
  gasPrice: string;
}

/** The calldata + spender (dexContractAddress) to approve before calling swap. */
export async function getApproveTransaction(params: {
  chainIndex: number;
  tokenContractAddress: string;
  approveAmount: string;
}): Promise<OkxApproveTransaction> {
  const query = new URLSearchParams({
    chainIndex: String(params.chainIndex),
    tokenContractAddress: params.tokenContractAddress,
    approveAmount: params.approveAmount,
  });
  const [tx] = await okxGet<OkxApproveTransaction>(`/api/v6/dex/aggregator/approve-transaction?${query}`);
  return tx;
}

export interface OkxSwapTx {
  data: string;
  to: string;
  value: string;
  gas: string;
  gasPrice: string;
  maxPriorityFeePerGas?: string;
  minReceiveAmount: string;
}

export interface OkxSwapResponse {
  routerResult: OkxQuoteResponse;
  tx: OkxSwapTx;
}

/** Real, signable swap transaction — `tx` is passed straight to a wallet client's sendTransaction. */
export async function getSwapTransaction(params: {
  chainIndex: number;
  fromTokenAddress: string;
  toTokenAddress: string;
  amountBaseUnits: string;
  userWalletAddress: string;
  slippagePercent?: string;
}): Promise<OkxSwapResponse> {
  const query = new URLSearchParams({
    chainIndex: String(params.chainIndex),
    fromTokenAddress: params.fromTokenAddress,
    toTokenAddress: params.toTokenAddress,
    amount: params.amountBaseUnits,
    userWalletAddress: params.userWalletAddress,
    slippagePercent: params.slippagePercent ?? "0.005",
  });
  const [swap] = await okxGet<OkxSwapResponse>(`/api/v6/dex/aggregator/swap?${query}`);
  return swap;
}

export interface OkxMarketPrice {
  chainIndex: string;
  tokenContractAddress: string;
  time: string;
  price: string;
}

/**
 * OKX's dedicated Market Price API — the real price-condition source (the
 * aggregator quote endpoint above is for swap routing, not price lookup).
 */
export async function getMarketPrice(params: {
  chainIndex: number;
  tokenContractAddress: string;
}): Promise<OkxMarketPrice> {
  const [price] = await okxPost<OkxMarketPrice>("/api/v6/dex/market/price", [
    { chainIndex: String(params.chainIndex), tokenContractAddress: params.tokenContractAddress.toLowerCase() },
  ]);
  return price;
}

export interface OkxTokenBalance {
  chainIndex: string;
  tokenContractAddress: string;
  symbol: string;
  /** Human-readable decimal string (already adjusted for the token's decimals), not base units. */
  balance: string;
  tokenPrice: string;
  isRiskToken: boolean;
}

/**
 * OKX's Balance API — the real data source for the wallet_balance
 * condition. Pass an empty string for tokenContractAddress to query the
 * chain's native token.
 */
export async function getTokenBalance(params: {
  address: string;
  chainIndex: number;
  tokenContractAddress: string;
}): Promise<OkxTokenBalance | null> {
  const [result] = await okxPost<{ tokenAssets: OkxTokenBalance[] }>(
    "/api/v6/dex/balance/token-balances-by-address",
    {
      address: params.address,
      tokenContractAddresses: [
        {
          chainIndex: String(params.chainIndex),
          tokenContractAddress: params.tokenContractAddress ? params.tokenContractAddress.toLowerCase() : "",
        },
      ],
    }
  );
  return result?.tokenAssets?.[0] ?? null;
}
