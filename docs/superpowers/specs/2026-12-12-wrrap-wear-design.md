# Wrrap Wear — DB design, roles, and end-to-end build plan

## Context

`wrap_wear` is today a clean starter: Next.js 16 + PostgreSQL + Drizzle + Better Auth (email/password) + shadcn/ui, with SQL migrations in `migration/` as the source of truth and `lib/db/schema.ts` as the typed mirror. Nothing store-specific exists yet.

The `docs/` folder describes the business: a premium clothing store in Visakhapatnam, prepaid payments through **Cashfree** and COD through **Delhivery**, deliveries to 5 districts (Zone A: VSKP; Zone B: VZM, SKLM, East/West Godavari), PIN-code check before payment, coupons, wishlist, size charts, fabric and wash/care info, returns refunded within 3 hours of pickup (instant UPI / standard / Cashgram for COD), hosting on a Hostinger VPS.

The user wants the full store planned end to end, with the **admin config area built first**:
1. **User access management** (staff + customers, roles, ban, invite)
2. **Session control** (see and revoke sessions, session policy)
3. **Settings page for external apps** (Cashfree, Delhivery; SMS placeholder)
4. **Order tracking** page for admins

Decisions made with the user:
- Roles: **Owner + staff roles** (Super Admin, Admin, Order Manager, Catalog Manager, Support) + Customer.
- Scope: **full store, admin first**, in phases.
- External-app keys: **entered in the admin page, encrypted in the DB**.
- **No SMS for now.** Customers sign in with **mobile number + password** (my call); an OTP hook is left in place so SMS can be switched on later from Settings.

---

## 1. Roles and permissions

Roles are defined **in code** (one permission matrix, type-checked, tested) and stored on `user.role` via the Better Auth **admin** plugin with a custom access-control config (`createAccessControl`). This is safer than editable roles in the DB and is enough for a small team; the matrix is shown read-only in the admin.

| Permission ↓ / Role → | Super Admin | Admin | Order Manager | Catalog Manager | Support | Customer |
|---|---|---|---|---|---|---|
| `dashboard:view` | ✓ | ✓ | ✓ | ✓ | ✓ | – |
| `orders:view` | ✓ | ✓ | ✓ | – | ✓ | own only |
| `orders:update` (pack, ship, cancel, notes) | ✓ | ✓ | ✓ | – | – | cancel own (before packing) |
| `returns:manage` | ✓ | ✓ | ✓ | – | – | request own |
| `refunds:issue` | ✓ | ✓ | – | – | – | – |
| `catalog:manage` (products, sizes, stock, images) | ✓ | ✓ | – | ✓ | – | – |
| `marketing:manage` (coupons, banners, CMS pages) | ✓ | ✓ | – | ✓ | – | – |
| `customers:view` (incl. mobile numbers) | ✓ | ✓ | ✓ | – | ✓ | – |
| `customers:manage` (ban, reset, revoke sessions) | ✓ | ✓ | – | – | – | – |
| `staff:manage` (invite, change role, remove) | ✓ | ✓ (not Super Admin / Admin) | – | – | – | – |
| `sessions:manage` (all users) | ✓ | ✓ | – | – | – | own only |
| `settings:store` (COD rules, shipping, refund policy) | ✓ | ✓ | – | – | – | – |
| `settings:integrations` (API keys) | ✓ | – | – | – | – | – |
| `settings:security` (session policy, 2FA rule) | ✓ | – | – | – | – | – |
| `audit:view` | ✓ | ✓ | – | – | – | – |
| `impersonate` | ✓ | – | – | – | – | – |

Rules:
- At least one active Super Admin must always exist (blocked in code: cannot demote/ban/delete the last one).
- Staff accounts come only from **invites** (no public staff sign-up). First Super Admin is created by a CLI script.
- Staff sign in with email + password at `/admin/login`; **2FA (authenticator app, TOTP)** required for staff when the security setting is on (no SMS needed).
- Customers sign in at `/login` with mobile + password; their number is visible to staff with `customers:view` (meets "mobile number saved by admin").

---

## 2. Database design

Conventions: money in **paise (integer)**; `timestamptz`; domain tables use `uuid` PKs (`gen_random_uuid()`), auth tables keep Better Auth's `text` ids; enums as Postgres enums; every mutable table has `created_at`/`updated_at`; order line items and addresses are **snapshotted** on the order so later edits never change history.

### ER overview

