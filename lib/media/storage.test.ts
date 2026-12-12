import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAX_UPLOAD_BYTES, resolveMediaPath, sniffImageType, uploadDir, validateUpload } from './storage';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const jpg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 0]);
const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
const text = new TextEncoder().encode('just text pretending to be a photo');

describe('sniffImageType', () => {
  it('recognises PNG, JPEG and WebP by their bytes', () => {
    expect(sniffImageType(png)).toBe('png');
    expect(sniffImageType(jpg)).toBe('jpg');
    expect(sniffImageType(webp)).toBe('webp');
  });

  it('rejects anything else, whatever it is called', () => {
    expect(sniffImageType(text)).toBeNull();
    expect(sniffImageType(new Uint8Array())).toBeNull();
  });
});

describe('validateUpload', () => {
  it('refuses non-images and large files with clear messages', () => {
    expect(() => validateUpload(text, 'photo.jpg')).toThrow('Upload a JPEG, PNG or WebP photo.');
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    big.set(png);
    expect(() => validateUpload(big, 'big.png')).toThrow('Photos must be 5 MB or smaller.');
    expect(validateUpload(png, 'ok.png')).toBe('png');
  });
});

describe('resolveMediaPath', () => {
  it('only serves generated file names from the upload folder', () => {
    expect(resolveMediaPath('../.env.local')).toBeNull();
    expect(resolveMediaPath('a/b.jpg')).toBeNull();
    expect(resolveMediaPath('x.gif')).toBeNull();
    expect(resolveMediaPath('3f2b1c9e-7d4a-4c1b-9a2e-1b2c3d4e5f60.JPG')).toBeNull();
    const name = '3f2b1c9e-7d4a-4c1b-9a2e-1b2c3d4e5f60.webp';
    expect(resolveMediaPath(name)).toBe(path.join(uploadDir(), name));
  });
});
