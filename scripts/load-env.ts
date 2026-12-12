import { config } from 'dotenv';

/**
 * Loads .env then .env.local (which wins over .env), without overriding variables already set
 * in the environment — the same order Next.js uses. Lets tests point scripts at another database.
 */
export function loadEnvFiles(): void {
  const fromFiles: Record<string, string> = {};
  config({ path: '.env', processEnv: fromFiles, quiet: true });
  config({ path: '.env.local', processEnv: fromFiles, override: true, quiet: true });
  for (const [key, value] of Object.entries(fromFiles)) {
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

/** The same database URL with a suffix on the database name, e.g. `wrapwear` → `wrapwear_e2e`. */
export function withDatabaseSuffix(url: string, suffix: string): string {
  const parsed = new URL(url);
  if (!parsed.pathname.endsWith(suffix)) parsed.pathname = `${parsed.pathname}${suffix}`;
  return parsed.toString();
}
