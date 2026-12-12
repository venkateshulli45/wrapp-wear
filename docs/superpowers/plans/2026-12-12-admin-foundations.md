# Wrrap Wear Admin Foundations (Phase 0 + Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lay the full Wrrap Wear database, roles and security foundations, then ship the admin area: user access management, session control, store/security/integration settings, order tracking, audit log and overview.

**Architecture:** Better Auth (admin + phoneNumber + twoFactor plugins) owns identity and sessions; a code-defined role→permission matrix (`lib/permissions.ts`) is the single source of authorization, enforced server-side by `lib/authz.ts` in every admin page, server action and route handler. All schema lives in `migration/*.sql` with a Drizzle mirror split into `lib/db/schema/*.ts`. Business rules (permissions, crypto, settings, order transitions, guards) are pure functions unit-tested with Vitest; DB-touching rules get `*.db.test.ts` tests against Postgres; flows get Playwright e2e.

**Tech Stack:** Next.js 16.1 App Router (server components + server actions), React 19, TypeScript, PostgreSQL 17, Drizzle ORM 0.45, Better Auth 1.6, zod 4, shadcn/ui + Tailwind 4, Vitest, Playwright, Biome, pnpm 10, Node 22.

**Spec:** `docs/superpowers/specs/2026-12-12-wrrap-wear-design.md`

## Global Constraints

- Migrations: new numbered files `migration/NNN_description.sql`, one logical change each; never edit `001_base_auth_tables.sql` or any applied file. Mirror every table in `lib/db/schema/*.ts`.
- Money is integer **paise**. New timestamps are `timestamptz`. Domain PKs are `uuid DEFAULT gen_random_uuid()`; auth tables keep `text` ids. FKs to `user.id` are `text`.
- Roles (exact strings): `super_admin`, `admin`, `order_manager`, `catalog_manager`, `support`, `customer`. Default role for new sign-ups: `customer`. Staff = every role except `customer`.
- Permissions (exact strings): `dashboard:view`, `orders:view`, `orders:update`, `returns:manage`, `refunds:issue`, `catalog:manage`, `marketing:manage`, `customers:view`, `customers:manage`, `staff:manage`, `sessions:manage`, `settings:store`, `settings:integrations`, `settings:security`, `audit:view`, `impersonate` — matrix exactly as spec §1.
- At least one non-banned `super_admin` must always exist.
- Integration secrets: AES-256-GCM with `INTEGRATION_ENCRYPTION_KEY` (base64 of 32 bytes); never returned to the browser; UI shows `••••` + last 4 chars only; never written to `audit_log` (redacted as `"[redacted]"`).
- Session policy defaults: customer lifetime 30 days, staff lifetime 12 hours, staff idle timeout 60 minutes, max 3 concurrent staff sessions, staff 2FA required = `false` until the first Super Admin has enrolled.
- Order numbers: `WW-<year>-<6-digit zero-padded sequence>` e.g. `WW-2026-000123`.
- Every order status change goes through `transitionOrder()`; nothing else writes `order.status`.
- App name in UI and `<title>`: "Wrrap Wear". Admin pages live under `/admin`; admin login `/admin/login`.
- Route handlers return `Response.json(...)` (Biome forbids `NextResponse` outside `proxy.ts`).
- No SMS in this phase: phoneNumber plugin's `sendOTP` is a no-op that logs in development.

## Review Focus

1. **Last Super Admin / self-lockout** — demoting, banning or removing the only active `super_admin` (including yourself) must be refused with a clear message. → test in Task 11.
2. **Privilege escalation by an Admin** — an `admin` must not be able to grant/assign `admin` or `super_admin`, nor edit/ban/remove an existing `admin`/`super_admin`. → test in Task 2 (`canManageRole`) and Task 11.
3. **Saving an integration with blank secret fields** — leaving a secret input empty must keep the stored secret, not wipe it; typing a value replaces it. → test in Task 14 (`mergeSecrets`).
4. **Double-click / two staff change the same order** — a second identical transition (e.g. two "Mark packed") must fail cleanly with "Order is no longer in status X", and write exactly one history row. → DB test in Task 7.
5. **Wrong or rotated encryption key** — if stored ciphertext cannot be decrypted, the integration page shows "Stored keys can't be read — re-enter them" and checkout-facing code treats the integration as disabled, instead of crashing. → tests in Task 3 and Task 14.

---

## File Structure

```text
lib/
  permissions.ts            role/permission matrix, can(), canManageRole()        (pure)
  authz.ts                  requireStaff(), requirePermission(), forbidden()      (server)
  crypto.ts                 encryptSecret(), decryptSecret(), secretHint()        (pure, node:crypto)
  settings/schemas.ts       zod schema + default per setting key                  (pure)
  settings/index.ts         getSetting(), setSetting()                            (server, DB)
  audit.ts                  redact(), recordAudit()                               (server, DB)
  orders/state.ts           ORDER_TRANSITIONS, canTransition(), STATUS_GROUPS     (pure)
  orders/transition.ts      transitionOrder()                                     (server, DB)
  orders/number.ts          formatOrderNumber()                                   (pure)
  sessions/policy.ts        sessionExpiresAt(), sessionsToEvict(), parseUserAgent() (pure)
  users/guards.ts           assertNotLastSuperAdmin()                              (pure)
  integrations/config.ts    getIntegration(), saveIntegration(), mergeSecrets()   (server + pure helper)
  integrations/cashfree.ts  testCashfreeConnection()
  integrations/delhivery.ts testDelhiveryConnection()
  integrations/sms.ts       SmsProvider interface + noopSmsProvider
  db/schema.ts              re-exports lib/db/schema/*.ts (keeps existing import path)
  db/schema/{auth,admin,catalog,customer,marketing,orders,shipping}.ts
app/(admin)/admin/
  login/page.tsx, two-factor/page.tsx, invite/[token]/page.tsx   (outside the shell layout via route group (admin-auth))
  (shell)/layout.tsx         sidebar + topbar, requireStaff()
  (shell)/page.tsx           overview
  (shell)/orders/page.tsx, (shell)/orders/[id]/page.tsx, (shell)/orders/export/route.ts
  (shell)/users/page.tsx, (shell)/users/[id]/page.tsx
  (shell)/sessions/page.tsx
  (shell)/settings/page.tsx, (shell)/settings/integrations/[provider]/page.tsx
  (shell)/audit-log/page.tsx
  */actions.ts               server actions per page
components/admin/            sidebar, data-table, status-badge, timeline, confirm-dialog, secret-input
migration/002..009_*.sql
scripts/create-admin.ts, scripts/seed.ts
vitest.db.config.mts         runs **/*.db.test.ts against DATABASE_URL
e2e/admin.spec.ts
```

