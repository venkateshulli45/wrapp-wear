import { config } from 'dotenv';

/** DATABASE_URL from .env.local / the environment, pointed at a separate `<name>_test` database. */
export function testDatabaseUrl(): string {
  config({ path: '.env', quiet: true });
  config({ path: '.env.local', override: true, quiet: true });
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error('DATABASE_URL is missing; DB tests need a running Postgres (pnpm db:local).');
  const url = new URL(base);
  if (!url.pathname.endsWith('_test')) url.pathname = `${url.pathname}_test`;
  return url.toString();
}
