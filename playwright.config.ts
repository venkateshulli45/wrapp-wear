import { defineConfig, devices } from '@playwright/test';
import { E2E_BASE_URL, E2E_PORT, e2eDatabaseUrl } from './e2e/e2e-env';

/**
 * End-to-end tests run their own server on port 3200 against their own database
 * (your DATABASE_URL with `_e2e` on the name), so they never touch your `pnpm dev` or its data.
 * Locally the server is `next dev` in its own build folder; in CI it is the production build.
 */
export default defineConfig({
  testDir: './e2e',
  // Creates the e2e Super Admin (see e2e/global-setup.ts).
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  // `next dev` compiles routes on first visit, which can take several seconds.
  timeout: process.env.CI ? 45_000 : 90_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: E2E_BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    // Creates and migrates the e2e database first; the server's health check needs it.
    command: `node --import tsx e2e/prepare-db.ts && pnpm exec next ${process.env.CI ? 'start' : 'dev'} --port ${E2E_PORT}`,
    url: `${E2E_BASE_URL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      DATABASE_URL: e2eDatabaseUrl(),
      NEXT_DIST_DIR: process.env.CI ? '.next' : '.next-e2e',
      BETTER_AUTH_URL: E2E_BASE_URL,
      NEXT_PUBLIC_APP_URL: E2E_BASE_URL,
    },
  },
});