```mermaid
erDiagram
  USER ||--o{ SESSION : has
  USER ||--o{ ACCOUNT : has
  USER ||--o| TWO_FACTOR : has
  USER ||--o{ ADDRESS : saves
  USER ||--o{ WISHLIST_ITEM : likes
  USER ||--o{ CART_ITEM : holds
  USER ||--o{ ORDER : places
  USER ||--o{ AUDIT_LOG : acts
  USER ||--o{ STAFF_INVITATION : sends
  CATEGORY ||--o{ PRODUCT : groups
  SIZE_CHART ||--o{ PRODUCT : sizes
  PRODUCT ||--o{ PRODUCT_IMAGE : shows
  PRODUCT ||--o{ PRODUCT_VARIANT : "sold as"
  PRODUCT_VARIANT ||--o{ CART_ITEM : in
  PRODUCT_VARIANT ||--o{ ORDER_ITEM : in
  PRODUCT ||--o{ WISHLIST_ITEM : in
  COUPON ||--o{ COUPON_REDEMPTION : used
  ORDER ||--o{ COUPON_REDEMPTION : applies
  ORDER ||--o{ ORDER_ITEM : contains
  ORDER ||--o{ ORDER_STATUS_HISTORY : tracks
  ORDER ||--o{ PAYMENT : paid_by
  ORDER ||--o{ SHIPMENT : shipped_as
  ORDER ||--o{ RETURN_REQUEST : returned_by
  RETURN_REQUEST ||--o{ RETURN_ITEM : lists
  RETURN_REQUEST ||--o| SHIPMENT : picked_up_by
  ORDER ||--o{ REFUND : refunded_by
  PAYMENT ||--o{ REFUND : reverses
  SHIPMENT ||--o{ SHIPMENT_EVENT : scans
```

### Tables by area

**Auth (Better Auth; existing tables + plugin columns)**
- `user` + `role` (enum: super_admin, admin, order_manager, catalog_manager, support, customer; default customer), `banned`, `ban_reason`, `ban_expires`, `phone_number` (unique, E.164), `phone_number_verified`, `two_factor_enabled`, `last_login_at`.
- `session` + `impersonated_by`. Existing `ip_address`, `user_agent` drive the Sessions page.
- `account`, `verification` (unchanged), `two_factor` (id, user_id, secret, backup_codes).

**Admin / system**
- `staff_invitation` — id, email, role, token_hash, invited_by → user, expires_at, accepted_at, revoked_at.
- `audit_log` — id, actor_user_id, action (e.g. `order.status_changed`, `integration.updated`, `session.revoked`), entity_type, entity_id, before jsonb, after jsonb (secrets redacted), ip, user_agent, created_at. Index (entity_type, entity_id), (actor_user_id, created_at).
- `app_setting` — key PK, value jsonb, updated_by, updated_at. Keys: `store.general` (name, support email/phone, GST no.), `store.cod` (enabled, max order value, extra fee), `store.prepaid_discount`, `store.returns` (window days, auto-refund-on-pickup on/off), `security.sessions` (customer lifetime 30 d, staff lifetime 12 h, staff idle timeout, max staff sessions), `security.staff_2fa_required`.
- `integration` — id, provider (enum: cashfree, delhivery, sms) unique, mode (sandbox | live), is_enabled, config jsonb (non-secret: pickup location name, pickup PIN, client id, webhook URLs), secrets_ciphertext text (AES-256-GCM, versioned key), secrets_hint jsonb (last 4 chars only), last_tested_at, last_test_ok, last_test_message, updated_by, updated_at.
- `webhook_event` — id, provider, external_event_id (unique per provider, idempotency), event_type, payload jsonb, signature_valid, received_at, processed_at, error.

**Customer**
- `address` — id, user_id, full_name, phone, line1, line2, landmark, city, district, state, pincode, is_default.
- `wishlist_item` — (user_id, product_id) PK, created_at.
- `cart_item` — (user_id, variant_id) PK, quantity. Guest cart lives in localStorage and merges on login.

**Catalog**
- `category` — id, name, slug unique, parent_id, sort_order, is_active.
- `size_chart` — id, name, unit (in/cm), columns jsonb, rows jsonb, how_to_measure text.
- `product` — id, slug unique, name, description, fabric_details, wash_care, category_id, size_chart_id, mrp_paise, price_paise, status (draft | active | archived), is_new_arrival, is_best_seller, hsn_code, gst_rate, weight_grams, created_at, updated_at. Discount % is derived from mrp vs price.
- `product_image` — id, product_id, url, alt, sort_order.
- `product_variant` — id, product_id, size, color, sku unique, stock_qty (≥ 0 check), price_override_paise, is_active.

