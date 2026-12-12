/**
 * Local PostgreSQL 17 without Docker: `pnpm db:local`.
 * Runs the embedded-postgres binaries from node_modules, keeps data in ./.pgdata
 * and listens on the same port and credentials as docker-compose.yml, so
 * .env.example's DATABASE_URL works unchanged. Stop it with Ctrl-C.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const DATA_DIR = path.resolve(process.cwd(), '.pgdata');
const PORT = Number(process.env.POSTGRES_PORT ?? 5433);
const DATABASE = 'fullstack_base';

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    port: PORT,
    user: 'postgres',
    password: 'postgres',
    persistent: true,
    authMethod: 'scram-sha-256',
    // UTF-8 regardless of the Windows code page (names, ₹ amounts).
    initdbFlags: ['--encoding=UTF8', '--locale=C'],
    onLog: () => {},
  });

  if (!existsSync(path.join(DATA_DIR, 'PG_VERSION'))) {
    console.info(`→ Initialising a new cluster in ${DATA_DIR}`);
    await pg.initialise();
  }

  await pg.start();

  const client = pg.getPgClient();
  await client.connect();
  const { rowCount } = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [DATABASE]);
  await client.end();
  if (!rowCount) {
    await pg.createDatabase(DATABASE);
    console.info(`✓ Created database ${DATABASE}`);
  }

  console.info(`✓ Postgres 17 running on 127.0.0.1:${PORT} (Ctrl-C to stop)`);

  const stop = async () => {
    console.info('\n→ Stopping Postgres…');
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((error) => {
  console.error('✗ Could not start local Postgres:', error);
  process.exit(1);
});
