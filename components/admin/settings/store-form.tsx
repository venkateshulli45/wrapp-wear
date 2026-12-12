'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { type StoreSettingsInput, saveStoreSettings } from '@/app/(admin)/admin/(shell)/settings/actions';
import { Button } from '@/components/ui/button';
import { Section, SwitchField, TextField } from './fields';

export function StoreSettingsForm({ initial }: { initial: StoreSettingsInput }) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [pending, startTransition] = useTransition();
  const set = <K extends keyof StoreSettingsInput>(key: K, value: StoreSettingsInput[K]) =>
    setValues((current) => ({ ...current, [key]: value }));
  const text = (key: keyof StoreSettingsInput) => ({
    value: String(values[key]),
    onChange: (event: React.ChangeEvent<HTMLInputElement>) => set(key, event.target.value as never),
  });

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveStoreSettings(values);
      if (!result.ok) return void toast.error(result.error);
      toast.success(result.data.changed.length ? 'Store settings saved' : 'Nothing to save, no changes');
      router.refresh();
    });
  }

  return (
    <form method="post" onSubmit={onSubmit} className="rounded-lg border bg-card p-6">
      <Section title="Store details" description="Shown on invoices and the Contact page.">
        <TextField id="storeName" label="Store name" required {...text('storeName')} />
        <TextField id="supportEmail" label="Support email" type="email" {...text('supportEmail')} />
        <TextField
          id="supportPhone"
          label="Support phone"
          inputMode="tel"
          placeholder="+91 98480 00000"
          {...text('supportPhone')}
        />
        <TextField id="gstin" label="GSTIN" placeholder="37ABCDE1234F1Z5" {...text('gstin')} />
      </Section>

      <Section
        title="Cash on delivery"
        description="Delhivery collects the cash and pays it out 3 to 5 days after delivery."
      >
        <SwitchField
          id="codEnabled"
          label="Offer cash on delivery"
          checked={values.codEnabled}
          onCheckedChange={(checked) => set('codEnabled', checked)}
        />
        <TextField
          id="codMax"
          label="Largest order allowed for COD"
          prefix="₹"
          inputMode="decimal"
          disabled={!values.codEnabled}
          {...text('codMaxOrderRupees')}
        />
        <TextField
          id="codFee"
          label="Extra charge for COD"
          prefix="₹"
          inputMode="decimal"
          hint="Delhivery charges about ₹41 more for a COD parcel. Leave at 0 to absorb it."
          disabled={!values.codEnabled}
          {...text('codExtraFeeRupees')}
        />
      </Section>

      <Section
        title="Online payment discount"
        description="A small discount for paying online usually costs less than the COD fee it avoids."
      >
        <SwitchField
          id="prepaidDiscount"
          label="Give a discount for paying online"
          checked={values.prepaidDiscountEnabled}
          onCheckedChange={(checked) => set('prepaidDiscountEnabled', checked)}
        />
        <TextField
          id="prepaidPercent"
          label="Discount"
          suffix="% off"
          inputMode="decimal"
          disabled={!values.prepaidDiscountEnabled}
          {...text('prepaidDiscountPercent')}
        />
      </Section>

      <Section title="Returns" description="How long customers have to ask for a return, and when the refund goes out.">
        <TextField
          id="returnWindow"
          label="Return window"
          suffix="days after delivery"
          inputMode="numeric"
          {...text('returnWindowDays')}
        />
        <SwitchField
          id="autoRefund"
          label="Refund as soon as Delhivery picks up the return"
          hint="Meets the 3-hour refund promise, but the item hasn’t been checked yet. Leave off until Delhivery confirms quality-checked pickups."
          checked={values.autoRefundOnPickup}
          onCheckedChange={(checked) => set('autoRefundOnPickup', checked)}
        />
      </Section>

      <div className="flex justify-end pt-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : 'Save store settings'}
        </Button>
      </div>
    </form>
  );
}
