import { loadEnvFiles, withDatabaseSuffix } from '../scripts/load-env';

/** End-to-end tests run their own server on this port, so they never reuse your `pnpm dev`. */
export const E2E_PORT = Number(process.env.E2E_PORT ?? 3200);
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;

/**
 * The e2e database: your DATABASE_URL with `_e2e` on the name (e.g. `wrapwear_e2e`), so test
 * accounts, products and orders never land in the database you use for development.
 */
export function e2eDatabaseUrl(): string {
  loadEnvFiles();
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is missing; end-to-end tests need a running Postgres.');
  return withDatabaseSuffix(base, '_e2e');
}