---

### Task 1: Toolchain, env, branding

**Files:**
- Modify: `lib/env.ts`, `lib/env.test.ts`, `.env.example`, `.github/workflows/ci.yml`, `app/layout.tsx`, `README.md`

**Interfaces:**
- Produces: `Env.INTEGRATION_ENCRYPTION_KEY: string` (base64, decodes to 32 bytes), `Env.CRON_SECRET: string` (min 32 chars).

- [ ] **Step 1: Install toolchain (machine currently has no Node).** Install Node 22 LTS (`winget install OpenJS.NodeJS.LTS`), then `corepack enable`, then `pnpm install`. Verify: `node -v` → `v22.x`, `pnpm -v` → `10.x`. Start Postgres: `pnpm db:up` (needs Docker Desktop running).
- [ ] **Step 2: Write failing tests in `lib/env.test.ts`:** `rejects INTEGRATION_ENCRYPTION_KEY that is not 32 bytes base64` (value `'abc'` → error mentions `INTEGRATION_ENCRYPTION_KEY`), `rejects CRON_SECRET shorter than 32 chars`, `accepts valid values` (key = `Buffer.alloc(32, 1).toString('base64')`).
- [ ] **Step 3:** Run `pnpm test lib/env.test.ts` → FAIL.
- [ ] **Step 4:** Add both vars to `envSchema`; add to `.env.example` with generation hints (`openssl rand -base64 32`, `openssl rand -hex 32`) and test-only values to the CI `env:` block. Set `APP_NAME = 'Wrrap Wear'` and description in `app/layout.tsx`. Add the two vars to the README env table.
- [ ] **Step 5:** `pnpm check` → PASS. Commit `chore: add encryption key and cron secret env, rename app`.

### Task 2: Permission matrix

**Files:**
- Create: `lib/permissions.ts`, `lib/permissions.test.ts`

**Interfaces:**
- Produces:
  - `type Role = 'super_admin'|'admin'|'order_manager'|'catalog_manager'|'support'|'customer'`; `ROLES: readonly Role[]`; `STAFF_ROLES`; `ROLE_LABELS: Record<Role,string>` ("Super Admin", "Admin", "Order Manager", "Catalog Manager", "Support", "Customer").
  - `type Permission` = the 16 strings in Global Constraints; `PERMISSIONS: readonly Permission[]`.
  - `ROLE_PERMISSIONS: Record<Role, readonly Permission[]>` (customer = `[]`; "own only" rights are enforced by ownership checks in later phases, not here).
  - `isRole(value: unknown): value is Role`, `isStaff(role: string | null | undefined): boolean`, `can(role: string | null | undefined, permission: Permission): boolean` (unknown role → false).
  - `canManageRole(actorRole: Role, targetRole: Role): boolean` — super_admin: any; admin: only `order_manager|catalog_manager|support|customer`; others: false.

- [ ] **Step 1: Write failing tests:** a table-driven test over every role × permission built from the spec §1 matrix written out literally in the test (not imported), asserting `can()`; `can('hacker', 'orders:view') === false`; `can(null, …) === false`; `canManageRole('admin','admin') === false`, `canManageRole('admin','super_admin') === false`, `canManageRole('admin','support') === true`, `canManageRole('super_admin','super_admin') === true`, `canManageRole('order_manager','customer') === false`.
- [ ] **Step 2:** `pnpm test lib/permissions.test.ts` → FAIL.
- [ ] **Step 3:** Implement `lib/permissions.ts` (no server-only import; it is used by client components to hide UI).
- [ ] **Step 4:** Tests PASS. Commit `feat: add role and permission matrix`.

### Task 3: Secret encryption

**Files:**
- Create: `lib/crypto.ts`, `lib/crypto.test.ts`

**Interfaces:**
- Produces: `encryptSecret(plaintext: string, key?: Buffer): string` → format `v1:<iv b64>:<tag b64>:<ciphertext b64>` (12-byte random IV); `decryptSecret(payload: string, key?: Buffer): string` throws `SecretDecryptError` on bad format/tag/key; `secretHint(value: string): string` → `'••••' + last 4` (values ≤ 4 chars → `'••••'`). Default key = `Buffer.from(getEnv().INTEGRATION_ENCRYPTION_KEY, 'base64')`.

- [ ] **Step 1: Failing tests:** round trip; two encryptions of the same text differ; tampered ciphertext → throws `SecretDecryptError`; wrong key → throws `SecretDecryptError`; `'garbage'` → throws `SecretDecryptError`; `secretHint('sk_live_abcd1a2b') === '••••1a2b'`, `secretHint('abc') === '••••'`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement with `node:crypto` `createCipheriv('aes-256-gcm', …)`. **Step 4:** PASS. **Step 5:** Commit `feat: add AES-256-GCM secret encryption`.

### Task 4: Better Auth plugins, auth migration, session policy

**Files:**
- Create: `migration/002_auth_plugins.sql`, `lib/db/schema/auth.ts`, `lib/sessions/policy.ts`, `lib/sessions/policy.test.ts`
- Modify: `lib/db/schema.ts` (becomes re-exports of `lib/db/schema/*.ts`), `lib/auth.ts`, `lib/auth-client.ts`

**Interfaces:**
- Consumes: `ROLES`, `STAFF_ROLES`, `isStaff` (Task 2).
- Produces:
  - `user` columns: `role text NOT NULL DEFAULT 'customer' CHECK (role IN (…6 roles))`, `banned boolean DEFAULT false`, `ban_reason text`, `ban_expires timestamp`, `phone_number text UNIQUE`, `phone_number_verified boolean DEFAULT false`, `two_factor_enabled boolean DEFAULT false`, `last_login_at timestamptz`; `session.impersonated_by text`; table `two_factor(id text pk, secret text, backup_codes text, user_id text fk cascade)`. **Exact plugin column names must match what `pnpm dlx @better-auth/cli@latest generate --config lib/auth.ts --output drizzle/auth-generated.ts` prints for the installed version** — run it, diff against this list, and use the CLI's names where they differ.
  - `type SessionPolicy = { customerLifetimeDays: number; staffLifetimeHours: number; staffIdleMinutes: number; maxStaffSessions: number }`.
  - `sessionExpiresAt(role: string, policy: SessionPolicy, now: Date): Date`.
  - `sessionsToEvict(existing: { id: string; createdAt: Date }[], max: number): string[]` — ids of the oldest sessions so that after adding one new session the count is ≤ `max`.
  - `parseUserAgent(ua: string | null): { browser: string; os: string; device: 'desktop'|'mobile'|'tablet'|'unknown' }` (small regex parser, no dependency).
  - `isIdleExpired(lastActiveAt: Date, now: Date, idleMinutes: number): boolean` (true when `now - lastActiveAt > idleMinutes`); `shouldTouchSession(lastActiveAt: Date, now: Date): boolean` (true when older than 5 minutes). Used by `requireStaff` in Task 8.
  - `auth` configured with: `admin({ ac, roles, defaultRole: 'customer', adminRoles: ['super_admin','admin'], impersonationSessionDuration: 60 * 30 })` using `createAccessControl` from `better-auth/plugins/access` with one Better Auth role per `Role` (statements from `better-auth/plugins/admin/access` `defaultStatements`; super_admin/admin get full `user`/`session` statements, others none — our own `lib/permissions.ts` stays the gate for app features); `phoneNumber({ sendOTP: noop })` enabling phone + password sign-in; `twoFactor({ issuer: 'Wrrap Wear' })`; `databaseHooks.session.create.before` that loads the user's role, sets `expiresAt` via `sessionExpiresAt` using the `security.sessions` setting (Task 5 provides `getSetting`; until then use defaults), and for staff deletes sessions returned by `sessionsToEvict`; `databaseHooks.session.create.after` sets `user.last_login_at = now()`.
  - Client: `authClient` adds `adminClient({ ac, roles })`, `phoneNumberClient()`, `twoFactorClient({ onTwoFactorRedirect: () => { window.location.href = '/admin/two-factor' } })`; export `admin`, `twoFactor` alongside existing exports.

