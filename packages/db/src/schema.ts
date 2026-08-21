import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

export const chainEnum = pgEnum("chain", ["solana", "xlayer", "xlayer-mainnet"]);

export const conditionTypeEnum = pgEnum("condition_type", [
  "price",
  "wallet_balance",
  "health_ratio",
  "yield_rate",
  "time",
]);

export const actionTypeEnum = pgEnum("action_type", [
  "swap",
  "repay",
  "rotate_yield",
  "top_up",
  "send",
]);

export const agentStatusEnum = pgEnum("agent_status", [
  "active",
  "paused",
  "revoked",
]);

// "once": auto-pauses after the first successful execution.
// "repeat": edge-triggered — only fires again when the condition transitions
// from not-met back to met, not on every tick it stays true.
export const triggerModeEnum = pgEnum("trigger_mode", ["once", "repeat"]);

export const executionStatusEnum = pgEnum("execution_status", [
  "success",
  "failed",
  "not_implemented",
  "skipped_unsupported",
]);

export const sessions = pgTable("sessions", {
  id: uuid("id").primaryKey().defaultRandom(),
  ownerWallet: text("owner_wallet").notNull(),
  sessionPubkey: text("session_pubkey").notNull().unique(),
  // AES-256-GCM ciphertext (base64), see src/crypto.ts. Never stored in plaintext.
  encryptedSecretKey: text("encrypted_secret_key").notNull(),
  // Bitflags: swap=1, repay=2, rotate_yield=4, top_up=8.
  allowedActions: integer("allowed_actions").notNull(),
  // The SPL delegate allowance approved on the owner's own token account at
  // creation time (base units). Funds stay in the owner's wallet; the
  // keeper pulls only what each execution needs, up to this cap.
  budgetBaseUnits: text("budget_base_units").notNull(),
  expiry: timestamp("expiry", { withTimezone: true }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
  sweptAt: timestamp("swept_at", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const agents = pgTable(
  "agents",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ownerWallet: text("owner_wallet").notNull(),
    chain: chainEnum("chain").notNull(),
    name: text("name").notNull(),
    conditionType: conditionTypeEnum("condition_type").notNull(),
    conditionParams: jsonb("condition_params").notNull(),
    actionType: actionTypeEnum("action_type").notNull(),
    actionParams: jsonb("action_params").notNull(),
    // The raw natural-language prompt that produced this agent's config, if
    // it was created through the chat entry point instead of the drag-and-drop
    // builder. Null for visually-built agents. Reference/debugging only —
    // never read by the keeper.
    sourcePrompt: text("source_prompt"),
    status: agentStatusEnum("status").notNull().default("active"),
    triggerMode: triggerModeEnum("trigger_mode").notNull().default("once"),
    // Tracks the condition's met/not-met state as of the last tick, so
    // "repeat" mode can detect the not-met -> met edge instead of re-firing
    // every tick the condition stays true.
    lastConditionMet: boolean("last_condition_met").notNull().default(false),
    // Denormalized on purpose: v0 is one session per agent, so this avoids a
    // join on every keeper tick. sessions.sessionPubkey is the source of truth.
    sessionPubkey: text("session_pubkey").notNull(),
    lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
    lastTriggeredAt: timestamp("last_triggered_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("agents_owner_wallet_idx").on(table.ownerWallet),
    index("agents_status_idx").on(table.status),
  ]
);

export const executions = pgTable(
  "executions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    agentId: uuid("agent_id")
      .notNull()
      .references(() => agents.id, { onDelete: "cascade" }),
    status: executionStatusEnum("status").notNull(),
    txSignature: text("tx_signature"),
    observedValue: jsonb("observed_value"),
    errorMessage: text("error_message"),
    executedAt: timestamp("executed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("executions_agent_id_idx").on(table.agentId)]
);
