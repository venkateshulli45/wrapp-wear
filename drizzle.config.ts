import { config } from 'dotenv';
import { defineConfig } from 'drizzle-kit';

config({ path: '.env' });
config({ path: '.env.local', override: true });

/**
 * Source of truth for the database is `migration/*.sql` (applied by `pnpm migration`).
 * `lib/db/schema.ts` must mirror those tables so queries are typed.
 *
 * `pnpm db:generate` writes draft SQL to ./drizzle (git-ignored). Use it to draft
 * a change, then copy the SQL into a new `migration/NNN_description.sql` file.
 */
export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/fullstack_base',
  },
  strict: true,
  verbose: true,
});
