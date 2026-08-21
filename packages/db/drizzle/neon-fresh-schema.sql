-- Fresh-schema script for a brand-new, empty Neon database — equivalent
-- end state of migrations 0000-0005, written as direct CREATEs instead of
-- the incremental ALTER TYPE / ALTER TABLE history, since there's no
-- existing data to preserve. Paste this whole thing into Neon's SQL editor
-- and run it once.

CREATE TYPE "public"."action_type" AS ENUM('swap', 'repay', 'rotate_yield', 'top_up', 'send');
CREATE TYPE "public"."agent_status" AS ENUM('active', 'paused', 'revoked');
CREATE TYPE "public"."chain" AS ENUM('solana', 'xlayer', 'xlayer-mainnet');
CREATE TYPE "public"."condition_type" AS ENUM('price', 'wallet_balance', 'health_ratio', 'yield_rate', 'time');
CREATE TYPE "public"."execution_status" AS ENUM('success', 'failed', 'not_implemented', 'skipped_unsupported');
CREATE TYPE "public"."trigger_mode" AS ENUM('once', 'repeat');

CREATE TABLE "agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_wallet" text NOT NULL,
	"chain" "chain" NOT NULL,
	"name" text NOT NULL,
	"condition_type" "condition_type" NOT NULL,
	"condition_params" jsonb NOT NULL,
	"action_type" "action_type" NOT NULL,
	"action_params" jsonb NOT NULL,
	"source_prompt" text,
	"status" "agent_status" DEFAULT 'active' NOT NULL,
	"trigger_mode" "trigger_mode" DEFAULT 'once' NOT NULL,
	"last_condition_met" boolean DEFAULT false NOT NULL,
	"session_pubkey" text NOT NULL,
	"last_checked_at" timestamp with time zone,
	"last_triggered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "executions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_id" uuid NOT NULL,
	"status" "execution_status" NOT NULL,
	"tx_signature" text,
	"observed_value" jsonb,
	"error_message" text,
	"executed_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_wallet" text NOT NULL,
	"session_pubkey" text NOT NULL,
	"encrypted_secret_key" text NOT NULL,
	"allowed_actions" integer NOT NULL,
	"budget_base_units" text NOT NULL,
	"expiry" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"swept_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_session_pubkey_unique" UNIQUE("session_pubkey")
);

ALTER TABLE "executions" ADD CONSTRAINT "executions_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;
CREATE INDEX "agents_owner_wallet_idx" ON "agents" USING btree ("owner_wallet");
CREATE INDEX "agents_status_idx" ON "agents" USING btree ("status");
CREATE INDEX "executions_agent_id_idx" ON "executions" USING btree ("agent_id");
