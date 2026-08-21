import { tick } from "@luuup/keeper-core";

tick()
  .then(() => {
    console.log("[keeper] tick complete");
    process.exit(0);
  })
  .catch((err) => {
    console.error("[keeper] tick failed:", err);
    process.exit(1);
  });
