/** `WW-<year>-<6-digit sequence>`, e.g. WW-2026-000123 (spec Global Constraints). */
export function formatOrderNumber(year: number, seq: number): string {
  return `WW-${year}-${String(seq).padStart(6, '0')}`;
}
