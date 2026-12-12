'use client';

import { useState, useTransition } from 'react';
import { toast } from 'sonner';
import { saveAddress } from '@/app/(store)/account/addresses/actions';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { lookupPincode, UNSERVICEABLE_PIN_MESSAGE } from '@/lib/delivery/areas';
import { formatMobile } from '@/lib/phone';

export type AddressFormValue = {
  id?: string;
  fullName: string;
  phone: string;
  line1: string;
  line2: string;
  landmark: string;
  city: string;
  pincode: string;
  isDefault: boolean;
};

export function AddressForm({
  initial,
  submitLabel = 'Save address',
  onSaved,
  onCancel,
}: {
  initial: AddressFormValue;
  submitLabel?: string;
  onSaved: (saved: { id: string }) => void;
  onCancel?: () => void;
}) {
  const [values, setValues] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const set = (key: keyof AddressFormValue) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setValues((current) => ({ ...current, [key]: event.target.value }));
  const area = values.pincode.length === 6 ? lookupPincode(values.pincode) : null;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await saveAddress(values);
      if (!result.ok) return setError(result.error);
      toast.success('Address saved');
      onSaved({ id: result.data.id });
    });
  }

  return (
    <form method="post" onSubmit={onSubmit} className="grid gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          id="fullName"
          label="Full name"
          value={values.fullName}
          onChange={set('fullName')}
          autoComplete="name"
          required
        />
        <Field
          id="phone"
          label="Mobile number"
          value={values.phone}
          onChange={set('phone')}
          type="tel"
          autoComplete="tel-national"
          required
        />
      </div>
      <div className="grid gap-1.5">
        <Field
          id="pincode"
          label="PIN code"
          value={values.pincode}
          onChange={set('pincode')}
          inputMode="numeric"
          maxLength={6}
          autoComplete="postal-code"
          required
        />
        {values.pincode.length === 6 ? (
          <p className={area ? 'text-[var(--deal)] text-xs' : 'text-destructive text-xs'}>
            {area
              ? `Delivers to ${area.district} in ${area.zone === 'A' ? 'about 1 day' : 'about 2 days'}`
              : UNSERVICEABLE_PIN_MESSAGE}
          </p>
        ) : null}
      </div>
      <Field
        id="line1"
        label="House no., building, street"
        value={values.line1}
        onChange={set('line1')}
        autoComplete="address-line1"
        required
      />
      <Field
        id="line2"
        label="Area, colony (optional)"
        value={values.line2}
        onChange={set('line2')}
        autoComplete="address-line2"
      />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id="landmark" label="Landmark (optional)" value={values.landmark} onChange={set('landmark')} />
        <Field
          id="city"
          label="Town or city"
          value={values.city}
          onChange={set('city')}
          autoComplete="address-level2"
          required
        />
      </div>
      <div className="flex items-center gap-2">
        <Checkbox
          id="isDefault"
          checked={values.isDefault}
          onCheckedChange={(checked) => setValues((current) => ({ ...current, isDefault: checked === true }))}
        />
        <Label htmlFor="isDefault" className="font-normal">
          Use as my default address
        </Label>
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? 'Saving…' : submitLabel}
        </Button>
        {onCancel ? (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function Field({ id, label, ...props }: React.ComponentProps<typeof Input> & { id: string; label: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...props} />
    </div>
  );
}

export function emptyAddress(customer: { name: string; phoneNumber: string | null }): AddressFormValue {
  return {
    fullName: customer.name,
    phone: formatMobile(customer.phoneNumber),
    line1: '',
    line2: '',
    landmark: '',
    city: '',
    pincode: '',
    isDefault: false,
  };
}

export function AddressSummary({
  value,
}: {
  value: {
    fullName: string;
    phone: string;
    line1: string;
    line2: string | null;
    landmark: string | null;
    city: string;
    district: string;
    pincode: string;
  };
}) {
  return (
    <address className="text-sm not-italic leading-relaxed">
      <span className="font-medium">{value.fullName}</span>
      <span className="ml-2 text-muted-foreground">{formatMobile(value.phone)}</span>
      <br />
      {value.line1}
      {value.line2 ? `, ${value.line2}` : ''}
      {value.landmark ? `, near ${value.landmark}` : ''}
      <br />
      {value.city}, {value.district} {value.pincode}
    </address>
  );
}
