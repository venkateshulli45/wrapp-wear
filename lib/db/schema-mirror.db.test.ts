import { is, sql } from 'drizzle-orm';
import { getTableConfig, isPgEnum, PgTable } from 'drizzle-orm/pg-core';
import { describe, expect, it } from 'vitest';
import { db } from '@/lib/db';
import * as schema from '@/lib/db/schema';

/** migration/*.sql is the source of truth; this proves lib/db/schema mirrors it. */

const exported: unknown[] = Object.values(schema);
const tables = exported.filter((value): value is PgTable => is(value, PgTable));
const enums = exported.filter(isPgEnum);

type ColumnRow = { table_name: string; column_name: string; is_nullable: 'YES' | 'NO'; has_default: boolean };

describe('Drizzle schema mirrors the migrated database', () => {
  it('has a Drizzle table for every database table', async () => {
    const rows = await db.execute<{ table_name: string }>(
      sql`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name <> '_sql_migrations'`,
    );
    const inDb = rows.map((row) => row.table_name).sort();
    const inDrizzle = tables.map((table) => getTableConfig(table).name).sort();
    expect(inDrizzle).toEqual(inDb);
  });

  it('matches columns, nullability and defaults', async () => {
    const rows = await db.execute<ColumnRow>(
      sql`SELECT table_name, column_name, is_nullable, column_default IS NOT NULL AS has_default
          FROM information_schema.columns WHERE table_schema = 'public'`,
    );
    for (const table of tables) {
      const config = getTableConfig(table);
      const dbColumns = rows.filter((row) => row.table_name === config.name);
      const expected = dbColumns
        .map((row) => `${row.column_name} null=${row.is_nullable === 'YES'} default=${row.has_default}`)
        .sort();
      const actual = config.columns
        .map((column) => {
          const isPk = column.primary || config.primaryKeys.some((pk) => pk.columns.includes(column));
          return `${column.name} null=${!column.notNull && !isPk} default=${column.hasDefault}`;
        })
        .sort();
      expect({ table: config.name, columns: actual }).toEqual({ table: config.name, columns: expected });
    }
  });

  it('matches every enum', async () => {
    const rows = await db.execute<{ typname: string; labels: string[] }>(
      sql`SELECT t.typname, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
          FROM pg_type t JOIN pg_enum e ON e.enumtypid = t.oid GROUP BY t.typname`,
    );
    const inDb = Object.fromEntries(rows.map((row) => [row.typname, row.labels]));
    const inDrizzle = Object.fromEntries(enums.map((pgEnum) => [pgEnum.enumName, [...pgEnum.enumValues]]));
    expect(inDrizzle).toEqual(inDb);
  });
});
