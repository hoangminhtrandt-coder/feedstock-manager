/**
 * Rounds quantities safely to 3 decimal places to prevent IEEE-754 float drift.
 */
export function roundQuantity(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 1000) / 1000;
}

/**
 * Formats a numeric quantity for Vietnamese UI display without trailing zero noise.
 * Example: 1300 -> "1.300", 12.5 -> "12,5", 1000.25 -> "1.000,25"
 */
export function formatKg(value: number): string {
  const rounded = roundQuantity(value);
  return new Intl.NumberFormat('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(rounded);
}

/**
 * Formats a compact number for table cells (avoids overly wide strings while preserving decimals).
 */
export function formatTableQuantity(value: number): string {
  return formatKg(value);
}

/**
 * Parses decimal input from mobile keyboards (accepts "." or "," as decimal separator).
 * Returns null if invalid or non-numeric.
 */
export function parseDecimalInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return null;

  // Reject mixed ambiguous separators if multiple dots or commas exist
  const normalized = trimmed.replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }
  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return roundQuantity(parsed);
}
