import { readFile } from 'node:fs/promises';
import { CONTENT_TYPES, type ImageType, resolveMediaPath } from '@/lib/media/storage';

/** GET /media/<uuid>.<ext> — uploaded product photos, cached for a year (names never change). */
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const filePath = resolveMediaPath(name);
  if (!filePath) return new Response('Not found', { status: 404 });
  try {
    const body = await readFile(filePath);
    const type = name.split('.').pop() as ImageType;
    return new Response(body, {
      headers: {
        'content-type': CONTENT_TYPES[type],
        'cache-control': 'public, max-age=31536000, immutable',
        'x-content-type-options': 'nosniff',
      },
    });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
