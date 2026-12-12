import { z } from 'zod';

/**
 * Server environment variables. Add new ones here so a missing or invalid value
 * fails at startup (see instrumentation.ts) with a clear message.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z
    .string({ error: 'is required' })
    .refine((url) => /^postgres(ql)?:\/\//.test(url), 'must be a postgres:// or postgresql:// URL'),
  BETTER_AUTH_SECRET: z
    .string({ error: 'is required' })
    .min(32, 'must be at least 32 characters (openssl rand -hex 32)')
    .refine((secret) => !secret.startsWith('replace-with'), 'is still the .env.example placeholder'),
  BETTER_AUTH_URL: z.url({
    error: (issue) => (issue.input === undefined ? 'is required' : 'must be a full URL, e.g. http://localhost:3000'),
  }),
  NEXT_PUBLIC_APP_URL: z.url().optional().or(z.literal('')),
  INTEGRATION_ENCRYPTION_KEY: z
    .string({ error: 'is required' })
    .refine(
      (value) => /^[A-Za-z0-9+/]+={0,2}$/.test(value) && Buffer.from(value, 'base64').length === 32,
      'must be 32 random bytes in base64 (openssl rand -base64 32)',
    ),
  CRON_SECRET: z.string({ error: 'is required' }).min(32, 'must be at least 32 characters (openssl rand -hex 32)'),
  // Where product photos are stored (defaults to ./uploads). Keep it outside the deployed build.
  UPLOAD_DIR: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => `  - ${issue.path.join('.')}: ${issue.message}`).join('\n');
    throw new Error(`Invalid environment variables:\n${problems}\n\nCheck .env.local (see .env.example).`);
  }
  return result.data;
}

let cached: Env | undefined;

/** Validated server env. Parsed once on first call. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
