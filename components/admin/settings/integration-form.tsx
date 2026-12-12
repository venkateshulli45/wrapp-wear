'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { saveIntegration, testIntegration } from '@/app/(admin)/admin/(shell)/settings/integrations/[provider]/actions';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { IntegrationDefinition } from '@/lib/integrations/definitions';
import type { IntegrationState } from '@/lib/integrations/state';
import { Section, SwitchField, TextField } from './fields';

export function IntegrationForm({
  definition,
  state,
  webhookUrl,
}: {
  definition: IntegrationDefinition;
  state: IntegrationState;
  webhookUrl?: string;
}) {
  const router = useRouter();
  const [mode, setMode] = useState(state.mode);
  const [enabled, setEnabled] = useState(state.isEnabled);
  const [config, setConfig] = useState<Record<string, string>>(state.config);
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [saving, startSaving] = useTransition();
  const [testing, startTesting] = useTransition();

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startSaving(async () => {
      const result = await saveIntegration({
        provider: definition.provider,
        mode,
        isEnabled: enabled,
        config,
        secrets,
      });
      if (!result.ok) return void toast.error(result.error);
      toast.success(`${definition.name} settings saved`);
      setSecrets({});
      router.refresh();
    });
  }

  function runTest() {
    startTesting(async () => {
      const result = await testIntegration({ provider: definition.provider });
      if (!result.ok) return void toast.error(result.error);
      if (result.data.ok) toast.success(result.data.message);
      else toast.error(result.data.message);
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={onSubmit} className="rounded-lg border bg-card p-6">
      {!state.readable ? (
        <p role="alert" className="mb-6 rounded-md bg-[var(--danger-soft)] px-4 py-3 text-destructive text-sm">
          Stored keys can’t be read — re-enter them. This happens when the server’s encryption key changes. Until then{' '}
          {definition.name} is treated as off.
        </p>
      ) : null}

      <Section title="Mode" description="Use test mode until a few test orders have gone through end to end.">
        <RadioGroup value={mode} onValueChange={(value) => setMode(value as typeof mode)} className="grid gap-3">
          {(['sandbox', 'live'] as const).map((option) => (
            <div key={option} className="flex items-center gap-3">
              <RadioGroupItem value={option} id={`mode-${option}`} />
              <Label htmlFor={`mode-${option}`} className="font-normal">
                {definition.modeLabels[option]}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </Section>

      <Section
        title="Keys"
        description="Secret keys are stored encrypted and never shown again. Leave a field empty to keep the saved key."
      >
        {definition.configFields.map((field) => (
          <TextField
            key={field.key}
            id={field.key}
            label={field.label}
            hint={field.hint}
            pattern={field.pattern}
            placeholder={field.placeholder}
            value={config[field.key] ?? ''}
            onChange={(event) => setConfig((current) => ({ ...current, [field.key]: event.target.value }))}
            autoComplete="off"
          />
        ))}
        {definition.secretFields.map((field) => {
          const hint = state.secretHints[field.key];
          return (
            <TextField
              key={field.key}
              id={field.key}
              label={field.label}
              type="password"
              autoComplete="new-password"
              placeholder={hint ?? 'Not saved yet'}
              hint={hint ? `Saved key ends in ${hint.slice(-4)}. Type a new one to replace it.` : field.hint}
              value={secrets[field.key] ?? ''}
              onChange={(event) => setSecrets((current) => ({ ...current, [field.key]: event.target.value }))}
            />
          );
        })}
        {webhookUrl ? (
          <div className="grid gap-2">
            <Label htmlFor="webhook-url">Webhook URL to paste in {definition.name}</Label>
            <div className="flex gap-2">
              <Input id="webhook-url" readOnly value={webhookUrl} onFocus={(event) => event.currentTarget.select()} />
              <Button
                type="button"
                variant="outline"
                onClick={async () => {
                  await navigator.clipboard.writeText(webhookUrl);
                  toast.success('Webhook URL copied');
                }}
              >
                Copy
              </Button>
            </div>
          </div>
        ) : null}
      </Section>

      <Section title="Use in the store" description="When this is off, the store hides what depends on it.">
        <SwitchField
          id="enabled"
          label={`Turn ${definition.name} on`}
          hint="All keys must be filled in first."
          checked={enabled}
          onCheckedChange={setEnabled}
        />
      </Section>

      <div className="flex flex-wrap justify-end gap-2 pt-2">
        <Button type="button" variant="outline" disabled={testing || !state.configured} onClick={runTest}>
          {testing ? 'Testing…' : 'Test connection'}
        </Button>
        <Button type="submit" disabled={saving}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}
