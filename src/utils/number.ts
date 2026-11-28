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
 * Inserts "." thousand separators into a plain digit string.
 */
function addThousandDots(digits: string): string {
  if (!digits) return '';
  const stripped = digits.replace(/^0+(?=\d)/, '');
  return stripped.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Formats a stored number or numeric string for pre-filling input fields.
 * Example: 1300 -> "1.300", 1250.5 -> "1.250,5"
 */
export function formatQuantityForInput(value: number | string): string {
  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return '';
    return formatKg(value);
  }
  const trimmed = value.trim();
  if (!trimmed) return '';
  const parsed = parseDecimalInput(trimmed);
  if (parsed !== null) {
    return formatKg(parsed);
  }
  return trimmed;
}

/**
 * Live-formats user typing with Vietnamese thousand separators ("1.300")
 * and decimal comma ("1.300,5").
 * Also converts a trailing "." tapped on English decimal-pad keyboards into ",".
 */
export function formatLiveQuantityInput(nextText: string, prevText = ''): string {
  const cleaned = nextText.replace(/\s+/g, '');
  if (!cleaned) return '';

  // Convert newly typed trailing "." (e.g. English iOS/Android decimal keypad) into ","
  if (
    prevText !== '' &&
    nextText === `${prevText}.` &&
    !prevText.includes(',')
  ) {
    return `${prevText},`;
  }
  if (prevText === '' && nextText === '.') {
    return '0,';
  }

  // Handle pasted standard dot-decimal strings like "1300.5" or "12.25"
  const isPasteOrBulk = Math.abs(cleaned.length - prevText.length) > 1 || prevText === '';
  if (
    isPasteOrBulk &&
    !cleaned.includes(',') &&
    /^\d+\.\d+$/.test(cleaned) &&
    !/^\d{1,3}(\.\d{3})+$/.test(cleaned)
  ) {
    const [intRaw, decRaw] = cleaned.split('.');
    return `${addThousandDots(intRaw)},${decRaw.slice(0, 3)}`;
  }

  // Split by decimal comma
  const commaIdx = cleaned.indexOf(',');
  if (commaIdx !== -1) {
    const rawInt = cleaned.slice(0, commaIdx).replace(/\D/g, '');
    const rawDec = cleaned
      .slice(commaIdx + 1)
      .replace(/\D/g, '')
      .slice(0, 3);
    const formattedInt = rawInt ? addThousandDots(rawInt) : '0';
    return `${formattedInt},${rawDec}`;
  }

  // Pure integer digits (strip previous thousand dots and re-group)
  const digitsOnly = cleaned.replace(/\D/g, '');
  return addThousandDots(digitsOnly);
}

/**
 * Parses decimal input from mobile keyboards or thousand-formatted text.
 * Supports:
 * - "1.300" -> 1300
 * - "1.300,5" -> 1300.5
 * - "12,5" -> 12.5
 * - "12.5" -> 12.5
 * - "1000000" -> 1000000
 */
export function parseDecimalInput(raw: string): number | null {
  const trimmed = raw.trim().replace(/\s+/g, '');
  if (!trimmed) return null;

  let normalized: string;

  if (trimmed.includes(',')) {
    // Vietnamese format: "." are thousand separators, "," is decimal separator
    const parts = trimmed.split(',');
    if (parts.length !== 2) return null;
    const intPart = parts[0].replace(/\./g, '');
    const decPart = parts[1];
    if (!/^-?\d+$/.test(intPart) || (decPart !== '' && !/^\d+$/.test(decPart))) {
      return null;
    }
    normalized = decPart ? `${intPart}.${decPart}` : intPart;
  } else if (/^-?\d{1,3}(\.\d{3})+$/.test(trimmed)) {
    // Formatted thousand-separated integer such as "1.300" or "1.000.000"
    normalized = trimmed.replace(/\./g, '');
  } else if (/^-?\d+(\.\d+)?$/.test(trimmed)) {
    // Plain number or dot-decimal such as "1300" or "12.5"
    normalized = trimmed;
  } else {
    return null;
  }

  const parsed = Number(normalized);
  if (!Number.isFinite(parsed)) {
    return null;
  }
  return roundQuantity(parsed);
}
