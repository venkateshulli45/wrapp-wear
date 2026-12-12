-- Orders, line items, the status timeline, payments, coupon redemptions and refunds.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE "order_status" AS ENUM (
      'pending_payment', 'payment_failed', 'confirmed', 'packed', 'shipped', 'in_transit',
      'out_for_delivery', 'delivered', 'cancelled', 'rto_initiated', 'rto_delivered', 'returned'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_method') THEN
    CREATE TYPE "payment_method" AS ENUM ('prepaid', 'cod');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE "payment_status" AS ENUM (
      'pending', 'paid', 'failed', 'refunded', 'partially_refunded', 'cod_pending', 'cod_collected'
    );
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_event_source') THEN
    CREATE TYPE "order_event_source" AS ENUM ('admin', 'customer', 'system', 'cashfree', 'delhivery');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'delivery_zone') THEN
    CREATE TYPE "delivery_zone" AS ENUM ('A', 'B');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_attempt_status') THEN
    CREATE TYPE "payment_attempt_status" AS ENUM ('created', 'pending', 'success', 'failed', 'cancelled');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'refund_mode') THEN
    CREATE TYPE "refund_mode" AS ENUM ('instant_upi', 'standard', 'cashgram');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'refund_status') THEN
    CREATE TYPE "refund_status" AS ENUM ('pending', 'processing', 'succeeded', 'failed');
  END IF;
END $$;

CREATE SEQUENCE IF NOT EXISTS "order_number_seq";

CREATE TABLE IF NOT EXISTS "order" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_number" text NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE RESTRICT,
  "status" "order_status" DEFAULT 'pending_payment' NOT NULL,
  "payment_method" "payment_method" NOT NULL,
  "payment_status" "payment_status" DEFAULT 'pending' NOT NULL,
  "subtotal_paise" integer NOT NULL,
  "discount_paise" integer DEFAULT 0 NOT NULL,
  "shipping_paise" integer DEFAULT 0 NOT NULL,
  "cod_fee_paise" integer DEFAULT 0 NOT NULL,
  "total_paise" integer NOT NULL,
  "coupon_id" uuid REFERENCES "coupon"("id") ON DELETE SET NULL,
  "shipping_address" jsonb NOT NULL,
  "customer_name" text NOT NULL,
  "customer_phone" text NOT NULL,
  "district" text NOT NULL,
  "zone" "delivery_zone",
  "placed_at" timestamptz DEFAULT now() NOT NULL,
  "delivered_at" timestamptz,
  "cancelled_at" timestamptz,
  "cancel_reason" text,
  "internal_notes" text DEFAULT '' NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "order_order_number_unique" UNIQUE ("order_number"),
  CONSTRAINT "order_amounts_check" CHECK (
    "subtotal_paise" >= 0 AND "discount_paise" >= 0 AND "shipping_paise" >= 0
    AND "cod_fee_paise" >= 0 AND "total_paise" >= 0
  )
);
CREATE INDEX IF NOT EXISTS "order_status_placed_idx" ON "order" ("status", "placed_at");
CREATE INDEX IF NOT EXISTS "order_user_idx" ON "order" ("user_id");
CREATE INDEX IF NOT EXISTS "order_customer_phone_idx" ON "order" ("customer_phone");
CREATE INDEX IF NOT EXISTS "order_placed_idx" ON "order" ("placed_at");

CREATE TABLE IF NOT EXISTS "order_item" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "order"("id") ON DELETE CASCADE,
  "variant_id" uuid NOT NULL REFERENCES "product_variant"("id") ON DELETE RESTRICT,
  "product_name" text NOT NULL,
  "size" text NOT NULL,
  "sku" text NOT NULL,
  "image_url" text,
  "unit_price_paise" integer NOT NULL,
  "quantity" integer NOT NULL,
  "line_total_paise" integer NOT NULL,
  CONSTRAINT "order_item_quantity_check" CHECK ("quantity" > 0),
  CONSTRAINT "order_item_amounts_check" CHECK ("unit_price_paise" >= 0 AND "line_total_paise" >= 0)
);
CREATE INDEX IF NOT EXISTS "order_item_order_idx" ON "order_item" ("order_id");

CREATE TABLE IF NOT EXISTS "order_status_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "order"("id") ON DELETE CASCADE,
  "from_status" "order_status",
  "to_status" "order_status" NOT NULL,
  "source" "order_event_source" NOT NULL,
  "actor_user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "note" text,
  "created_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "order_status_history_order_idx" ON "order_status_history" ("order_id", "created_at");

CREATE TABLE IF NOT EXISTS "payment" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "order"("id") ON DELETE RESTRICT,
  "provider" text DEFAULT 'cashfree' NOT NULL,
  "provider_order_id" text,
  "provider_payment_id" text,
  "method" text,
  "amount_paise" integer NOT NULL,
  "status" "payment_attempt_status" DEFAULT 'created' NOT NULL,
  "raw" jsonb,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "payment_amount_paise_check" CHECK ("amount_paise" >= 0)
);
CREATE INDEX IF NOT EXISTS "payment_order_idx" ON "payment" ("order_id");
CREATE INDEX IF NOT EXISTS "payment_provider_order_idx" ON "payment" ("provider_order_id");

CREATE TABLE IF NOT EXISTS "coupon_redemption" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "coupon_id" uuid NOT NULL REFERENCES "coupon"("id") ON DELETE RESTRICT,
  "order_id" uuid NOT NULL REFERENCES "order"("id") ON DELETE CASCADE,
  "user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "discount_paise" integer NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "coupon_redemption_order_coupon_unique" UNIQUE ("order_id", "coupon_id"),
  CONSTRAINT "coupon_redemption_discount_paise_check" CHECK ("discount_paise" >= 0)
);
CREATE INDEX IF NOT EXISTS "coupon_redemption_coupon_user_idx" ON "coupon_redemption" ("coupon_id", "user_id");

CREATE TABLE IF NOT EXISTS "refund" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "order"("id") ON DELETE RESTRICT,
  "payment_id" uuid REFERENCES "payment"("id") ON DELETE SET NULL,
  "return_request_id" uuid,
  "amount_paise" integer NOT NULL,
  "mode" "refund_mode" NOT NULL,
  "provider_refund_id" text,
  "status" "refund_status" DEFAULT 'pending' NOT NULL,
  "initiated_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "initiated_at" timestamptz DEFAULT now() NOT NULL,
  "completed_at" timestamptz,
  "failure_reason" text,
  CONSTRAINT "refund_amount_paise_check" CHECK ("amount_paise" > 0)
);
CREATE INDEX IF NOT EXISTS "refund_order_idx" ON "refund" ("order_id");
