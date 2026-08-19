import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";

import { agents, getDb, sessions } from "@luuup/db";

const patchSchema = z.object({
  status: z.enum(["active", "paused", "revoked"]),
});

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/agents/[id]">
) {
  const { id } = await ctx.params;
  const db = getDb();
  const [agent] = await db.select().from(agents).where(eq(agents.id, id));

  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  return NextResponse.json({ agent });
}

// v0 has no request signing/auth: any caller who knows an agent id can
// change its status. Acceptable for a local prototype; the real security
// boundary is the on-chain revoked flag the keeper checks every tick, not
// this endpoint.
export async function PATCH(
  request: Request,
  ctx: RouteContext<"/api/agents/[id]">
) {
  const { id } = await ctx.params;
  const body = await request.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const db = getDb();
  const [agent] = await db
    .update(agents)
    .set({ status: parsed.data.status })
    .where(eq(agents.id, id))
    .returning();

  if (!agent) {
    return NextResponse.json({ error: "Agent not found" }, { status: 404 });
  }

  if (parsed.data.status === "revoked") {
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.sessionPubkey, agent.sessionPubkey));
  }

  return NextResponse.json({ agent });
}
