/**
 * Drizzle mirror of migration/*.sql, split by area in lib/db/schema/.
 * Keep each file in sync with the SQL that creates its tables
 * (lib/db/schema-mirror.db.test.ts checks this against a migrated database).
 */
export * from './schema/admin';
export * from './schema/auth';
export * from './schema/catalog';
export * from './schema/customer';
export * from './schema/marketing';
export * from './schema/orders';
