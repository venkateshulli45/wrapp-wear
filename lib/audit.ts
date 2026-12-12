import 'server-only';
import { headers } from 'next/headers';
import type { DbOrTx } from '@/lib/db';
import { auditLog } from '@/lib/db/schema';
import { redact } from '@/lib/audit-redact';

export { REDACTED, redact } from '@/lib/audit-redact';

export type AuditActor = { userId: string | null; ip?: string | null; userAgent?: string | null };

export type AuditEntry = {
  actor: AuditActor;
  action: string;
  entityType: string;
  entityId: string | null;
  before?: unknown;
  after?: unknown;
};

/** Append one audit row. Secrets are redacted. Pass the transaction doing the change. */
export async function recordAudit(tx: DbOrTx, entry: AuditEntry): Promise<void> {
  await tx.insert(auditLog).values({
    actorUserId: entry.actor.userId,
    ip: entry.actor.ip ?? null,
    userAgent: entry.actor.userAgent ?? null,
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    before: entry.before === undefined ? null : redact(entry.before),
    after: entry.after === undefined ? null : redact(entry.after),
  });
}

/** The acting user plus this request's IP (first X-Forwarded-For hop) and user agent. */
export async function getRequestActor(userId: string): Promise<AuditActor> {
  const h = await headers();
  const forwarded = h.get('x-forwarded-for')?.split(',')[0]?.trim();
  return { userId, ip: forwarded || h.get('x-real-ip'), userAgent: h.get('user-agent') };
}