- [ ] **Step 1: Failing tests (`lib/sessions/policy.test.ts`):** with defaults and `now = 2026-12-12T10:00:00Z`: customer → `2027-01-11T10:00:00Z`; `order_manager` → `2026-12-12T22:00:00Z`; unknown role → customer lifetime. `sessionsToEvict` with 3 sessions and `max 3` → the single oldest id; with 1 session and `max 3` → `[]`; with 5 and `max 3` → 3 oldest ids. `parseUserAgent` for a Chrome-on-Android UA → `{ browser: 'Chrome', os: 'Android', device: 'mobile' }`, for `null` → `unknown`. `isIdleExpired(10:00, 11:01, 60) === true`, `isIdleExpired(10:00, 10:59, 60) === false`; `shouldTouchSession(10:00, 10:04) === false`, `(10:00, 10:06) === true`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement `lib/sessions/policy.ts`.
- [ ] **Step 4:** Configure plugins in `lib/auth.ts` / `lib/auth-client.ts`; run the Better Auth CLI generate command above and write `002_auth_plugins.sql` (guarded `ALTER TABLE … ADD COLUMN IF NOT EXISTS`, `CREATE TABLE IF NOT EXISTS`, FK guarded like 001); mirror in `lib/db/schema/auth.ts`; move existing auth tables there; `lib/db/schema.ts` re-exports everything and keeps the `schema` object export.
- [ ] **Step 5:** `pnpm migration` → `✓ done 002_auth_plugins.sql`; `pnpm check` → PASS; `pnpm test:e2e e2e/auth.spec.ts` still passes (email sign-up yields role `customer`). Commit `feat: enable admin, phone and 2FA auth plugins with role-based session policy`.

### Task 5: Admin/system tables, settings and audit

**Files:**
- Create: `migration/003_admin_system.sql`, `lib/db/schema/admin.ts`, `lib/settings/schemas.ts`, `lib/settings/schemas.test.ts`, `lib/settings/index.ts`, `lib/audit.ts`, `lib/audit.test.ts`, `vitest.db.config.mts`, `lib/settings/settings.db.test.ts`
- Modify: `package.json` (script `test:db`), `vitest.config.mts` (exclude `**/*.db.test.ts`), `.github/workflows/ci.yml` (run `pnpm test:db` after `pnpm migration` in the e2e job)

**Interfaces:**
- Produces:
  - Tables per spec §2 "Admin / system": `staff_invitation`, `audit_log`, `app_setting`, `integration` (enum `integration_provider` = cashfree|delhivery|sms; `integration_mode` = sandbox|live), `webhook_event` (unique `(provider, external_event_id)`).
  - `SETTINGS` registry in `schemas.ts`: `type SettingKey = 'store.general'|'store.cod'|'store.prepaid_discount'|'store.returns'|'security.sessions'|'security.staff_2fa_required'`; each with zod schema + default. Defaults: `store.cod = { enabled: true, maxOrderPaise: 500000, extraFeePaise: 0 }`, `store.prepaid_discount = { enabled: false, percent: 0 }`, `store.returns = { windowDays: 7, autoRefundOnPickup: false }`, `security.sessions` = Global Constraints values, `security.staff_2fa_required = false`, `store.general = { storeName: 'Wrrap Wear', supportEmail: '', supportPhone: '', gstin: '' }`.
  - `parseSetting<K extends SettingKey>(key: K, raw: unknown): SettingValue<K>` — invalid/missing → default (never throws).
  - `getSetting<K>(key: K): Promise<SettingValue<K>>`; `setSetting<K>(key: K, value: SettingValue<K>, actor: AuditActor): Promise<void>` (validates, upserts, records audit `setting.updated`).
  - `type AuditActor = { userId: string | null; ip?: string | null; userAgent?: string | null }`.
  - `redact(value: unknown): unknown` — deep-copies; any key matching `/secret|token|password|key/i` → `"[redacted]"`.
  - `recordAudit(tx: DbOrTx, entry: { actor: AuditActor; action: string; entityType: string; entityId: string | null; before?: unknown; after?: unknown }): Promise<void>` (applies `redact`). `getRequestActor(userId: string): Promise<AuditActor>` reads IP (`x-forwarded-for` first hop) and UA from `headers()`.

- [ ] **Step 1: Failing unit tests:** `parseSetting('security.sessions', { staffLifetimeHours: 'x' })` → default object; `parseSetting('store.cod', { enabled: false, maxOrderPaise: 300000, extraFeePaise: 0 })` → same value; `redact({ appId: 'a', secretKey: 's', nested: { apiToken: 't' } })` → `{ appId: 'a', secretKey: '[redacted]', nested: { apiToken: '[redacted]' } }`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement schemas + `redact`; write migration 003 + Drizzle mirror; implement `getSetting`/`setSetting`/`recordAudit`; create `vitest.db.config.mts` (include `**/*.db.test.ts`, loads `.env.local` via dotenv, `fileParallelism: false`) and `"test:db": "vitest run --config vitest.db.config.mts"`.
- [ ] **Step 4: DB test (`settings.db.test.ts`):** `setSetting('store.cod', …)` then `getSetting` returns it and one `audit_log` row with action `setting.updated` exists; `getSetting` on a missing key returns the default.
- [ ] **Step 5:** `pnpm migration`, `pnpm test`, `pnpm test:db` → PASS. Wire `getSetting('security.sessions')` into the Task 4 session hook. Commit `feat: add settings, audit log and admin system tables`.

