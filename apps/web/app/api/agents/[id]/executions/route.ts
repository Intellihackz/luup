import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";

import { executions, getDb } from "@luuup/db";

export async function GET(
  _request: Request,
  ctx: RouteContext<"/api/agents/[id]/executions">
) {
  const { id } = await ctx.params;
  const db = getDb();
  const rows = await db
    .select()
    .from(executions)
    .where(eq(executions.agentId, id))
    .orderBy(desc(executions.executedAt));

  return NextResponse.json({ executions: rows });
}
