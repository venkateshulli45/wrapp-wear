type Cell = string | number | null | undefined;

/** One CSV cell, safe to open in Excel: formula-like text is prefixed with ' (CSV injection). */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return String(value);
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Rows to CSV with a BOM so Excel reads ₹ and Telugu names correctly. */
export function toCsv(rows: Cell[][]): string {
  return `﻿${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
