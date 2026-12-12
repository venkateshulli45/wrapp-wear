import { sql } from 'drizzle-orm';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Liveness + database check for load balancers, uptime monitors and Docker healthchecks. */
export async function GET() {
  const startedAt = Date.now();
  try {
    await db.execute(sql`select 1`);
    return Response.json({ status: 'ok', database: 'ok', latencyMs: Date.now() - startedAt });
  } catch (error) {
    console.error('Health check failed:', error);
    return Response.json({ status: 'error', database: 'unreachable' }, { status: 503 });
  }
}
