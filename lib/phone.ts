/** "+91" + 10 digits starting 6–9, from the ways people usually type an Indian mobile number. */
export function normalizeIndianMobile(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `+91${digits}` : null;
}

/** "+919848012345" → "98480 12345" for display. */
export function formatMobile(phone: string | null | undefined): string {
  const digits = phone?.replace(/^\+91/, '') ?? '';
  return digits.length === 10 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : (phone ?? '');
}
