import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/** Tests that need Postgres: `pnpm test:db`. They use a separate `<db>_test` database. */
export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('.', import.meta.url)),
      'server-only': fileURLToPath(new URL('./test/empty-module.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['**/*.db.test.{ts,tsx}'],
    exclude: ['node_modules', '.next', 'e2e'],
    globalSetup: ['./test/db-global-setup.ts'],
    setupFiles: ['./test/db-setup.ts'],
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
});
