const SECRET_KEY = /secret|token|password|key/i;
export const REDACTED = '[redacted]';

/** Deep copy with every secret-looking field replaced, so audit rows never hold credentials. */
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value).map(([field, inner]) => [field, SECRET_KEY.test(field) ? REDACTED : redact(inner)]),
    );
  }
  return value;
}