**Marketing & content**
- `coupon` — id, code unique (upper-case), kind (percent | flat), value, max_discount_paise, min_order_paise, starts_at, ends_at, usage_limit, per_user_limit, used_count, prepaid_only, is_active.
- `coupon_redemption` — id, coupon_id, order_id, user_id, discount_paise.
- `banner` — id, title, subtitle, image_url, link_url, placement (home_hero | home_strip), starts_at, ends_at, sort_order, is_active (occasion offers on home page).
- `cms_page` — slug PK (about, contact, faq, shipping-policy, return-policy, privacy, terms), title, body_markdown, updated_by, updated_at. Needed for Cashfree's site review.

**Orders & payments**
- `order` — id, order_number unique (`WW-2026-000123`), user_id, status (enum below), payment_method (prepaid | cod), payment_status (pending | paid | failed | refunded | partially_refunded | cod_pending | cod_collected), subtotal_paise, discount_paise, shipping_paise, cod_fee_paise, total_paise, coupon_id, shipping_address jsonb (snapshot), customer_phone (snapshot), district, zone (A | B), placed_at, delivered_at, cancelled_at, cancel_reason, internal_notes. Indexes on (status, placed_at), user_id, customer_phone.
- `order_item` — id, order_id, variant_id, product_name, size, sku, image_url, unit_price_paise, quantity, line_total_paise (all snapshots).
- `order_status_history` — id, order_id, from_status, to_status, source (admin | customer | system | cashfree | delhivery), actor_user_id, note, created_at. **This is the order tracking timeline.**
- `payment` — id, order_id, provider (cashfree), provider_order_id, provider_payment_id, method (upi | card | netbanking | wallet), amount_paise, status, raw jsonb, created_at.
- `refund` — id, order_id, payment_id, return_request_id, amount_paise, mode (instant_upi | standard | cashgram), provider_refund_id, status (pending | processing | succeeded | failed), initiated_by (user or system), initiated_at, completed_at, failure_reason.

**Shipping & returns**
- `shipment` — id, order_id, return_request_id (null for forward), direction (forward | return), carrier (delhivery | local), awb unique, status, last_scan_status, last_scan_location, last_scan_at, expected_delivery_date, label_url, cod_amount_paise, weight_grams, created_at.
- `shipment_event` — id, shipment_id, status, status_code, location, scanned_at, raw jsonb; unique (shipment_id, scanned_at, status_code).
- `pincode_serviceability` — pincode PK, is_serviceable, cod_available, prepaid_available, district, zone, checked_at (cache for Delhivery PIN checks, refreshed after 7 days).
- `return_request` — id, order_id, user_id, status (requested | approved | rejected | pickup_scheduled | picked_up | received | refunded), reason, customer_note, qc_passed, refund_mode, created_at, updated_at.
- `return_item` — return_request_id, order_item_id, quantity.

### Order status state machine

```
pending_payment ─(paid / COD confirmed)→ confirmed → packed → shipped → in_transit → out_for_delivery → delivered
     │                                     │            │                             │
     └→ payment_failed / cancelled ←───────┘ (before shipped)                         └→ rto_initiated → rto_delivered
delivered → (return_request flow) → returned
```
All transitions go through one function `transitionOrder(orderId, to, source, actor, note)` (`lib/orders/state.ts`) that checks the allowed-transition table, writes `order_status_history`, writes `audit_log` for staff actions, and runs side effects (stock, emails later). Nothing updates `order.status` directly.

---

## 3. Admin area (built first)

