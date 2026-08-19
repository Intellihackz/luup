const SWAP_BASE_URL = process.env.JUPITER_SWAP_BASE_URL ?? "https://lite-api.jup.ag/swap/v1";
const PRICE_BASE_URL = process.env.JUPITER_PRICE_BASE_URL ?? "https://lite-api.jup.ag/price/v3";
const API_KEY = process.env.JUPITER_API_KEY;

function headers(): Record<string, string> {
  return API_KEY ? { "x-api-key": API_KEY } : {};
}

export interface JupiterQuoteResponse {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold: string;
  priceImpactPct: string;
  slippageBps: number;
  routePlan: unknown[];
  [key: string]: unknown;
}

export async function getQuote(params: {
  inputMint: string;
  outputMint: string;
  amountBaseUnits: string;
  slippageBps: number;
}): Promise<JupiterQuoteResponse> {
  const url = new URL(`${SWAP_BASE_URL}/quote`);
  url.searchParams.set("inputMint", params.inputMint);
  url.searchParams.set("outputMint", params.outputMint);
  url.searchParams.set("amount", params.amountBaseUnits);
  url.searchParams.set("slippageBps", String(params.slippageBps));

  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    throw new Error(`Jupiter quote failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as JupiterQuoteResponse;
}

export async function getSwapTransaction(params: {
  quoteResponse: JupiterQuoteResponse;
  userPublicKey: string;
}): Promise<{ swapTransaction: string }> {
  const res = await fetch(`${SWAP_BASE_URL}/swap`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers() },
    body: JSON.stringify({
      quoteResponse: params.quoteResponse,
      userPublicKey: params.userPublicKey,
      wrapAndUnwrapSol: true,
    }),
  });
  if (!res.ok) {
    throw new Error(`Jupiter swap build failed (${res.status}): ${await res.text()}`);
  }
  return (await res.json()) as { swapTransaction: string };
}

export interface JupiterPriceEntry {
  usdPrice: number;
  decimals: number;
}

export async function getPrices(
  mints: string[]
): Promise<Record<string, JupiterPriceEntry>> {
  const url = new URL(PRICE_BASE_URL);
  url.searchParams.set("ids", mints.join(","));

  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    throw new Error(`Jupiter price lookup failed (${res.status}): ${await res.text()}`);
  }
  const data = (await res.json()) as Record<
    string,
    { usdPrice: number; decimals: number }
  >;
  return data;
}
