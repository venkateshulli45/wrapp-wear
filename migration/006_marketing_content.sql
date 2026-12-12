-- Marketing and content: coupons, home page banners, CMS pages (About, FAQ, policies).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'coupon_kind') THEN
    CREATE TYPE "coupon_kind" AS ENUM ('percent', 'flat');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'banner_placement') THEN
    CREATE TYPE "banner_placement" AS ENUM ('home_hero', 'home_strip');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "coupon" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "code" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "kind" "coupon_kind" NOT NULL,
  "value" integer NOT NULL,
  "max_discount_paise" integer,
  "min_order_paise" integer DEFAULT 0 NOT NULL,
  "starts_at" timestamptz,
  "ends_at" timestamptz,
  "usage_limit" integer,
  "per_user_limit" integer,
  "used_count" integer DEFAULT 0 NOT NULL,
  "prepaid_only" boolean DEFAULT false NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "coupon_code_unique" UNIQUE ("code"),
  CONSTRAINT "coupon_code_upper_check" CHECK ("code" = upper("code")),
  CONSTRAINT "coupon_value_check" CHECK ("value" > 0 AND ("kind" <> 'percent' OR "value" <= 100)),
  CONSTRAINT "coupon_max_discount_paise_check" CHECK ("max_discount_paise" >= 0),
  CONSTRAINT "coupon_min_order_paise_check" CHECK ("min_order_paise" >= 0),
  CONSTRAINT "coupon_used_count_check" CHECK ("used_count" >= 0)
);

CREATE TABLE IF NOT EXISTS "banner" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "title" text NOT NULL,
  "subtitle" text,
  "image_url" text NOT NULL,
  "link_url" text,
  "placement" "banner_placement" DEFAULT 'home_hero' NOT NULL,
  "starts_at" timestamptz,
  "ends_at" timestamptz,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "cms_page" (
  "slug" text PRIMARY KEY NOT NULL,
  "title" text NOT NULL,
  "body_markdown" text DEFAULT '' NOT NULL,
  "updated_by" text REFERENCES "user"("id") ON DELETE SET NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL
);
