/**
 * Create the first Super Admin (or promote an existing user):
 *   pnpm admin:create --email owner@example.com --name "Owner"
 *   pnpm admin:create --email owner@example.com --promote
 * The password is asked for (hidden) unless ADMIN_PASSWORD is set, e.g. in CI.
 */
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { config } from 'dotenv';

config({ path: '.env', quiet: true });
config({ path: '.env.local', override: true, quiet: true });

function askHidden(question: string): Promise<string> {
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
  const output = rl as unknown as { _writeToOutput: (text: string) => void; output: NodeJS.WriteStream };
  let prompted = false;
  output._writeToOutput = (text: string) => {
    if (!prompted) {
      output.output.write(text);
      prompted = true;
    }
  };
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      process.stdout.write('\n');
      resolve(answer);
    });
  });
}

async function main() {
  const { values } = parseArgs({
    options: { email: { type: 'string' }, name: { type: 'string' }, promote: { type: 'boolean', default: false } },
  });
  const email = values.email?.trim().toLowerCase();
  if (!email) throw new Error('Pass --email you@example.com');

  const { eq } = await import('drizzle-orm');
  const { db } = await import('@/lib/db');
  const { user } = await import('@/lib/db/schema');
  const { createCredentialUser, MIN_STAFF_PASSWORD_LENGTH } = await import('@/lib/users/credentials');

  const [existing] = await db.select().from(user).where(eq(user.email, email));
  if (existing) {
    if (!values.promote) {
      console.error(`✗ A user with ${email} already exists. Re-run with --promote to make them a Super Admin.`);
      process.exit(1);
    }
    await db.update(user).set({ role: 'super_admin', banned: false, banReason: null }).where(eq(user.id, existing.id));
    console.info(`✓ ${email} is now a Super Admin.`);
    process.exit(0);
  }

  const name = values.name?.trim() || 'Owner';
  const password = process.env.ADMIN_PASSWORD ?? (await askHidden(`Password for ${email}: `));
  if (password.length < MIN_STAFF_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_STAFF_PASSWORD_LENGTH} characters.`);
  }

  await createCredentialUser(db, { email, name, password, role: 'super_admin' });
  console.info(`✓ Created Super Admin ${email}. Sign in at /admin/login.`);
  process.exit(0);
}

main().catch((error) => {
  console.error('✗', error instanceof Error ? error.message : error);
  process.exit(1);
});
