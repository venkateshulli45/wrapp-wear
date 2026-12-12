import { randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import { eq } from 'drizzle-orm';
import type { DbOrTx } from '@/lib/db';
import { account, user } from '@/lib/db/schema';
import type { Role } from '@/lib/permissions';
import { GuardError } from './guards';

export const MIN_STAFF_PASSWORD_LENGTH = 12;

/**
 * Creates a user with an email + password login, exactly as Better Auth's sign-up
 * does (scrypt hash in a `credential` account). Usable from scripts, which can't
 * load the server-only auth module.
 */
export async function createCredentialUser(
  tx: DbOrTx,
  input: { email: string; name: string; password: string; role: Role; phoneNumber?: string | null },
) {
  const email = input.email.trim().toLowerCase();
  const [existing] = await tx.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (existing) throw new GuardError('A user with this email already exists.');

  const id = randomUUID();
  const [created] = await tx
    .insert(user)
    .values({
      id,
      email,
      name: input.name.trim(),
      emailVerified: true,
      role: input.role,
      phoneNumber: input.phoneNumber ?? null,
    })
    .returning();
  await tx.insert(account).values({
    id: randomUUID(),
    userId: id,
    accountId: id,
    providerId: 'credential',
    password: await hashPassword(input.password),
  });
  return created;
}
