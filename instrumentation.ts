/**
 * Runs once when the Next.js server starts (dev and `next start`).
 * Validating here makes a bad .env fail immediately instead of on the first request.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { getEnv } = await import('./lib/env');
    getEnv();
  }
}
