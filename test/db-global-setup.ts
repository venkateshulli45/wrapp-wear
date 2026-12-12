import { execFileSync } from 'node:child_process';
import postgres from 'postgres';
import { testDatabaseUrl } from './db-env';

/** Creates the test database if needed and applies every migration to it. */
export default async function setup() {
  const url = new URL(testDatabaseUrl());
  const name = url.pathname.slice(1);
  const admin = new URL(url);
  admin.pathname = '/postgres';

  const sql = postgres(admin.toString(), { max: 1, onnotice: () => {} });
  try {
    const exists = await sql`SELECT 1 FROM pg_database WHERE datname = ${name}`;
    if (exists.length === 0) await sql.unsafe(`CREATE DATABASE "${name}"`);
  } finally {
    await sql.end({ timeout: 5 });
  }

  execFileSync(process.execPath, ['--import', 'tsx', 'scripts/migrate.ts'], {
    env: { ...process.env, MIGRATE_DATABASE_URL: url.toString() },
    stdio: 'pipe',
  });
}
