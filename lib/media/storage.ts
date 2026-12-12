import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { GuardError } from '@/lib/users/guards';
import { MAX_UPLOAD_BYTES } from './limits';

/** Product photos: checked by content, stored on the server's disk, served from /media/<file>. */

export { MAX_UPLOAD_BYTES };
export type ImageType = 'jpg' | 'png' | 'webp';
export const CONTENT_TYPES: Record<ImageType, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };
const MEDIA_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

export function uploadDir(): string {
  return process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads');
}

export function sniffImageType(bytes: Uint8Array): ImageType | null {
  const starts = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte);
  if (starts(0xff, 0xd8, 0xff)) return 'jpg';
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'png';
  if (
    starts(0x52, 0x49, 0x46, 0x46) &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return 'webp';
  }
  return null;
}

export function validateUpload(bytes: Uint8Array, _name: string): ImageType {
  const type = sniffImageType(bytes);
  if (!type) throw new GuardError('Upload a JPEG, PNG or WebP photo.');
  if (bytes.byteLength > MAX_UPLOAD_BYTES) throw new GuardError('Photos must be 5 MB or smaller.');
  return type;
}

export async function saveUpload(file: File): Promise<{ url: string; bytes: number }> {
  if (file.size > MAX_UPLOAD_BYTES) throw new GuardError('Photos must be 5 MB or smaller.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = validateUpload(bytes, file.name);
  const name = `${randomUUID()}.${type}`;
  await mkdir(uploadDir(), { recursive: true });
  await writeFile(path.join(uploadDir(), name), bytes);
  return { url: `/media/${name}`, bytes: bytes.byteLength };
}

/** Absolute path for a stored file name, or null for anything that isn't one of ours. */
export function resolveMediaPath(name: string): string | null {
  return MEDIA_NAME.test(name) ? path.join(uploadDir(), name) : null;
}
