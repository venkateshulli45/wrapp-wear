-- Catalog: categories, size charts, products, images and size/colour variants.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'product_status') THEN
    CREATE TYPE "product_status" AS ENUM ('draft', 'active', 'archived');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "category" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "parent_id" uuid REFERENCES "category"("id") ON DELETE SET NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "category_slug_unique" UNIQUE ("slug")
);

CREATE TABLE IF NOT EXISTS "size_chart" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "unit" text DEFAULT 'in' NOT NULL,
  "columns" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "rows" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "how_to_measure" text,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "size_chart_unit_check" CHECK ("unit" IN ('in', 'cm'))
);

CREATE TABLE IF NOT EXISTS "product" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" text NOT NULL,
  "name" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "fabric_details" text DEFAULT '' NOT NULL,
  "wash_care" text DEFAULT '' NOT NULL,
  "category_id" uuid REFERENCES "category"("id") ON DELETE SET NULL,
  "size_chart_id" uuid REFERENCES "size_chart"("id") ON DELETE SET NULL,
  "mrp_paise" integer NOT NULL,
  "price_paise" integer NOT NULL,
  "status" "product_status" DEFAULT 'draft' NOT NULL,
  "is_new_arrival" boolean DEFAULT false NOT NULL,
  "is_best_seller" boolean DEFAULT false NOT NULL,
  "hsn_code" text,
  "gst_rate" integer DEFAULT 5 NOT NULL,
  "weight_grams" integer DEFAULT 400 NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "product_slug_unique" UNIQUE ("slug"),
  CONSTRAINT "product_mrp_paise_check" CHECK ("mrp_paise" >= 0),
  CONSTRAINT "product_price_paise_check" CHECK ("price_paise" >= 0 AND "price_paise" <= "mrp_paise"),
  CONSTRAINT "product_gst_rate_check" CHECK ("gst_rate" BETWEEN 0 AND 28),
  CONSTRAINT "product_weight_grams_check" CHECK ("weight_grams" > 0)
);
CREATE INDEX IF NOT EXISTS "product_status_idx" ON "product" ("status");
CREATE INDEX IF NOT EXISTS "product_category_idx" ON "product" ("category_id");

CREATE TABLE IF NOT EXISTS "product_image" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL REFERENCES "product"("id") ON DELETE CASCADE,
  "url" text NOT NULL,
  "alt" text DEFAULT '' NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL
);
CREATE INDEX IF NOT EXISTS "product_image_product_idx" ON "product_image" ("product_id");

CREATE TABLE IF NOT EXISTS "product_variant" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL REFERENCES "product"("id") ON DELETE CASCADE,
  "size" text NOT NULL,
  "color" text,
  "sku" text NOT NULL,
  "stock_qty" integer DEFAULT 0 NOT NULL,
  "price_override_paise" integer,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "product_variant_sku_unique" UNIQUE ("sku"),
  CONSTRAINT "product_variant_stock_qty_check" CHECK ("stock_qty" >= 0),
  CONSTRAINT "product_variant_price_override_paise_check" CHECK ("price_override_paise" >= 0)
);
CREATE INDEX IF NOT EXISTS "product_variant_product_idx" ON "product_variant" ("product_id");
