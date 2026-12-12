import {
  deliveryZone,
  type PaymentMethod,
  type PaymentStatus,
  paymentMethod,
  paymentStatus,
} from '@/lib/db/schema/orders';
import { STATUS_GROUP_KEYS, type StatusGroup } from './state';

/** The order list's filters, read from the URL (spec §3 Order tracking). Invalid values are dropped. */
export type OrderFilters = {
  group: StatusGroup | 'all';
  page: number;
  q?: string;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  zone?: 'A' | 'B';
  district?: string;
  from?: Date;
  to?: Date;
};

type Params = Record<string, string | string[] | undefined>;
const one = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value)?.trim() || undefined;
const pick = <T extends string>(value: string | undefined, allowed: readonly T[]) =>
  value && (allowed as readonly string[]).includes(value) ? (value as T) : undefined;

/** A YYYY-MM-DD date at the start or end of that day in India time. */
function istDay(value: string | undefined, edge: 'start' | 'end'): Date | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T${edge === 'start' ? '00:00:00.000' : '23:59:59.999'}+05:30`);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export function parseOrderFilters(params: Params): OrderFilters {
  const filters: OrderFilters = {
    group: pick(one(params.group), [...STATUS_GROUP_KEYS, 'all'] as const) ?? 'new',
    page: Math.max(1, Math.floor(Number(one(params.page))) || 1),
  };
  const optional = {
    q: one(params.q),
    paymentMethod: pick(one(params.paymentMethod), paymentMethod.enumValues),
    paymentStatus: pick(one(params.paymentStatus), paymentStatus.enumValues),
    zone: pick(one(params.zone), deliveryZone.enumValues),
    district: one(params.district),
    from: istDay(one(params.from), 'start'),
    to: istDay(one(params.to), 'end'),
  };
  for (const [key, value] of Object.entries(optional)) {
    if (value !== undefined) (filters as Record<string, unknown>)[key] = value;
  }
  return filters;
}