### Task 6: Store domain schema

**Files:**
- Create: `migration/004_catalog.sql`, `005_customer.sql`, `006_marketing_content.sql`, `007_orders_payments.sql`, `008_shipping_returns.sql`, and `lib/db/schema/{catalog,customer,marketing,orders,shipping}.ts`, `lib/orders/number.ts`, `lib/orders/number.test.ts`

**Interfaces:**
- Produces: every table and column in spec §2 "Customer", "Catalog", "Marketing & content", "Orders & payments", "Shipping & returns" with the spec's names. Enums: `order_status` = `pending_payment, payment_failed, confirmed, packed, shipped, in_transit, out_for_delivery, delivered, cancelled, rto_initiated, rto_delivered, returned`; `payment_method` = `prepaid, cod`; `payment_status` per spec; `order_event_source` = `admin, customer, system, cashfree, delhivery`; `shipment_direction`, `carrier`, `return_status`, `refund_mode`, `refund_status`, `product_status`, `coupon_kind`, `banner_placement` per spec. Postgres sequence `order_number_seq`. CHECKs: `product_variant.stock_qty >= 0`, all `*_paise >= 0`, `order_item.quantity > 0`. Indexes from spec. FK deletes: order-side FKs `ON DELETE RESTRICT`; cart/wishlist/address/product_image/product_variant `ON DELETE CASCADE`.
- `formatOrderNumber(year: number, seq: number): string`.
- TS union types exported from the schema files for each enum via `typeof enum.enumValues[number]`: `OrderStatus`, `PaymentMethod`, `PaymentStatus`, `OrderEventSource`, `RefundMode`, `RefundStatus`, `ReturnStatus`, `ShipmentDirection`.

- [ ] **Step 1: Failing test:** `formatOrderNumber(2026, 123) === 'WW-2026-000123'`; `formatOrderNumber(2027, 1234567) === 'WW-2027-1234567'` (no truncation).
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement; write migrations 004–008 and Drizzle mirrors with relations.
- [ ] **Step 4:** On a fresh DB (`pnpm db:down; docker volume rm wrap_wear_postgres-data; pnpm db:up`) `pnpm migration` applies 001–008; `pnpm db:generate` produces **no** diff against the DB (schema mirror matches SQL); `pnpm check` PASS.
- [ ] **Step 5:** Commit `feat: add catalog, customer, marketing, order and shipping schema`.

### Task 7: Order state machine

**Files:**
- Create: `lib/orders/state.ts`, `lib/orders/state.test.ts`, `lib/orders/transition.ts`, `lib/orders/transition.db.test.ts`

