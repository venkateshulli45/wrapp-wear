import { createHash } from 'node:crypto';
import { readdir, readFile, access } from 'node:fs/promises';
import path from 'node:path';
import { config } from 'dotenv';
import postgres from 'postgres';

config({ path: '.env' });
config({ path: '.env.local', override: true });

const MIGRATION_DIR = path.resolve(process.cwd(), 'migration');
const TRACKING_TABLE = '_sql_migrations';

type MigrationFile = {
  name: string;
  fullPath: string;
  sql: string;
  checksum: string;
};

function checksum(sql: string) {
  return createHash('sha256').update(sql).digest('hex');
}

async function assertBaseConditions() {
  // MIGRATE_DATABASE_URL lets the DB test setup migrate a separate test database.
  const connectionString = process.env.MIGRATE_DATABASE_URL ?? process.env.DATABASE_URL;

  if (!connectionString?.trim()) {
    throw new Error('DATABASE_URL is missing. Copy .env.example → .env.local and set your Postgres URL.');
  }

  try {
    await access(MIGRATION_DIR);
  } catch {
    throw new Error(`Migration folder not found at ${MIGRATION_DIR}. Create it and add .sql files.`);
  }

  const probe = postgres(connectionString, {
    max: 1,
    prepare: false,
    connect_timeout: 10,
    onnotice: () => {},
  });
  try {
    await probe`select 1`;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Cannot connect to Postgres with DATABASE_URL. ${message}`);
  } finally {
    await probe.end({ timeout: 5 });
  }

  return connectionString;
}

async function loadMigrationFiles(): Promise<MigrationFile[]> {
  const entries = await readdir(MIGRATION_DIR, { withFileTypes: true });
  const sqlNames = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.sql'))
    .map((entry) => entry.name)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (sqlNames.length === 0) {
    throw new Error(`No .sql files found in ${MIGRATION_DIR}. Add files like 001_base_auth_tables.sql.`);
  }

  const invalid = sqlNames.filter((name) => !/^\d+_[\w-]+\.sql$/.test(name));
  if (invalid.length > 0) {
    throw new Error(
      `Invalid migration filename(s): ${invalid.join(', ')}. Use NNN_description.sql (e.g. 002_add_posts.sql).`,
    );
  }

  const files: MigrationFile[] = [];
  for (const name of sqlNames) {
    const fullPath = path.join(MIGRATION_DIR, name);
    const sql = await readFile(fullPath, 'utf8');
    if (!sql.trim()) {
      throw new Error(`Migration file is empty: ${name}`);
    }
    files.push({ name, fullPath, sql, checksum: checksum(sql) });
  }

  return files;
}

async function ensureTrackingTable(sql: postgres.Sql) {
  await sql`
    CREATE TABLE IF NOT EXISTS ${sql(TRACKING_TABLE)} (
      id serial PRIMARY KEY,
      name text NOT NULL UNIQUE,
      checksum text NOT NULL,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `;
}

async function runMigrations() {
  console.info('→ Checking migration base conditions…');
  const connectionString = await assertBaseConditions();
  const files = await loadMigrationFiles();

  const sql = postgres(connectionString, { max: 1, prepare: false, onnotice: () => {} });

  try {
    await ensureTrackingTable(sql);

    const appliedRows = await sql<{ name: string; checksum: string }[]>`
      SELECT name, checksum FROM ${sql(TRACKING_TABLE)} ORDER BY name
    `;
    const applied = new Map(appliedRows.map((row) => [row.name, row.checksum]));

    let ran = 0;

    for (const file of files) {
      const previousChecksum = applied.get(file.name);

      if (previousChecksum) {
        if (previousChecksum !== file.checksum) {
          throw new Error(
            `Migration "${file.name}" was already applied but its contents changed. Add a new .sql file instead of editing applied ones.`,
          );
        }
        console.info(`· skip  ${file.name} (already applied)`);
        continue;
      }

      console.info(`→ apply ${file.name}`);
      await sql.begin(async (tx) => {
        await tx.unsafe(file.sql);
        await tx`
          INSERT INTO ${tx(TRACKING_TABLE)} (name, checksum)
          VALUES (${file.name}, ${file.checksum})
        `;
      });
      ran += 1;
      console.info(`✓ done  ${file.name}`);
    }

    if (ran === 0) {
      console.info('✓ Migrations are up to date.');
    } else {
      console.info(`✓ Applied ${ran} migration(s).`);
    }
  } finally {
    await sql.end({ timeout: 5 });
  }
}

runMigrations().catch((error) => {
  console.error('\n✗ Migration failed:', error instanceof Error ? error.message : error);
  console.error('  Fix the issue above, then re-run: pnpm migration\n');
  process.exit(1);
});
