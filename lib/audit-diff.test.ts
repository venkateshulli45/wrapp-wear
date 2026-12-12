import { describe, expect, it } from 'vitest';
import { diffObjects } from './audit-diff';

describe('diffObjects', () => {
  it('lists only changed leaves with dotted paths', () => {
    expect(diffObjects({ a: 1, b: { c: 2, d: 3 } }, { a: 1, b: { c: 5, d: 3 }, e: true })).toEqual([
      { path: 'b.c', before: 2, after: 5 },
      { path: 'e', before: undefined, after: true },
    ]);
  });

  it('handles creation and deletion', () => {
    expect(diffObjects(null, { role: 'admin' })).toEqual([{ path: 'role', before: undefined, after: 'admin' }]);
    expect(diffObjects({ role: 'admin' }, null)).toEqual([{ path: 'role', before: 'admin', after: undefined }]);
  });

  it('compares arrays as values', () => {
    expect(diffObjects({ keys: ['a'] }, { keys: ['a', 'b'] })).toEqual([
      { path: 'keys', before: ['a'], after: ['a', 'b'] },
    ]);
    expect(diffObjects({ keys: ['a'] }, { keys: ['a'] })).toEqual([]);
  });

  it('treats a primitive change at the top level as one entry', () => {
    expect(diffObjects('x', 'y')).toEqual([{ path: '', before: 'x', after: 'y' }]);
  });
});
