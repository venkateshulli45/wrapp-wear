/**
 * Drizzle mirror of migration/*.sql, split by area in lib/db/schema/.
 * Keep each file in sync with the SQL that creates its tables.
 */
export * from './schema/auth';
export * from './schema/admin';
