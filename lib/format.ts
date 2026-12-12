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

/** Short, readable IP: compressed IPv6, IPv4-mapped addresses as plain IPv4. */
export function formatIp(ip: string | null | undefined): string {
  if (!ip) return '—';
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  if (!ip.includes(':') || ip.includes('::')) return ip;
  const groups = ip.split(':').map((group) => group.replace(/^0+(?=.)/, '').toLowerCase());
  let bestStart = -1;
  let bestLength = 0;
  for (let start = 0; start < groups.length; start++) {
    let length = 0;
    while (groups[start + length] === '0') length++;
    if (length > bestLength && length > 1) {
      bestStart = start;
      bestLength = length;
    }
  }
  if (bestStart === -1) return groups.join(':');
  const head = groups.slice(0, bestStart).join(':');
  const tail = groups.slice(bestStart + bestLength).join(':');
  return `${head}::${tail}`;
}
