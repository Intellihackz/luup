import { tick } from "@luuup/keeper-core";

const POLL_INTERVAL_MS = Number(process.env.POLL_INTERVAL_MS ?? 15_000);

async function main() {
  console.log(
    `[keeper] starting, polling every ${POLL_INTERVAL_MS}ms (dry run: ${process.env.KEEPER_DRY_RUN !== "false"})`
  );

  for (;;) {
    const startedAt = Date.now();
    try {
      await tick();
    } catch (err) {
      console.error("[keeper] tick failed:", err);
    }
    const elapsed = Date.now() - startedAt;
    const waitMs = Math.max(POLL_INTERVAL_MS - elapsed, 0);
    await new Promise((resolve) => setTimeout(resolve, waitMs));
  }
}

main();
