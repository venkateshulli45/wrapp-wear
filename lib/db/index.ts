import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { getEnv } from '@/lib/env';
import * as schema from './schema';

type Database = ReturnType<typeof drizzle<typeof schema>>;

const globalForDb = globalThis as unknown as { __db?: Database };

function createDb(): Database {
  const connectionString = getEnv().DATABASE_URL;

  /**
   * Single connection in development to avoid exhausting Postgres connection limits.
   * In production (serverless), prefer a pooled URL from your provider.
   */
  const client = postgres(connectionString, {
    max: process.env.NODE_ENV === 'production' ? 10 : 1,
    prepare: false,
  });

  return drizzle(client, { schema });
}

function getDb(): Database {
  // Reuse across hot reloads in dev so each edit doesn't open a new connection.
  globalForDb.__db ??= createDb();
  return globalForDb.__db;
}

/**
 * Lazily created on first use, so importing this module (e.g. during `next build`)
 * doesn't require DATABASE_URL to be set.
 */
export const db = new Proxy({} as Database, {
  get(_target, prop) {
    const instance = getDb();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === 'function' ? value.bind(instance) : value;
  },
});

/** A transaction handle from `db.transaction(async (tx) => …)`. */
export type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
/** Either the shared client or a transaction, for helpers that run in both. */
export type DbOrTx = Database | Tx;
