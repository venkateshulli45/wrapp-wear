import { loadEnvFiles, withDatabaseSuffix } from '../scripts/load-env';

/** DATABASE_URL (environment first, then .env.local / .env), pointed at a separate `<name>_test` database. */
export function testDatabaseUrl(): string {
  loadEnvFiles();
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is missing; DB tests need a running Postgres (pnpm db:local).');
  return withDatabaseSuffix(base, '_test');
}
