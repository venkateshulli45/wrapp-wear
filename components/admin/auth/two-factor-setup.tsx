'use client';

import { useRouter } from 'next/navigation';
import QRCode from 'qrcode';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { twoFactor } from '@/lib/auth-client';

type Step =
  | { name: 'password' }
  | { name: 'scan'; qr: string; secret: string; backupCodes: string[] }
  | { name: 'codes'; backupCodes: string[] };

export function TwoFactorSetup({ doneHref = '/admin' }: { doneHref?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>({ name: 'password' });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const password = String(new FormData(event.currentTarget).get('password'));
    const { data, error: enableError } = await twoFactor.enable({ password });
    setPending(false);
    if (enableError || !data) {
      setError(
        enableError?.status === 400 ? 'Password is incorrect.' : (enableError?.message ?? 'Could not start setup.'),
      );
      return;
    }
    const secret = new URL(data.totpURI).searchParams.get('secret') ?? '';
    setStep({
      name: 'scan',
      qr: await QRCode.toDataURL(data.totpURI, { margin: 1, width: 200 }),
      secret,
      backupCodes: data.backupCodes,
    });
  }

  async function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (step.name !== 'scan') return;
    setPending(true);
    setError(null);
    const code = String(new FormData(event.currentTarget).get('code')).replace(/\s+/g, '');
    const { error: verifyError } = await twoFactor.verifyTotp({ code });
    setPending(false);
    if (verifyError) {
      setError('That code didn’t match. Wait for a new code in your app and try again.');
      return;
    }
    setStep({ name: 'codes', backupCodes: step.backupCodes });
  }

  if (step.name === 'password') {
    return (
      <form method="post" onSubmit={start} className="grid gap-4">
        <div className="grid gap-2">
          <Label htmlFor="password">Confirm your password</Label>
          <Input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
        </div>
        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? 'Starting…' : 'Continue'}
        </Button>
      </form>
    );
  }

  if (step.name === 'scan') {
    return (
      <form method="post" onSubmit={confirm} className="grid gap-4">
        <p className="text-sm">Scan this with your authenticator app, then enter the code it shows.</p>
        {/* biome-ignore lint/performance/noImgElement: data-URL QR code, not a remote image */}
        <img
          src={step.qr}
          alt="QR code for your authenticator app"
          width={200}
          height={200}
          className="rounded-md border bg-white p-2"
        />
        <p className="text-muted-foreground text-xs">
          Can’t scan? Enter this key instead: <code className="break-all font-mono text-foreground">{step.secret}</code>
        </p>
        <div className="grid gap-2">
          <Label htmlFor="code">6-digit code</Label>
          <Input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            required
            autoFocus
            className="text-lg tracking-widest"
          />
        </div>
        {error ? (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? 'Checking…' : 'Turn on two-step verification'}
        </Button>
      </form>
    );
  }

  return (
    <div className="grid gap-4">
      <p className="text-sm">
        Two-step verification is on. Save these backup codes somewhere safe. Each one works once if you lose your phone,
        and they won’t be shown again.
      </p>
      <ul className="grid grid-cols-2 gap-2 rounded-md border bg-card p-4 font-mono text-sm">
        {step.backupCodes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={async () => {
            await navigator.clipboard.writeText(step.backupCodes.join('\n'));
            toast.success('Backup codes copied');
          }}
        >
          Copy codes
        </Button>
        <Button
          type="button"
          onClick={() => {
            router.push(doneHref);
            router.refresh();
          }}
        >
          I’ve saved them
        </Button>
      </div>
    </div>
  );
}
