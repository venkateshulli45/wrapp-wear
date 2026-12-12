import { relations, sql } from 'drizzle-orm';
import { boolean, check, index, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid } from 'drizzle-orm/pg-core';
import { user } from './auth';

/** Mirror of 003_admin_system.sql. */

export const integrationProvider = pgEnum('integration_provider', ['cashfree', 'delhivery', 'sms']);
export const integrationMode = pgEnum('integration_mode', ['sandbox', 'live']);
export type IntegrationProvider = (typeof integrationProvider.enumValues)[number];
export type IntegrationMode = (typeof integrationMode.enumValues)[number];

const tz = { withTimezone: true } as const;

export const staffInvitation = pgTable(
  'staff_invitation',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    email: text('email').notNull(),
    role: text('role').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: text('invited_by').references(() => user.id, { onDelete: 'set null' }),
    expiresAt: timestamp('expires_at', tz).notNull(),
    acceptedAt: timestamp('accepted_at', tz),
    revokedAt: timestamp('revoked_at', tz),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  },
  (table) => [
    index('staff_invitation_email_idx').on(table.email),
    check(
      'staff_invitation_role_check',
      sql`${table.role} IN ('super_admin', 'admin', 'order_manager', 'catalog_manager', 'support')`,
    ),
  ],
);

export const auditLog = pgTable(
  'audit_log',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorUserId: text('actor_user_id').references(() => user.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    before: jsonb('before'),
    after: jsonb('after'),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  },
  (table) => [
    index('audit_log_entity_idx').on(table.entityType, table.entityId),
    index('audit_log_actor_idx').on(table.actorUserId, table.createdAt),
    index('audit_log_created_idx').on(table.createdAt),
  ],
);

export const appSetting = pgTable('app_setting', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
});

export const integration = pgTable('integration', {
  id: uuid('id').primaryKey().defaultRandom(),
  provider: integrationProvider('provider').notNull().unique(),
  mode: integrationMode('mode').default('sandbox').notNull(),
  isEnabled: boolean('is_enabled').default(false).notNull(),
  config: jsonb('config').$type<Record<string, string>>().default({}).notNull(),
  secretsCiphertext: text('secrets_ciphertext'),
  secretsHint: jsonb('secrets_hint').$type<Record<string, string>>().default({}).notNull(),
  lastTestedAt: timestamp('last_tested_at', tz),
  lastTestOk: boolean('last_test_ok'),
  lastTestMessage: text('last_test_message'),
  updatedBy: text('updated_by').references(() => user.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', tz).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', tz).defaultNow().notNull(),
});

export const webhookEvent = pgTable(
  'webhook_event',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    provider: integrationProvider('provider').notNull(),
    externalEventId: text('external_event_id').notNull(),
    eventType: text('event_type'),
    payload: jsonb('payload').notNull(),
    signatureValid: boolean('signature_valid').notNull(),
    receivedAt: timestamp('received_at', tz).defaultNow().notNull(),
    processedAt: timestamp('processed_at', tz),
    error: text('error'),
  },
  (table) => [unique('webhook_event_provider_external_id_unique').on(table.provider, table.externalEventId)],
);

export const auditLogRelations = relations(auditLog, ({ one }) => ({
  actor: one(user, { fields: [auditLog.actorUserId], references: [user.id] }),
}));

export const staffInvitationRelations = relations(staffInvitation, ({ one }) => ({
  inviter: one(user, { fields: [staffInvitation.invitedBy], references: [user.id] }),
}));
