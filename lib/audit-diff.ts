import { isDeepStrictEqual } from 'node:util';

export type DiffEntry = { path: string; before: unknown; after: unknown };

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Changed leaves between two audit snapshots, e.g. { path: 'b.c', before: 2, after: 5 }. */
export function diffObjects(before: unknown, after: unknown, prefix = ''): DiffEntry[] {
  const left = before ?? undefined;
  const right = after ?? undefined;
  if (isPlainObject(left) || isPlainObject(right)) {
    const a = isPlainObject(left) ? left : {};
    const b = isPlainObject(right) ? right : {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    return keys.flatMap((key) => diffObjects(a[key], b[key], prefix ? `${prefix}.${key}` : key));
  }
  return isDeepStrictEqual(left, right) ? [] : [{ path: prefix, before: left, after: right }];
}
