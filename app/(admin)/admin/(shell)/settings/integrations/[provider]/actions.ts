'use server';

import { runAction } from '@/lib/actions';
import { type SaveIntegrationInput, saveIntegrationCore, testIntegrationCore } from '@/lib/integrations/config';

export async function saveIntegration(input: SaveIntegrationInput) {
  return runAction('settings:integrations', async (ctx) => {
    await saveIntegrationCore(ctx, input);
  });
}

export async function testIntegration(input: { provider: string }) {
  return runAction('settings:integrations', () => testIntegrationCore(input));
}
