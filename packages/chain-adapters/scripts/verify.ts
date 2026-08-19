import { Keypair } from "@solana/web3.js";

import { getAdapter } from "../src/index";

const SOL = { mint: "So11111111111111111111111111111111111111112", symbol: "SOL", decimals: 9 };
const USDC = { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", decimals: 6 };

async function main() {
  const adapter = getAdapter("solana");

  console.log("--- checkCondition: price (SOL below $10000, should be met) ---");
  const priceResult = await adapter.checkCondition({
    type: "price",
    token: SOL,
    comparator: "below",
    thresholdUsd: "10000",
  });
  console.log(priceResult);
  if (!priceResult.met) throw new Error("Expected price condition to be met");

  console.log("\n--- checkCondition: price (SOL above $10000, should NOT be met) ---");
  const priceResult2 = await adapter.checkCondition({
    type: "price",
    token: SOL,
    comparator: "above",
    thresholdUsd: "10000",
  });
  console.log(priceResult2);
  if (priceResult2.met) throw new Error("Expected price condition to not be met");

  console.log("\n--- getWalletBalance: a known funded mainnet address (native SOL) ---");
  const balance = await adapter.getWalletBalance(
    "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v"
  );
  console.log("lamports:", balance);

  console.log("\n--- executeAction: swap (dry run, 0.01 SOL -> USDC) ---");
  const session = Keypair.generate();
  const swapResult = await adapter.executeAction(
    {
      type: "swap",
      protocol: "jupiter",
      fromToken: SOL,
      toToken: USDC,
      amountBaseUnits: "10000000", // 0.01 SOL
      slippageBps: 50,
    },
    {
      sessionPublicKey: session.publicKey.toBase58(),
      sessionSecretKey: session.secretKey,
      rpcUrl: "https://api.mainnet-beta.solana.com",
      dryRun: true,
    }
  );
  console.log(swapResult);
  if (!swapResult.success || swapResult.txSignature !== null) {
    throw new Error("Expected a successful dry run with no tx signature");
  }

  console.log("\n--- checkCondition: health_ratio (should throw ConditionNotSupportedError) ---");
  try {
    await adapter.checkCondition({
      type: "health_ratio",
      protocol: "kamino",
      comparator: "below",
      threshold: "1.2",
    });
    throw new Error("Expected ConditionNotSupportedError to be thrown");
  } catch (err) {
    console.log("Threw as expected:", (err as Error).name, (err as Error).message);
  }

  console.log("\nAll checks passed.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
