import { execFileSync } from 'node:child_process';
import postgres from 'postgres';
import { e2eDatabaseUrl } from './e2e-env';

/** Creates the e2e database if needed and applies every migration. Runs before the e2e server starts. */
async function main() {
  const url = new URL(e2eDatabaseUrl());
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
    stdio: 'inherit',
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
