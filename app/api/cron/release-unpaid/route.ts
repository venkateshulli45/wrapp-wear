import { timingSafeEqual } from 'node:crypto';
import { releaseUnpaidOrdersCore } from '@/lib/checkout/release';
import { getEnv } from '@/lib/env';

function authorised(request: Request): boolean {
  const given = Buffer.from(request.headers.get('authorization') ?? '');
  const expected = Buffer.from(`Bearer ${getEnv().CRON_SECRET}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * POST /api/cron/release-unpaid — run every 5–10 minutes from the server's cron:
 *   curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" https://<site>/api/cron/release-unpaid
 */
export async function POST(request: Request) {
  if (!authorised(request)) return Response.json({ error: 'Unauthorized' }, { status: 401 });
  return Response.json(await releaseUnpaidOrdersCore());
}
