/** A rupee amount typed by staff ("1,499.50", "₹3,000") in paise, or null if it isn't one. */
export function rupeesToPaise(input: string | number): number | null {
  const cleaned = String(input).replace(/[₹,\s]/g, '');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  return Math.round(Number(cleaned) * 100 + Number.EPSILON);
}

/** Paise as a plain rupee string for an input box: 500000 → "5000", 149950 → "1499.50". */
export function paiseToRupeesInput(paise: number): string {
  return paise % 100 === 0 ? String(paise / 100) : (paise / 100).toFixed(2);
}
