import { NextResponse, type NextRequest } from "next/server";
import { tick } from "@luuup/keeper-core";

// Runs one full keeper pass (checks every active agent's condition, fires
// its action if triggered) — same tick() the standalone apps/keeper process
// runs in a loop. Hit on a schedule by an external pinger (e.g. cron-job.org)
// since Vercel Hobby's own Cron feature is capped at once/day. Deliberately
// the ONLY scheduled trigger — see .github/workflows/keeper.yml's comment on
// why that one dropped its schedule (two concurrent tickers can race the
// same agent and double-fire a real transaction).
export const maxDuration = 60;

function isAuthorized(request: NextRequest): boolean {
  const expected = process.env.KEEPER_CRON_SECRET;
  if (!expected) return false;
  const provided = request.nextUrl.searchParams.get("secret") ?? request.headers.get("x-keeper-secret");
  return provided === expected;
}

export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    await tick();
    return NextResponse.json({ ok: true, tickedAt: new Date().toISOString() });
  } catch (err) {
    console.error("[api/keeper/tick] tick failed:", err);
    return NextResponse.json({ error: "Tick failed" }, { status: 500 });
  }
}
