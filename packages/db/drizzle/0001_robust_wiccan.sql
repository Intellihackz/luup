CREATE TYPE "public"."trigger_mode" AS ENUM('once', 'repeat');--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "trigger_mode" "trigger_mode" DEFAULT 'once' NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "last_condition_met" boolean DEFAULT false NOT NULL;