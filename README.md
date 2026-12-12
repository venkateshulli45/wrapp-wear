# Wrrap Wear (Next.js + Postgres)

Next.js 16 App Router starter with **PostgreSQL**, **Drizzle ORM**, **Better Auth** (email + password sessions), **shadcn/ui** and **Biome**.

## Prerequisites

- Node.js 20.9+ (`.nvmrc` pins 22)
- [pnpm](https://pnpm.io) 10 (`corepack enable` picks up the pinned version)
- Docker (for the local Postgres), or any PostgreSQL database

## Setup

```bash
pnpm install
cp .env.example .env.local   # then set BETTER_AUTH_SECRET (openssl rand -hex 32)
pnpm db:up                   # Postgres 17 in Docker on localhost:5433
# or, without Docker:
pnpm db:local                # embedded Postgres 17 on localhost:5433 (keep it running)
```

Env vars are validated with zod in `lib/env.ts` when the server starts. A missing or invalid
value stops startup with a list of what's wrong. Add new variables to that schema.

Edit `.env.local`:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | Postgres connection string |
| `BETTER_AUTH_SECRET` | Auth secret (`openssl rand -hex 32`) |
| `BETTER_AUTH_URL` | Server-side app URL, e.g. `http://localhost:3000` |
| `NEXT_PUBLIC_APP_URL` | Browser-side app URL (optional, defaults to the current origin) |
| `INTEGRATION_ENCRYPTION_KEY` | Encrypts external app keys saved in admin settings (`openssl rand -base64 32`) |
| `CRON_SECRET` | Protects scheduled job routes under `/api/cron` (`openssl rand -hex 32`) |

## Develop

```bash
pnpm dev
```

`pnpm dev` runs **`pnpm migration`** first, then starts Next.js. Open `/sign-up` to create a user; `/dashboard` is protected.

## Database

**Source of truth: `migration/*.sql`.** Each file runs once and is recorded in `_sql_migrations`.
`lib/db/schema.ts` is the Drizzle mirror of those tables, so queries are typed. Keep the two in sync.

To add a table or column:

1. Edit `lib/db/schema.ts`.
2. Optionally run `pnpm db:generate` to draft the SQL into `./drizzle/` (git-ignored).
3. Put the SQL in a new file, e.g. `migration/002_add_posts.sql`.
4. Run `pnpm migration` (or `pnpm dev`).

Rules: numeric `NNN_description.sql` names, one logical change per file, and never edit a file that has already run. Add a new one instead (edited files are rejected by checksum).

## Admin

The admin lives at `/admin` (sign in at `/admin/login`). Design, roles and the database are described in
[docs/superpowers/specs/2026-12-12-wrrap-wear-design.md](docs/superpowers/specs/2026-12-12-wrrap-wear-design.md).

```bash
pnpm admin:create --email you@example.com --name "Your Name"   # first Super Admin (asks for a password)
pnpm admin:create --email you@example.com --promote            # make an existing account a Super Admin
pnpm db:seed                                                   # demo products, customers, staff and orders (dev only)
```

Seeded staff sign in as `<role>@seed.wrrapwear.test` (for example `order.manager@seed.wrrapwear.test`) with the
dev-only password printed by `pnpm db:seed`.

- **Roles** are fixed in `lib/permissions.ts` (Super Admin, Admin, Order Manager, Catalog Manager, Support,
  Customer). Every admin page, server action and route checks them on the server via `lib/authz.ts`.
- **Staff join by invite** from Users. Two-step verification (authenticator app) can be required for all staff under
  Settings, Security.
- **External app keys** (Cashfree, Delhivery) are entered under Settings, External apps and stored encrypted with
  `INTEGRATION_ENCRYPTION_KEY`. If that key changes, stored keys can't be read: the page says so and the app is treated
  as off until someone re-enters them.
- **Every change** made in the admin is recorded in the audit log, with secrets redacted.

## Store

Customers shop at `/`: home (New Arrivals, Best Sellers), `/products` (search, category, size and price
filters), `/p/<product>`, `/cart`, `/checkout`, `/account` (orders, addresses), `/wishlist` and `/track`.
They sign up and sign in with a mobile number and password; the cart works before signing in and moves into
the account at sign-in.

- **Products** are created under Admin, Products by Super Admins, Admins and Catalog Managers. They start as
  drafts and can only be published with a photo, a price no higher than the MRP, a description and stock in at
  least one size. Photos go to `UPLOAD_DIR` (default `./uploads`) and are served from `/media/…`; back that
  folder up with the database.
- **Delivery area:** PIN codes starting 530/531 (Visakhapatnam), 535 (Vizianagaram), 532 (Srikakulam),
  533 (East Godavari) and 534 (West Godavari) — see `lib/delivery/areas.ts`.
- **Payment:** cash on delivery (rules under Settings, Store) and Cashfree online payment once its keys are
  saved under Settings, External apps. Paste the webhook URL shown there into Cashfree. Unpaid online orders
  are cancelled after 30 minutes by a scheduled job; run it every 5–10 minutes from the server's cron:

```bash
curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<your-site>/api/cron/release-unpaid
```

## Scripts

| Script | What it does |
| --- | --- |
| `pnpm dev` | Apply migrations, then start the dev server |
| `pnpm build` / `pnpm start` | Production build / server |
| `pnpm db:up` / `pnpm db:down` | Start / stop the Docker Postgres |
| `pnpm db:local` | Run an embedded Postgres 17 without Docker (data in `.pgdata/`) |
| `pnpm migration` | Apply pending `.sql` files from `migration/` |
| `pnpm lint` | Biome lint (includes Next.js and React rules) |
| `pnpm format` | Biome format + safe fixes |
| `pnpm type-check` | `tsc --noEmit` |
| `pnpm test` / `pnpm test:watch` | Vitest unit tests (`**/*.test.ts`) |
| `pnpm test:e2e` | Playwright tests in `e2e/`; starts its own server on port 3200 with its own `<database>_e2e` database (needs Postgres running + `.env.local`) |
| `pnpm check` | Biome check + type-check + unit tests |
| `pnpm test:db` | Database tests (`**/*.db.test.ts`) against a separate `<db>_test` database |
| `pnpm admin:create` | Create or promote a Super Admin |
| `pnpm db:seed` | Load demo data (refuses in production) |
| `pnpm db:generate` | Draft SQL from the Drizzle schema into `./drizzle/` |
| `pnpm db:studio` | Open Drizzle Studio |

A Husky pre-commit hook runs Biome on staged files and a type-check.

## Testing and CI

- **Unit tests:** Vitest, next to the code (`lib/env.test.ts`, `lib/redirect.test.ts`).
- **End-to-end:** Playwright (`e2e/auth.spec.ts`) signs up, reaches the dashboard, signs out and back in.
  The first run needs a browser: `pnpm exec playwright install chromium`.
- **CI:** `.github/workflows/ci.yml` runs on pushes to `main` and on PRs. It runs Biome, type-check,
  unit tests and build, then the Playwright tests against a Postgres service container.

## Operational routes and pages

- `GET /api/health` returns `200 {"status":"ok"}` when the app can reach the database, or `503` when it can't.
- `app/error.tsx`, `app/global-error.tsx`, `app/not-found.tsx` and `app/loading.tsx` are the default error, 404 and loading UI.

## Project layout

```text
app/
  (auth)/login, (auth)/sign-up   # public auth pages
  (app)/dashboard                # protected example page
  api/auth/[...all]/route.ts     # Better Auth handler
  api/health/route.ts            # health check (DB ping)
  error / not-found / loading    # default boundaries
components/
  auth/                          # auth form, sign-out button
  ui/                            # shadcn/ui components
lib/
  auth.ts / auth-client.ts       # Better Auth server / browser clients
  session.ts                     # getSession(), requireUser() for server code
  env.ts                         # zod-validated env (checked in instrumentation.ts)
  db/                            # Drizzle client (lazy) + schema
e2e/                             # Playwright tests
migration/                       # SQL migrations (source of truth)
proxy.ts                         # route gating by session cookie (Next 16 "middleware")
scripts/migrate.ts               # migration runner
```

## Auth

- `proxy.ts` redirects signed-out users away from `/dashboard` and `/account`, and signed-in users away from `/login` and `/sign-up`. It only checks that a cookie exists.
- Always validate on the server before returning protected data: `const user = await requireUser();`.
