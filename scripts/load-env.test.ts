import { describe, expect, it } from 'vitest';
import { withDatabaseSuffix } from './load-env';

describe('withDatabaseSuffix', () => {
  it('adds the suffix to the database name once, keeping options', () => {
    expect(withDatabaseSuffix('postgresql://u:p@localhost:5432/wrapwear?sslmode=disable', '_e2e')).toBe(
      'postgresql://u:p@localhost:5432/wrapwear_e2e?sslmode=disable',
    );
    expect(withDatabaseSuffix('postgresql://u:p@localhost:5432/wrapwear_e2e', '_e2e')).toBe(
      'postgresql://u:p@localhost:5432/wrapwear_e2e',
    );
  });
});
