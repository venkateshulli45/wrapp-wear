-- Shipping and returns: shipments with scan events, PIN code cache, return requests.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shipment_direction') THEN
    CREATE TYPE "shipment_direction" AS ENUM ('forward', 'return');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'carrier') THEN
    CREATE TYPE "carrier" AS ENUM ('delhivery', 'local');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'return_status') THEN
    CREATE TYPE "return_status" AS ENUM (
      'requested', 'approved', 'rejected', 'pickup_scheduled', 'picked_up', 'received', 'refunded'
    );
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "return_request" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "order"("id") ON DELETE RESTRICT,
  "user_id" text REFERENCES "user"("id") ON DELETE SET NULL,
  "status" "return_status" DEFAULT 'requested' NOT NULL,
  "reason" text NOT NULL,
  "customer_note" text,
  "qc_passed" boolean,
  "refund_mode" "refund_mode",
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "return_request_order_idx" ON "return_request" ("order_id");
CREATE INDEX IF NOT EXISTS "return_request_status_idx" ON "return_request" ("status");

CREATE TABLE IF NOT EXISTS "return_item" (
  "return_request_id" uuid NOT NULL REFERENCES "return_request"("id") ON DELETE CASCADE,
  "order_item_id" uuid NOT NULL REFERENCES "order_item"("id") ON DELETE RESTRICT,
  "quantity" integer NOT NULL,
  CONSTRAINT "return_item_pk" PRIMARY KEY ("return_request_id", "order_item_id"),
  CONSTRAINT "return_item_quantity_check" CHECK ("quantity" > 0)
);

CREATE TABLE IF NOT EXISTS "shipment" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "order"("id") ON DELETE RESTRICT,
  "return_request_id" uuid REFERENCES "return_request"("id") ON DELETE SET NULL,
  "direction" "shipment_direction" DEFAULT 'forward' NOT NULL,
  "carrier" "carrier" DEFAULT 'delhivery' NOT NULL,
  "awb" text,
  "status" text DEFAULT 'created' NOT NULL,
  "last_scan_status" text,
  "last_scan_location" text,
  "last_scan_at" timestamptz,
  "expected_delivery_date" date,
  "label_url" text,
  "cod_amount_paise" integer DEFAULT 0 NOT NULL,
  "weight_grams" integer,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "shipment_awb_unique" UNIQUE ("awb"),
  CONSTRAINT "shipment_cod_amount_paise_check" CHECK ("cod_amount_paise" >= 0)
);
CREATE INDEX IF NOT EXISTS "shipment_order_idx" ON "shipment" ("order_id");

CREATE TABLE IF NOT EXISTS "shipment_event" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "shipment_id" uuid NOT NULL REFERENCES "shipment"("id") ON DELETE CASCADE,
  "status" text NOT NULL,
  "status_code" text DEFAULT '' NOT NULL,
  "location" text,
  "scanned_at" timestamptz NOT NULL,
  "raw" jsonb,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "shipment_event_unique" UNIQUE ("shipment_id", "scanned_at", "status_code")
);

CREATE TABLE IF NOT EXISTS "pincode_serviceability" (
  "pincode" text PRIMARY KEY NOT NULL,
  "is_serviceable" boolean NOT NULL,
  "cod_available" boolean DEFAULT false NOT NULL,
  "prepaid_available" boolean DEFAULT false NOT NULL,
  "district" text,
  "zone" "delivery_zone",
  "checked_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "pincode_serviceability_pincode_check" CHECK ("pincode" ~ '^[1-9][0-9]{5}$')
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'refund_return_request_id_fk') THEN
    ALTER TABLE "refund" ADD CONSTRAINT "refund_return_request_id_fk"
      FOREIGN KEY ("return_request_id") REFERENCES "return_request"("id") ON DELETE SET NULL;
  END IF;
END $$;