Route group `app/(admin)/admin/...` with its own layout: left sidebar (filtered by the user's permissions), top bar (search by order no. / phone / AWB, user menu), breadcrumbs. Built from existing shadcn components in `components/ui/` (table, tabs, dialog, sheet, badge, dropdown-menu, form, select, switch, sonner). Data tables: server-side pagination, filters in URL search params, debounced search.

| Page | What it does |
|---|---|
| `/admin` | Overview: today's orders and revenue, awaiting packing, in transit, RTO, returns pending, COD to be remitted, integration health badges |
| `/admin/orders` | **Order tracking**: tabs by status group (New, To pack, Shipped, Delivered, Returns, RTO, Cancelled); filters (date range, payment method, district/zone, payment status); search; bulk "mark packed"; CSV export |
| `/admin/orders/[id]` | Detail: items, customer, address, payment, coupon; **unified timeline** (status history + Delhivery scans + payments + refunds); actions per permission (pack, create shipment / print label, cancel, add note, approve return, issue refund, "sync tracking now") |
| `/admin/users` | Tabs **Staff** and **Customers**. Staff: invite (email + role), change role, deactivate/ban with reason, reset 2FA, remove. Customers: name, mobile, orders count, lifetime value, last login, ban/unban |
| `/admin/users/[id]` | Profile, role, status, their sessions, their orders, audit trail for/by them, "sign out everywhere", impersonate (Super Admin only, banner shown while impersonating) |
| `/admin/sessions` | **Session control**: all active sessions (user, role, device/browser from user agent, IP, created, last active, expires, impersonated flag); filter staff/customers; revoke one, revoke all for user, "sign out all staff", "sign out all customers" (confirm dialogs) |
| `/admin/settings` | Tabs: **Store** (contact, COD on/off and max value, prepaid discount, return window, auto-refund-on-pickup), **Security** (session lifetimes per role, staff idle timeout, max concurrent staff sessions, require staff 2FA), **Integrations** (cards below), **Roles** (read-only permission matrix) |
| `/admin/settings/integrations/[provider]` | **Cashfree**: mode sandbox/live, App ID, Secret Key, webhook secret, webhook URL to copy, "Test connection". **Delhivery**: mode staging/live, API token, pickup location name, pickup PIN, "Test connection" (PIN check). **SMS**: disabled card, "coming later". Secrets are write-only (show `••••1a2b`), replaced not edited; every save audit-logged; disabling an integration hides the related checkout option |
| `/admin/audit-log` | Filterable log (actor, action, entity, date) with before/after diff |

Later phases add `/admin/products`, `/admin/categories`, `/admin/size-charts`, `/admin/coupons`, `/admin/banners`, `/admin/pages`, `/admin/returns`.

### How it is enforced
- `proxy.ts`: add `/admin` to protected routes (cookie gate only) and `/admin/login` to auth routes.
- `lib/authz.ts` (new): `requireStaff()`, `requirePermission(perm)`, `can(user, perm)` built on `lib/permissions.ts` (role → permission matrix, shared by server and UI). Every admin server component, server action and route handler calls it; UI hides what the user can't do but the server is the real check.
- Session policy via Better Auth `databaseHooks.session.create.before`: set `expiresAt` by role from `security.sessions`; enforce max staff sessions (revoke oldest); block banned users (admin plugin does this).
- Server actions validated with zod; mutations wrapped in `withAudit()` (`lib/audit.ts`) inside the same DB transaction.
- `lib/crypto.ts` (new): AES-256-GCM encrypt/decrypt with `INTEGRATION_ENCRYPTION_KEY` (32-byte base64) added to `lib/env.ts`; ciphertext prefixed with key version for rotation. `lib/integrations/config.ts` loads + decrypts per provider with a short in-memory cache that is cleared on save.

---

## 4. External integrations

- **Cashfree** (`lib/integrations/cashfree.ts`): create order → hosted checkout / JS SDK; webhook `POST /api/webhooks/cashfree` (HMAC-SHA256 signature over timestamp + raw body, idempotent via `webhook_event`); refunds (instant for UPI, standard for others); Cashgram payout link for COD refunds. Order is confirmed only from the verified webhook or a server-side status fetch, never from the browser redirect alone.
- **Delhivery** (`lib/integrations/delhivery.ts`): PIN serviceability (cached in `pincode_serviceability`), create forward shipment + label, create reverse pickup (DTO), tracking by AWB. Tracking sync: VPS cron calls `POST /api/cron/sync-shipments` (protected by `CRON_SECRET`) every 30 min for active shipments, plus webhook receiver if Delhivery enables push for the account. Scan updates map to order transitions (picked up → shipped, out for delivery, delivered, RTO).
- **Auto-refund on return pickup**: when a return shipment's scan shows picked up and the Store setting is on, create the refund automatically (meets the 3-hour target); off by default until Delhivery quality-checked pickup is confirmed (fraud risk noted in the docs).
- **SMS**: `lib/integrations/sms.ts` interface with a no-op/console provider; not used now.

---

## 5. Phased delivery

**Phase 0 — Foundations**
- Rename app (`app/layout.tsx` `APP_NAME` → "Wrrap Wear"), brand tokens in `app/globals.css`.
- Better Auth plugins in `lib/auth.ts` / `lib/auth-client.ts`: `admin` (custom roles/AC), `phoneNumber` (phone + password sign-in; OTP sender = no-op), `twoFactor`. Verify each plugin's exact API and generated columns against the installed `better-auth` version before writing SQL.
- Migrations (one logical change each, never edit applied ones): `002_auth_plugins.sql`, `003_admin_system.sql`, `004_catalog.sql`, `005_customer.sql`, `006_marketing_content.sql`, `007_orders_payments.sql`, `008_shipping_returns.sql`; mirror all in `lib/db/schema.ts` (split into `lib/db/schema/*.ts` files re-exported from `schema.ts`).
- `lib/permissions.ts`, `lib/authz.ts`, `lib/audit.ts`, `lib/crypto.ts`, `lib/settings.ts` (typed get/set with zod per key and defaults), `lib/orders/state.ts`.
- `scripts/create-admin.ts` (`pnpm admin:create`) to make the first Super Admin; `scripts/seed.ts` (`pnpm db:seed`) with demo products, customers and orders in every status so the admin pages are testable before the storefront exists.
- Env: `INTEGRATION_ENCRYPTION_KEY`, `CRON_SECRET` in `lib/env.ts`, `.env.example`, CI env.

**Phase 1 — Admin config (your requested features)**
Admin shell + login with 2FA → Users & access (staff invites, roles, ban) → Sessions → Settings (Store, Security, Integrations, Roles) → Order tracking list + detail with timeline and actions → Audit log → Overview.

**Phase 2 — Catalog & marketing admin**
Products with variants/sizes/stock, image upload to VPS disk (`/uploads`, served via Next + Cloudflare cache), size charts, categories, new-arrival/best-seller flags, coupons, banners, CMS pages (About, Contact, FAQ, policies).

**Phase 3 — Storefront**
Logo splash on first visit (once per session), home (banners, offers/coupon strip, New Arrivals, Best Sellers), category listing, product page (gallery, MRP / price / % off, size chart + required size pick, fabric, wash/care, description, wishlist, share to WhatsApp/Instagram/Facebook/copy link), profile menu with all policy pages and Track Order. Server components + ISR for speed; `next/image`.

**Phase 4 — Account, cart & checkout**
Customer sign-up/login with mobile + password, cart (guest → merge), addresses with PIN check before payment, coupon apply (server-side validation), prepaid via Cashfree or COD (respecting COD settings), stock reserved inside the order transaction, order confirmation page, My Orders.

**Phase 5 — Fulfilment, tracking, returns, refunds**
Delhivery shipment + label from admin, tracking cron/webhook, customer Track Order page (by login or order no. + phone), return requests, reverse pickup, refunds (instant UPI / standard / Cashgram), auto-refund-on-pickup toggle.

**Phase 6 — Hardening & launch**
Rate limiting on auth and webhooks, security headers, nightly `pg_dump` cron + off-server copy, Hostinger VPS deploy (Node 22 + PM2/systemd behind Nginx, Cloudflare in front), error logging, Cashfree website review, sandbox test orders (prepaid, COD, return, refund) to each district, go live.

---

## 6. Process after approval

1. Write this design to `docs/superpowers/specs/2026-12-12-wrrap-wear-design.md` and commit it on a feature branch (not `main`).
2. Produce a detailed task-by-task implementation plan (writing-plans) for Phase 0 + Phase 1.
3. Build test-first: unit tests for permissions, crypto, settings schemas, order state machine, Cashfree signature check; then pages.
4. Optionally publish the DB diagram + role matrix as a shareable page for your team.

## 7. Verification

- `pnpm migration` on a fresh DB (`pnpm db:down && pnpm db:up`) applies 002–008 cleanly; `pnpm check` (Biome + tsc + Vitest) passes.
- Unit tests: every role × permission cell; last-Super-Admin guard; encrypt/decrypt round trip and tamper detection; every allowed and forbidden order transition; webhook signature valid/invalid/replayed.
- Playwright e2e (`e2e/admin.spec.ts`): create Super Admin via script → log in with 2FA → invite Order Manager → Order Manager cannot open Settings or Users (403) but can mark an order packed → timeline shows the change and audit log records it → Super Admin revokes Order Manager's session → their next request lands on login → save Cashfree keys → DB row shows only ciphertext, UI shows `••••last4`.
- Manual: run `pnpm dev`, check each admin page in the browser pane on desktop and mobile widths; "Test connection" against Cashfree sandbox and Delhivery staging once keys exist.
- Later phases: sandbox end-to-end orders (prepaid + COD) to a VSKP and a Godavari PIN, return + refund flow, tracking updates via the cron route.
