import { describe, expect, it } from 'vitest';
import { sessionsBeyondLimit } from './policy';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 12, 10, minute));
const s = (id: string, minute: number) => ({ id, createdAt: at(minute) });

describe('sessionsBeyondLimit', () => {
  it('keeps the current session and the newest others up to the limit', () => {
    const sessions = [s('a', 1), s('b', 2), s('c', 3), s('current', 4)];
    expect(sessionsBeyondLimit(sessions, 3, 'current')).toEqual(['a']);
  });

  it('keeps the current session even when it is the oldest', () => {
    const sessions = [s('current', 0), s('b', 2), s('c', 3), s('d', 4)];
    expect(sessionsBeyondLimit(sessions, 2, 'current')).toEqual(['b', 'c']);
  });

  it('removes nothing at or under the limit', () => {
    expect(sessionsBeyondLimit([s('a', 1), s('current', 2)], 3, 'current')).toEqual([]);
  });
});
