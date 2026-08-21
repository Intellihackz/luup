import { NextResponse, type NextRequest } from "next/server";
import { desc, eq } from "drizzle-orm";

import { agents, encryptSecretKey, getDb, sessions } from "@luuup/db";
import { createAgentRequestSchema } from "@luuup/chain-adapters";

export async function GET(request: NextRequest) {
  const ownerWallet = request.nextUrl.searchParams.get("ownerWallet");
  if (!ownerWallet) {
    return NextResponse.json({ error: "ownerWallet is required" }, { status: 400 });
  }

  const db = getDb();
  const rows = await db
    .select()
    .from(agents)
    .where(eq(agents.ownerWallet, ownerWallet))
    .orderBy(desc(agents.createdAt));

  return NextResponse.json({ agents: rows });
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const parsed = createAgentRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid request", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const db = getDb();

  // This is the one moment the raw session secret key exists outside encrypted
  // storage: it arrives here over HTTPS from the client that just generated it,
  // gets encrypted immediately below, and is discarded from memory afterward.
  const encryptedSecretKey = encryptSecretKey(new Uint8Array(input.sessionSecretKey));

  const [session] = await db
    .insert(sessions)
    .values({
      ownerWallet: input.ownerWallet,
      sessionPubkey: input.sessionPubkey,
      encryptedSecretKey,
      allowedActions: input.allowedActions,
      budgetBaseUnits: input.budgetBaseUnits,
      expiry: new Date(input.expiry),
    })
    .returning();

  const [agent] = await db
    .insert(agents)
    .values({
      ownerWallet: input.ownerWallet,
      chain: input.chain,
      name: input.name,
      conditionType: input.condition.type,
      conditionParams: input.condition,
      actionType: input.action.type,
      actionParams: input.action,
      sourcePrompt: input.sourcePrompt ?? null,
      triggerMode: input.triggerMode,
      sessionPubkey: session.sessionPubkey,
    })
    .returning();

  return NextResponse.json({ agent }, { status: 201 });
}
