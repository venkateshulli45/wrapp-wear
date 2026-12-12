-- Admin and system tables: staff invites, audit log, settings, external app integrations, webhook log.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'integration_provider') THEN
    CREATE TYPE "integration_provider" AS ENUM ('cashfree', 'delhivery', 'sms');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'integration_mode') THEN
    CREATE TYPE "integration_mode" AS ENUM ('sandbox', 'live');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "staff_invitation" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "email" text NOT NULL,
  "role" text NOT NULL,
  "token_hash" text NOT NULL,
  "invited_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "expires_at" timestamptz NOT NULL,
  "accepted_at" timestamptz,
  "revoked_at" timestamptz,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "staff_invitation_token_hash_unique" UNIQUE ("token_hash"),
  CONSTRAINT "staff_invitation_role_check"
    CHECK ("role" IN ('super_admin', 'admin', 'order_manager', 'catalog_manager', 'support'))
);
CREATE INDEX IF NOT EXISTS "staff_invitation_email_idx" ON "staff_invitation" ("email");

CREATE TABLE IF NOT EXISTS "audit_log" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "actor_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "action" text NOT NULL,
  "entity_type" text NOT NULL,
  "entity_id" text,
  "before" jsonb,
  "after" jsonb,
  "ip" text,
  "user_agent" text,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "audit_log_entity_idx" ON "audit_log" ("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "audit_log_actor_idx" ON "audit_log" ("actor_user_id", "created_at");
CREATE INDEX IF NOT EXISTS "audit_log_created_idx" ON "audit_log" ("created_at");

CREATE TABLE IF NOT EXISTS "app_setting" (
  "key" text PRIMARY KEY NOT NULL,
  "value" jsonb NOT NULL,
  "updated_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "integration" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" "integration_provider" NOT NULL,
  "mode" "integration_mode" DEFAULT 'sandbox' NOT NULL,
  "is_enabled" boolean DEFAULT false NOT NULL,
  "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "secrets_ciphertext" text,
  "secrets_hint" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "last_tested_at" timestamptz,
  "last_test_ok" boolean,
  "last_test_message" text,
  "updated_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "integration_provider_unique" UNIQUE ("provider")
);

CREATE TABLE IF NOT EXISTS "webhook_event" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "provider" "integration_provider" NOT NULL,
  "external_event_id" text NOT NULL,
  "event_type" text,
  "payload" jsonb NOT NULL,
  "signature_valid" boolean NOT NULL,
  "received_at" timestamptz DEFAULT now() NOT NULL,
  "processed_at" timestamptz,
  "error" text,
  CONSTRAINT "webhook_event_provider_external_id_unique" UNIQUE ("provider", "external_event_id")
);
