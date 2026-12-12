import { describe, expect, it } from 'vitest';
import { parseEnv } from './env';

const valid = {
  DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:5433/fullstack_base',
  BETTER_AUTH_SECRET: 'a'.repeat(32),
  BETTER_AUTH_URL: 'http://localhost:3000',
  INTEGRATION_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  CRON_SECRET: 'c'.repeat(32),
};

describe('parseEnv', () => {
  it('accepts a valid env', () => {
    expect(parseEnv(valid)).toMatchObject({ ...valid, NODE_ENV: 'development' });
  });

  it('lists every missing variable', () => {
    expect(() => parseEnv({})).toThrow(
      /DATABASE_URL[\s\S]*BETTER_AUTH_SECRET[\s\S]*BETTER_AUTH_URL[\s\S]*INTEGRATION_ENCRYPTION_KEY[\s\S]*CRON_SECRET/,
    );
  });

  it('rejects a short secret', () => {
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: 'short' })).toThrow(/at least 32/);
  });

  it('rejects the .env.example placeholder secret', () => {
    expect(() =>
      parseEnv({ ...valid, BETTER_AUTH_SECRET: 'replace-with-a-long-random-secret-of-32-chars-or-more' }),
    ).toThrow(/placeholder/);
  });

  it('rejects a non-postgres database URL', () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: 'mysql://localhost/db' })).toThrow(/postgres/);
  });

  it('rejects INTEGRATION_ENCRYPTION_KEY that is not 32 bytes base64', () => {
    expect(() => parseEnv({ ...valid, INTEGRATION_ENCRYPTION_KEY: 'abc' })).toThrow(/INTEGRATION_ENCRYPTION_KEY/);
    expect(() => parseEnv({ ...valid, INTEGRATION_ENCRYPTION_KEY: Buffer.alloc(16, 1).toString('base64') })).toThrow(
      /INTEGRATION_ENCRYPTION_KEY/,
    );
  });

  it('rejects CRON_SECRET shorter than 32 chars', () => {
    expect(() => parseEnv({ ...valid, CRON_SECRET: 'short' })).toThrow(/CRON_SECRET/);
  });
});
