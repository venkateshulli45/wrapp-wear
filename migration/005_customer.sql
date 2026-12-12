-- Customer data: saved addresses, wishlist and cart.

CREATE TABLE IF NOT EXISTS "address" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "full_name" text NOT NULL,
  "phone" text NOT NULL,
  "line1" text NOT NULL,
  "line2" text,
  "landmark" text,
  "city" text NOT NULL,
  "district" text NOT NULL,
  "state" text DEFAULT 'Andhra Pradesh' NOT NULL,
  "pincode" text NOT NULL,
  "is_default" boolean DEFAULT false NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "address_pincode_check" CHECK ("pincode" ~ '^[1-9][0-9]{5}$')
);
CREATE INDEX IF NOT EXISTS "address_user_idx" ON "address" ("user_id");

CREATE TABLE IF NOT EXISTS "wishlist_item" (
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "product_id" uuid NOT NULL REFERENCES "product"("id") ON DELETE CASCADE,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "wishlist_item_pk" PRIMARY KEY ("user_id", "product_id")
);

CREATE TABLE IF NOT EXISTS "cart_item" (
  "user_id" text NOT NULL REFERENCES "user"("id") ON DELETE CASCADE,
  "variant_id" uuid NOT NULL REFERENCES "product_variant"("id") ON DELETE CASCADE,
  "quantity" integer NOT NULL,
  "created_at" timestamptz DEFAULT now() NOT NULL,
  "updated_at" timestamptz DEFAULT now() NOT NULL,
  CONSTRAINT "cart_item_pk" PRIMARY KEY ("user_id", "variant_id"),
  CONSTRAINT "cart_item_quantity_check" CHECK ("quantity" BETWEEN 1 AND 10)
);