**Interfaces:**
- Consumes: `recordAudit`, `AuditActor` (Task 5); `order`, `orderStatusHistory` tables (Task 6).
- Produces:
  - `type OrderStatus` (enum values above). `ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]>` = `pending_payment→[confirmed, payment_failed, cancelled]`, `payment_failed→[pending_payment, cancelled]`, `confirmed→[packed, cancelled]`, `packed→[shipped, cancelled]`, `shipped→[in_transit, out_for_delivery, delivered, rto_initiated]`, `in_transit→[out_for_delivery, delivered, rto_initiated]`, `out_for_delivery→[delivered, in_transit, rto_initiated]`, `delivered→[returned]`, `rto_initiated→[rto_delivered]`, terminal: `cancelled, rto_delivered, returned → []`.
  - `canTransition(from: OrderStatus, to: OrderStatus): boolean`.
  - `STATUS_GROUPS` for admin tabs: `new=[pending_payment, confirmed]`, `to_pack=[confirmed]`, `shipped=[packed, shipped, in_transit, out_for_delivery]`, `delivered=[delivered]`, `returns=[returned]` (+ orders having an open `return_request`), `rto=[rto_initiated, rto_delivered]`, `cancelled=[cancelled, payment_failed]`.
  - `type StatusGroup = keyof typeof STATUS_GROUPS`; `STATUS_LABELS: Record<OrderStatus,string>`. (`OrderStatus` is imported from Task 6's schema types, not redefined.)
  - `class OrderTransitionError extends Error { code: 'not_found'|'invalid_transition'|'stale' }`.
  - `transitionOrder(input: { orderId: string; to: OrderStatus; source: OrderEventSource; actor: AuditActor; note?: string; expectedFrom?: OrderStatus }): Promise<{ from: OrderStatus; to: OrderStatus }>` — in one transaction: read current status; reject if `!canTransition`; `UPDATE "order" SET status=$to, <timestamp col> WHERE id=$id AND status=$from RETURNING id` (0 rows → `stale`, message `Order is no longer in status <from>`); insert `order_status_history`; `recordAudit` (`order.status_changed`) when `source === 'admin'`; set `delivered_at`/`cancelled_at` when entering those states; on `cancelled` from `confirmed|packed` restock `product_variant.stock_qty` from `order_item`.

- [ ] **Step 1: Failing unit tests:** every pair in `ORDER_TRANSITIONS` is allowed; `canTransition('delivered','packed') === false`; `canTransition('cancelled','confirmed') === false`; every status has an entry; every status appears in at least one `STATUS_GROUPS` group.
- [ ] **Step 2: Failing DB tests (`transition.db.test.ts`, seeding its own order with 1 item of qty 2 on a variant with stock 5):** `confirmed→packed` succeeds and writes 1 history row; calling `{ to:'packed', expectedFrom:'confirmed' }` twice concurrently (`Promise.allSettled`) → exactly one fulfilled, one rejected with code `stale`, history count for that order = 1 (Review Focus 4); `packed→delivered` → `invalid_transition`; `confirmed→cancelled` sets `cancelled_at` and stock returns to 7.
- [ ] **Step 3:** Run both → FAIL. **Step 4:** Implement. **Step 5:** `pnpm test` and `pnpm test:db` PASS. Commit `feat: add order state machine and transitions`.

### Task 8: Authorization helpers and user guards

**Files:**
- Create: `lib/authz.ts`, `lib/users/guards.ts`, `lib/users/guards.test.ts`, `app/(admin)/admin/forbidden/page.tsx`

**Interfaces:**
- Consumes: `getSession` (`lib/session.ts`), `can`, `isStaff`, `Role` (Task 2).
- Produces:
  - `type StaffUser = { id: string; name: string; email: string; role: Role; twoFactorEnabled: boolean }`.
  - `requireStaff(): Promise<StaffUser>` — no session → `redirect('/admin/login?next=…')`; non-staff or banned → `redirect('/admin/forbidden')`; if `isIdleExpired(session.updatedAt, now, staffIdleMinutes)` → delete that session and `redirect('/admin/login?reason=idle')` (login page shows "Signed out after inactivity"); else if `shouldTouchSession` → `UPDATE session SET updated_at = now()`; if setting `security.staff_2fa_required` and `!twoFactorEnabled` → `redirect('/admin/two-factor/setup')` (enrol page outside the shell, Task 10, so there is no redirect loop).
  - `requirePermission(permission: Permission): Promise<StaffUser>` — as above, plus `!can()` → `redirect('/admin/forbidden')`.
  - `authorizeAction(permission: Permission): Promise<StaffUser>` — for server actions/route handlers: throws `ForbiddenError` instead of redirecting (actions return `{ ok:false, error:'You don't have permission to do that.' }`).
  - `type ActionResult<T = void> = { ok: true; data: T } | { ok: false; error: string }`.
  - `assertNotLastSuperAdmin(input: { targetRole: Role; targetBanned: boolean; nextRole: Role | null; nextBanned: boolean; activeSuperAdminCount: number }): void` — throws `GuardError('There must always be at least one active Super Admin.')` when the target is currently an active super_admin, the change removes that (role change away, ban, or delete = `nextRole null`), and `activeSuperAdminCount <= 1`.

- [ ] **Step 1: Failing tests (guards):** only SA demoted to admin with count 1 → throws; only SA banned → throws; only SA removed (`nextRole: null`) → throws; count 2 → no throw; target is admin → no throw; SA → SA with no ban → no throw.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement guards, authz, forbidden page ("You don't have access to this page" + link to `/admin`). **Step 4:** PASS. Commit `feat: add staff authorization helpers and super admin guard`.

### Task 9: Bootstrap and seed scripts

**Files:**
- Create: `scripts/create-admin.ts`, `scripts/seed.ts`
- Modify: `package.json` (`"admin:create": "tsx scripts/create-admin.ts"`, `"db:seed": "tsx scripts/seed.ts"`)

**Interfaces:**
- Consumes: `auth.api.createUser` (admin plugin; server call without headers), schema tables, `formatOrderNumber`.
- Produces: `pnpm admin:create --email <e> --name <n>` prompts for a password (hidden via `node:readline`, min 12 chars) or reads `ADMIN_PASSWORD` env for CI; creates the user with role `super_admin`, `emailVerified: true`; refuses if the email exists (prints how to use `--promote` to set role on an existing user). `pnpm db:seed` (refuses when `NODE_ENV=production`) inserts: 2 categories, 1 size chart, 6 products × sizes S–XXL variants, 8 customers with `+91` mobiles, 2 addresses each across the 5 districts, ~30 orders spread across **every** `order_status` with history rows, payments, 6 shipments with events, 2 return requests, 1 refund; one staff user per staff role with password `Seed-Password-123!` (dev only, printed at the end). Idempotent: skips if a product slug `seed-` prefix already exists.

- [ ] **Step 1:** Implement both scripts.
- [ ] **Step 2:** Verify: `pnpm admin:create --email owner@example.com --name Owner` then `psql`/Drizzle Studio shows role `super_admin`; second run with same email → exits 1 with "already exists". `pnpm db:seed` twice → second run prints "Seed data already present"; `SELECT status, count(*) FROM "order" GROUP BY 1` shows all 12 statuses.
- [ ] **Step 3:** Commit `feat: add create-admin and seed scripts`.

### Task 10: Admin shell, login and 2FA

**Files:**
- Create: `app/(admin)/admin/(admin-auth)/login/page.tsx`, `…/(admin-auth)/two-factor/page.tsx`, `…/(admin-auth)/two-factor/setup/page.tsx` (needs a session + staff role but not 2FA; checks those itself), `app/(admin)/admin/(shell)/layout.tsx`, `…/(shell)/account/security/page.tsx` (disable 2FA, regenerate backup codes), `components/admin/admin-sidebar.tsx`, `components/admin/admin-topbar.tsx`, `components/admin/nav.ts`, `components/admin/nav.test.ts`, `components/admin/data-table.tsx`, `components/admin/confirm-dialog.tsx`, `components/admin/status-badge.tsx`
- Modify: `proxy.ts`, `components/auth/auth-form.tsx` (reuse for admin login via a `variant` prop or new `AdminLoginForm`)

**Interfaces:**
- Consumes: `requireStaff`, `can`, `ROLE_LABELS`, `twoFactor` client.
- Produces:
  - `ADMIN_NAV: { href: string; label: string; icon: LucideIcon; permission: Permission }[]` — Overview `/admin` (`dashboard:view`), Orders (`orders:view`), Users (`customers:view`; the Staff tab inside it additionally needs `staff:manage` for actions), Sessions (`sessions:manage`), Settings (`settings:store`), Audit log (`audit:view`). `navFor(role: Role)` filters it.
  - `DataTable` server-friendly component: props `{ columns, rows, total, page, pageSize, emptyText }`, pagination links preserve existing search params.
  - `ConfirmDialog` client component: `{ title, description, confirmLabel, destructive?, onConfirm: () => Promise<ActionResult> }`, shows toast on result.
  - `proxy.ts`: protected adds `/admin` except `/admin/login`, `/admin/two-factor`, `/admin/invite/*`; signed-in users hitting `/admin/login` → `/admin`; matcher includes `/admin/:path*`.
  - Login: email + password via `signIn.email`; on `twoFactorRedirect` go to `/admin/two-factor` (TOTP code or backup code via `twoFactor.verifyTotp` / `verifyBackupCode`); after login a non-staff user lands on `/admin/forbidden`. Setup page `/admin/two-factor/setup`: confirm password, enable 2FA (QR from `twoFactor.enable` totpURI rendered with an `<img>` from a QR data URL — add dependency `qrcode`), verify first code, show backup codes once, then go to `/admin`. Security page in the shell: link to setup when off; disable 2FA / regenerate backup codes when on.
  - Layout: sidebar (collapsible to a `Sheet` on mobile), topbar with global search box (submits to `/admin/orders?q=`), user menu (role badge, Security, Sign out), impersonation banner when `session.impersonatedBy` is set with "Stop impersonating".

- [ ] **Step 1: Failing test (`nav.test.ts`):** `navFor('catalog_manager')` hrefs = `['/admin']`; `navFor('support')` includes `/admin/orders`, excludes `/admin/settings`; `navFor('super_admin')` includes all 6.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement nav, components, pages, proxy.
- [ ] **Step 4:** `pnpm check` PASS. Manual in browser pane (`pnpm dev`): `/admin` signed out → `/admin/login?next=%2Fadmin`; seeded Support user sees only Overview/Orders/Users; enabling 2FA then signing in again asks for a code. Commit `feat: add admin shell, login and two-factor`.

### Task 11: Users & access management

**Files:**
- Create: `app/(admin)/admin/(shell)/users/page.tsx`, `users/[id]/page.tsx`, `users/actions.ts`, `users/queries.ts`, `users/users.db.test.ts`, `app/(admin)/admin/(admin-auth)/invite/[token]/page.tsx`, `invite/[token]/actions.ts`, `lib/users/invite-token.ts`, `lib/users/invite-token.test.ts`

**Interfaces:**
- Consumes: `authorizeAction`, `requirePermission`, `canManageRole`, `assertNotLastSuperAdmin`, `recordAudit`, `getRequestActor`, Better Auth server API (`auth.api.createUser`, `setRole`, `banUser`, `unbanUser`, `removeUser`, `revokeUserSessions`, `impersonateUser`).
- Produces:
  - `createInviteToken(): { token: string; tokenHash: string }` (32 random bytes base64url; SHA-256 hex hash stored); `hashInviteToken(token: string): string`. Invites expire after 72 hours.
  - Server actions (all return `ActionResult`, all audit-logged with actions in parentheses): `inviteStaff({ email, role })` (`staff.invited`; requires `staff:manage` + `canManageRole`; returns the invite URL to copy — no email sending yet), `revokeInvite({ id })` (`staff.invite_revoked`), `changeRole({ userId, role })` (`user.role_changed`), `banUser({ userId, reason, expiresInDays? })` (`user.banned`; also revokes sessions), `unbanUser({ userId })` (`user.unbanned`), `removeStaff({ userId })` (`staff.removed`; revokes all sessions, sets role `customer`, and bans with reason "Removed from staff" — never hard-deletes, so their audit history stays attributable), `resetTwoFactor({ userId })` (`user.2fa_reset`; super_admin only), `impersonate({ userId })` (`user.impersonated`; `impersonate` permission; target must be a customer).
  - Every target-mutating action checks `canManageRole(actor.role, target.role)` (and for role changes also `canManageRole(actor.role, newRole)`) and `assertNotLastSuperAdmin` with a live count of active super admins.
  - `acceptInvite({ token, name, password })` — valid, unexpired, unaccepted invite → creates user with the invite's role and `emailVerified: true`, marks accepted, signs them in, redirects `/admin`.
  - Users page: tabs **Staff** (name, email, role badge, 2FA on/off, status, last login, pending invites list) and **Customers** (name, mobile, email, orders count, lifetime value ₹ from delivered orders, last login, status); search by name/email/phone; pagination 25/page. Detail page: profile, role select (only roles the actor can assign), ban/unban, sessions list (reuses Task 12 component), recent orders, audit entries where `entity_id = user.id` or `actor_user_id = user.id`.

- [ ] **Step 1: Failing unit tests (invite-token):** token is 43 chars base64url; `hashInviteToken(token) === tokenHash`; two tokens differ.
- [ ] **Step 2: Failing DB tests (`users.db.test.ts`, calling action internals with an injected actor):** admin inviting role `admin` → `{ ok:false }`; admin banning an admin → `{ ok:false }`; sole super_admin demoting self → `{ ok:false, error:'There must always be at least one active Super Admin.' }` (Review Focus 1); with two super_admins demotion succeeds and an `audit_log` row `user.role_changed` exists with before/after roles; banning a user deletes their `session` rows; expired invite → `acceptInvite` fails with "This invite has expired".
- [ ] **Step 3:** Run → FAIL. **Step 4:** Implement (split each action into an exported `…Core(actor, input)` testable without request context and a thin `'use server'` wrapper that calls `authorizeAction` + `getRequestActor`). **Step 5:** Tests PASS; manual check in the browser pane. Commit `feat: add user access management and staff invites`.

### Task 12: Session control

**Files:**
- Create: `app/(admin)/admin/(shell)/sessions/page.tsx`, `sessions/actions.ts`, `sessions/queries.ts`, `components/admin/sessions-table.tsx`, `lib/sessions/bulk.ts`, `lib/sessions/bulk.test.ts`

**Interfaces:**
- Consumes: `parseUserAgent`, `authorizeAction('sessions:manage')`, `canManageRole`, `recordAudit`.
- Produces:
  - `listActiveSessions({ scope: 'all'|'staff'|'customers'; q?: string; page: number }): Promise<{ rows: SessionRow[]; total: number }>` where `SessionRow = { id, userId, userName, userEmail, role, ip, browser, os, device, createdAt, updatedAt, expiresAt, impersonatedBy, isCurrent }` (only `expires_at > now()`).
  - `selectSessionsForBulkRevoke(sessions: { id: string; userId: string; role: string }[], scope: 'staff'|'customers', currentSessionId: string): string[]` — excludes the actor's current session.
  - Actions: `revokeSession({ sessionId })` (`session.revoked`), `revokeAllForUser({ userId })` (`session.revoked_all_for_user`), `revokeAllInScope({ scope })` (`session.bulk_revoked`, after confirm dialog typing `SIGN OUT`). Actor may not revoke sessions of a user whose role they cannot manage (except their own). Revoking your own current session → action returns ok and the client redirects to `/admin/login`.
  - Page: scope tabs, search by name/email/IP, table with device icon + "This device" badge, "Last active" relative time (`date-fns`), revoke buttons; link to Security settings for policy.

- [ ] **Step 1: Failing test (`bulk.test.ts`):** scope staff with sessions for super_admin (current), support, customer → returns only the support session id; scope customers → only customer ids.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** PASS; manual: sign in as seeded Support in a second browser context, revoke it from Super Admin's Sessions page, the Support tab's next navigation lands on `/admin/login`. Commit `feat: add admin session control`.

### Task 13: Store, security and roles settings

**Files:**
- Create: `app/(admin)/admin/(shell)/settings/page.tsx`, `settings/actions.ts`, `components/admin/settings/{store-form,security-form,roles-matrix,integrations-list}.tsx`

**Interfaces:**
- Consumes: `SETTINGS` / `getSetting` / `setSetting` (Task 5), `ROLE_PERMISSIONS`, `ROLE_LABELS`, `PERMISSIONS`.
- Produces: tabs controlled by `?tab=store|security|integrations|roles`; each tab rendered only if the actor has its permission (`settings:store`, `settings:security`, `settings:integrations`; Roles visible to any staff with `settings:store`). Actions `saveStoreSettings(formData)` and `saveSecuritySettings(formData)` validate with the Task 5 zod schemas (rupee inputs converted to paise), call `setSetting` per key, return field errors. Security form: customer lifetime (1–90 days), staff lifetime (1–72 h), staff idle (5–480 min), max staff sessions (1–10), require staff 2FA switch — the switch is disabled with hint "Enable 2FA on your own account first" when the actor has no 2FA. Forms use `react-hook-form` + `@hookform/resolvers/zod` with existing `components/ui/form.tsx`. Changes to session policy apply to new sign-ins (helper text says so).

- [ ] **Step 1:** Add unit test to `lib/settings/schemas.test.ts`: `security.sessions` rejects `staffLifetimeHours: 0` and `maxStaffSessions: 11`; `store.cod` rejects negative `maxOrderPaise`. Run → FAIL, tighten schemas, PASS.
- [ ] **Step 2:** Implement page, forms, actions.
- [ ] **Step 3:** Manual: Admin sees Store + Roles but not Security/Integrations; save COD max ₹3,000 → reload shows ₹3,000, audit log has `setting.updated`. `pnpm check` PASS. Commit `feat: add store, security and roles settings`.

### Task 14: External app integrations settings

**Files:**
- Create: `lib/integrations/config.ts`, `lib/integrations/config.test.ts`, `lib/integrations/cashfree.ts`, `lib/integrations/delhivery.ts`, `lib/integrations/sms.ts`, `lib/integrations/definitions.ts`, `app/(admin)/admin/(shell)/settings/integrations/[provider]/page.tsx`, `…/[provider]/actions.ts`, `components/admin/secret-input.tsx`

**Interfaces:**
- Consumes: `encryptSecret`, `decryptSecret`, `SecretDecryptError`, `secretHint` (Task 3), `recordAudit`, `authorizeAction('settings:integrations')`.
- Produces:
  - `INTEGRATION_DEFINITIONS` in `definitions.ts`: `cashfree` — config fields `appId` (text), secret fields `secretKey`, `webhookSecret`; webhook URL shown = `${BETTER_AUTH_URL}/api/webhooks/cashfree`. `delhivery` — config fields `pickupLocationName`, `pickupPincode` (6 digits), secret fields `apiToken`. `sms` — `comingSoon: true`, no fields, cannot be enabled.
  - `mergeSecrets(stored: Record<string,string>, submitted: Record<string,string|undefined>): Record<string,string>` — blank/undefined submitted values keep stored ones; non-blank replace (Review Focus 3).
  - `type IntegrationState = { provider; mode: 'sandbox'|'live'; isEnabled: boolean; config: Record<string,string>; secretHints: Record<string,string>; readable: boolean; lastTestedAt: Date|null; lastTestOk: boolean|null; lastTestMessage: string|null }`.
  - `getIntegrationState(provider): Promise<IntegrationState>` (no plaintext; `readable:false` when decrypt fails). `getIntegrationCredentials(provider): Promise<{ mode; config; secrets } | null>` — server-only, cached 60 s in memory, returns `null` when disabled **or unreadable** (Review Focus 5). `clearIntegrationCache(provider)`.
  - `saveIntegration({ provider, mode, isEnabled, config, secrets })` action — merges, encrypts JSON of all secrets, stores hints, audit `integration.updated` with `redact`ed before/after, clears cache. Enabling requires all secret fields present.
  - `testIntegration({ provider })` action → stores `last_tested_*`. `testCashfreeConnection(creds): Promise<{ ok: boolean; message: string }>` — `GET {base}/pg/orders/WW-CONNECTION-TEST` with headers `x-client-id`, `x-client-secret`, `x-api-version: 2023-08-01`; base `https://sandbox.cashfree.com` or `https://api.cashfree.com`; 401 → "Invalid App ID or Secret Key", 404 → ok "Credentials accepted". `testDelhiveryConnection(creds)` — `GET {base}/c/api/pin-codes/json/?filter_codes=<pickupPincode>` with `Authorization: Token <apiToken>`; base `https://staging-express.delhivery.com` or `https://track.delhivery.com`; 401/403 → "Invalid API token", 200 with empty `delivery_codes` → "Token works but pickup PIN is not serviceable". 10 s timeout via `AbortSignal.timeout(10_000)`; network error → `{ ok:false, message:'Could not reach <provider>' }`. **Verify these endpoints against the providers' current API docs when credentials are available; adjust paths, keep the signature.**
  - `SmsProvider = { send(to: string, message: string): Promise<void> }`; `noopSmsProvider`.
  - Integrations tab in Settings lists the 3 providers with status badge (Not configured / Sandbox / Live / Disabled / Keys unreadable) and last test result.

- [ ] **Step 1: Failing tests (`config.test.ts`):** `mergeSecrets({ secretKey:'old', webhookSecret:'w' }, { secretKey:'', webhookSecret:'new' })` → `{ secretKey:'old', webhookSecret:'new' }`; `mergeSecrets({}, { secretKey:'  ' })` → `{}`; state builder given ciphertext encrypted with a different key → `readable:false` and `secretHints` empty; `testCashfreeConnection` with `fetch` stubbed to 401 → `{ ok:false, message:'Invalid App ID or Secret Key' }`, stubbed to throw → `ok:false` "Could not reach Cashfree".
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. Secret inputs are `type="password"`, empty by default, placeholder = hint (e.g. `••••1a2b`), "Replace" helper text.
- [ ] **Step 4:** PASS. Manual: save Cashfree sandbox keys → `SELECT secrets_ciphertext FROM integration` shows `v1:…` only; page shows `••••` hints; submitting with blank secret keeps it; audit row shows `[redacted]`. Commit `feat: add encrypted external app integration settings`.

### Task 15: Order tracking

**Files:**
- Create: `app/(admin)/admin/(shell)/orders/page.tsx`, `orders/queries.ts`, `orders/actions.ts`, `orders/[id]/page.tsx`, `orders/export/route.ts`, `lib/orders/timeline.ts`, `lib/orders/timeline.test.ts`, `lib/orders/filters.ts`, `lib/orders/filters.test.ts`, `components/admin/order-timeline.tsx`, `components/admin/order-actions.tsx`

**Interfaces:**
- Consumes: `STATUS_GROUPS`, `STATUS_LABELS`, `canTransition`, `transitionOrder`, `OrderTransitionError`, `requirePermission('orders:view')`, `authorizeAction('orders:update')`.
- Produces:
  - `parseOrderFilters(searchParams: Record<string, string | string[] | undefined>): OrderFilters` where `OrderFilters = { group: StatusGroup; q?: string; paymentMethod?: 'prepaid'|'cod'; paymentStatus?: PaymentStatus; zone?: 'A'|'B'; district?: string; from?: Date; to?: Date; page: number }` (invalid values dropped, `page ≥ 1`, default group `new`).
  - `listOrders(filters): Promise<{ rows: OrderRow[]; total: number; groupCounts: Record<StatusGroup, number> }>` — `q` matches order number, customer phone (digits-only compare) or AWB. `getOrderDetail(id)`.
  - `buildTimeline(input: { history; shipmentEvents; payments; refunds }): TimelineEntry[]` where `TimelineEntry = { at: Date; kind: 'status'|'scan'|'payment'|'refund'; title: string; detail?: string; source: string; actorName?: string }`, sorted newest first, scans de-duplicated by `(status, scannedAt)`.
  - Actions: `changeOrderStatus({ orderId, to, expectedFrom, note? })` (maps `OrderTransitionError` codes to friendly messages), `bulkMarkPacked({ orderIds })` (returns `{ packed: n, skipped: [{ orderNumber, reason }] }`), `addOrderNote({ orderId, note })` (appends to `internal_notes` with timestamp + author; audit `order.note_added`). Action buttons only for transitions `canTransition` allows **and** that are manual: `confirmed→packed`, `packed→shipped` (asks for AWB; creates `shipment` row with carrier delhivery|local — Delhivery API booking comes in Phase 5), `confirmed|packed→cancelled` (reason required), `pending_payment→confirmed` for COD only.
  - `GET /admin/orders/export?…filters` → CSV (`text/csv`, filename `orders-YYYY-MM-DD.csv`) of the filtered rows, max 5,000, requires `orders:view`; values starting with `= + - @` prefixed with `'` (CSV injection).
  - List page: group tabs with counts, filter bar (date range, payment method, payment status, zone/district), search, table (order no., placed, customer + mobile, district, items, total ₹, payment, status badge, AWB/last scan), checkbox bulk "Mark packed". Detail page: header with status badge and actions; items with size/SKU; customer + address snapshot; payment/refund panel; shipment panel (AWB, last scan, expected date); timeline; notes.

- [ ] **Step 1: Failing tests:** `parseOrderFilters({ group:'shipped', page:'0', zone:'C', q:' WW-2026 ' })` → `{ group:'shipped', page:1, q:'WW-2026' }` (zone dropped); `parseOrderFilters({})` → `{ group:'new', page:1 }`; `buildTimeline` merges 2 history + 3 scans (1 duplicate) + 1 payment into 5 entries newest first; CSV escape helper turns `=SUM(A1)` into `'=SUM(A1)`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement queries, pages, actions, export.
- [ ] **Step 4:** PASS. Manual with seed data: every tab count matches `SELECT status,count(*)`; search by a seeded phone finds its orders; Order Manager marks an order packed → timeline shows "Packed · by <name>", Support sees no action buttons; double-clicking "Mark packed" shows the stale-order toast once. Commit `feat: add admin order tracking`.

### Task 16: Audit log and overview

**Files:**
- Create: `app/(admin)/admin/(shell)/audit-log/page.tsx`, `audit-log/queries.ts`, `components/admin/json-diff.tsx`, `lib/audit-diff.ts`, `lib/audit-diff.test.ts`, `app/(admin)/admin/(shell)/page.tsx`, `app/(admin)/admin/(shell)/overview-queries.ts`

**Interfaces:**
- Produces:
  - `diffObjects(before: unknown, after: unknown): { path: string; before: unknown; after: unknown }[]` (flat dotted paths, only changed leaves).
  - Audit page (`audit:view`): filters actor, action prefix (`order.`, `user.`, `staff.`, `session.`, `setting.`, `integration.`), entity id, date range; rows expand to show the diff; 50/page.
  - Overview (`dashboard:view`): cards — Orders today, Revenue today (sum `total_paise` of orders placed today, not cancelled/payment_failed, IST day boundaries `Asia/Kolkata`), To pack (`confirmed`), In transit (`shipped|in_transit|out_for_delivery`), RTO (`rto_initiated`), Returns pending (open `return_request`), COD awaiting remittance (`payment_method=cod`, `delivered`, `payment_status=cod_pending`); integration health badges (from `getIntegrationState`); 10 latest orders. Cards link to the matching filtered orders view. Cards hidden for roles lacking `orders:view` (catalog_manager sees a welcome card).

- [ ] **Step 1: Failing test:** `diffObjects({ a:1, b:{ c:2, d:3 } }, { a:1, b:{ c:5, d:3 }, e:true })` → `[{ path:'b.c', before:2, after:5 }, { path:'e', before:undefined, after:true }]`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** PASS; manual: overview numbers match SQL counts on seed data. Commit `feat: add audit log viewer and admin overview`.

### Task 17: End-to-end admin flow and CI

**Files:**
- Create: `e2e/admin.spec.ts`, `e2e/helpers/admin.ts`
- Modify: `.github/workflows/ci.yml`, `README.md`

**Interfaces:**
- Consumes: `pnpm admin:create` (with `ADMIN_PASSWORD` env), `pnpm db:seed`.

- [ ] **Step 1: Write `e2e/admin.spec.ts`** (serial): Super Admin (created in `globalSetup` via the script) logs in → invites an Order Manager, opens the invite URL in a new context, accepts with name + password → Order Manager visiting `/admin/settings` and `/admin/users` lands on "You don't have access to this page" → Order Manager opens a `confirmed` seed order, clicks "Mark packed", timeline shows Packed → Super Admin's audit log shows `order.status_changed` by the Order Manager → Super Admin revokes the Order Manager's sessions → Order Manager's next navigation lands on `/admin/login` → Super Admin saves Cashfree sandbox App ID + Secret → page shows `••••` hint and never the secret text → Super Admin tries to change own role to Admin → error toast "There must always be at least one active Super Admin."
- [ ] **Step 2:** Run `pnpm test:e2e e2e/admin.spec.ts` → initially FAIL on any missing piece; fix until PASS. Existing `e2e/auth.spec.ts` still PASS.
- [ ] **Step 3:** CI e2e job: after `pnpm migration` add `pnpm test:db`, `pnpm db:seed`; add `ADMIN_PASSWORD`, `INTEGRATION_ENCRYPTION_KEY`, `CRON_SECRET` test values to env. README: admin section (create first admin, seed, roles table link to spec, how to rotate the encryption key = re-enter keys).
- [ ] **Step 4:** `pnpm check && pnpm test:db && pnpm build && pnpm test:e2e` all PASS. Commit `test: add admin end-to-end flow and CI wiring`.

---

## Out of scope for this plan (later plans)

Catalog/marketing admin (Phase 2), storefront (3), customer phone sign-up UI, cart, checkout and Cashfree payments (4), Delhivery booking/tracking sync, returns and refunds (5), deployment and hardening (6). The schema for all of them is created here (Task 6) so later phases add no breaking migrations.
