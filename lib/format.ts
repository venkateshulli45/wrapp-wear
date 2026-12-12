const TIME_ZONE = 'Asia/Kolkata';

/** Paise → "₹1,499" (Indian digit grouping; paise shown only when non-zero). */
export function formatINR(paise: number): string {
  const rupees = paise / 100;
  const whole = Number.isInteger(rupees);
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(rupees);
}

/** "12 Dec 2026, 10:00 am" in India time. */
export function formatDateTime(date: Date): string {
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export function digitsOnly(value: string): string {
  return value.replace(/\D/g, '');
}
