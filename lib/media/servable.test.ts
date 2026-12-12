import { describe, expect, it } from 'vitest';
import { isServableImage } from './servable';

describe('isServableImage', () => {
  it('allows uploaded and bundled sample photos', () => {
    expect(isServableImage('/media/3f2b1c9e-7d4a-4c1b-9a2e-1b2c3d4e5f60.jpg')).toBe(true);
    expect(isServableImage('/seed/placeholder-1.svg')).toBe(true);
  });

  it('refuses anything else', () => {
    expect(isServableImage('/images/placeholder-1.jpg')).toBe(false);
    expect(isServableImage('https://example.com/a.jpg')).toBe(false);
    expect(isServableImage(null)).toBe(false);
    expect(isServableImage('/media/../.env.local')).toBe(false);
  });
});
