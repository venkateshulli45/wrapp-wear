import type { DeliveryZone } from '@/lib/db/schema/orders';

/** Where Wrrap Wear delivers, by the first three digits of the PIN code (spec: five districts). */
const AREAS: Record<string, { district: string; zone: DeliveryZone }> = {
  '530': { district: 'Visakhapatnam', zone: 'A' },
  '531': { district: 'Visakhapatnam', zone: 'B' },
  '535': { district: 'Vizianagaram', zone: 'B' },
  '532': { district: 'Srikakulam', zone: 'B' },
  '533': { district: 'East Godavari', zone: 'B' },
  '534': { district: 'West Godavari', zone: 'B' },
};

export const UNSERVICEABLE_PIN_MESSAGE = 'We don’t deliver to this PIN code yet.';

export function lookupPincode(pin: string): { district: string; zone: DeliveryZone } | null {
  const trimmed = pin.trim();
  if (!/^[1-9][0-9]{5}$/.test(trimmed)) return null;
  return AREAS[trimmed.slice(0, 3)] ?? null;
}
