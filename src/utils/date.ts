import { VIETNAM_UTC_OFFSET_MS } from '@/constants';
import type { PeriodFilterPreset } from '@/types';

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Converts a Date or ISO timestamp into a shifted Date whose UTC getters
 * represent local wall-clock components in Asia/Ho_Chi_Minh (UTC+7).
 */
function toVietnamShiftedDate(input: Date | number | string = new Date()): Date {
  const millis =
    typeof input === 'number'
      ? input
      : input instanceof Date
        ? input.getTime()
        : Date.parse(input);
  if (Number.isNaN(millis)) {
    throw new Error(`Invalid date value: ${String(input)}`);
  }
  return new Date(millis + VIETNAM_UTC_OFFSET_MS);
}

/**
 * Returns canonical YYYY-MM-DD date string in Asia/Ho_Chi_Minh timezone.
 */
export function toHoChiMinhDateKey(input: Date | number | string = new Date()): string {
  if (typeof input === 'string' && DATE_KEY_REGEX.test(input.trim())) {
    return input.trim();
  }
  const shifted = toVietnamShiftedDate(input);
  const year = shifted.getUTCFullYear();
  const month = pad2(shifted.getUTCMonth() + 1);
  const day = pad2(shifted.getUTCDate());
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD key into numeric year, month (1-12), day (1-31).
 */
export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  if (!DATE_KEY_REGEX.test(dateKey)) {
    throw new Error(`Invalid YYYY-MM-DD date key: ${dateKey}`);
  }
  const [y, m, d] = dateKey.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    throw new Error(`Non-existent calendar date: ${dateKey}`);
  }
  return { year: y, month: m, day: d };
}

export function isValidDateKey(dateKey: string): boolean {
  try {
    parseDateKey(dateKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Converts a YYYY-MM-DD key in Asia/Ho_Chi_Minh to a JS Date at local midnight in Vietnam.
 */
export function dateKeyToVietnamMidnightDate(dateKey: string): Date {
  const { year, month, day } = parseDateKey(dateKey);
  const utcMs = Date.UTC(year, month - 1, day, 0, 0, 0, 0) - VIETNAM_UTC_OFFSET_MS;
  return new Date(utcMs);
}

/**
 * Adds N days to a YYYY-MM-DD date key safely without DST/local TZ distortion.
 */
export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  const utc = new Date(Date.UTC(year, month - 1, day + deltaDays));
  return `${utc.getUTCFullYear()}-${pad2(utc.getUTCMonth() + 1)}-${pad2(utc.getUTCDate())}`;
}

/**
 * Formats YYYY-MM-DD -> DD/MM (e.g. 2026-11-04 -> 04/11) for table headers.
 */
export function formatDateShort(dateKeyOrIso: string): string {
  const key = toHoChiMinhDateKey(dateKeyOrIso);
  const { day, month } = parseDateKey(key);
  return `${pad2(day)}/${pad2(month)}`;
}

/**
 * Formats YYYY-MM-DD or ISO timestamp -> DD/MM/YYYY in Asia/Ho_Chi_Minh.
 */
export function formatDateVN(dateKeyOrIso: string): string {
  const key = toHoChiMinhDateKey(dateKeyOrIso);
  const { year, month, day } = parseDateKey(key);
  return `${pad2(day)}/${pad2(month)}/${year}`;
}

/**
 * Formats ISO timestamp -> DD/MM/YYYY HH:mm in Asia/Ho_Chi_Minh.
 */
export function formatDateTimeVN(isoInput: string | number | Date): string {
  const shifted = toVietnamShiftedDate(isoInput);
  const day = pad2(shifted.getUTCDate());
  const month = pad2(shifted.getUTCMonth() + 1);
  const year = shifted.getUTCFullYear();
  const hours = pad2(shifted.getUTCHours());
  const minutes = pad2(shifted.getUTCMinutes());
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

/**
 * Formats YYYY-MM-DD -> MM/YYYY.
 */
export function getMonthKey(dateKeyOrIso: string): string {
  const key = toHoChiMinhDateKey(dateKeyOrIso);
  return key.slice(0, 7); // YYYY-MM
}

export function formatMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-');
  return `${m}/${y}`;
}

export function getTodayDateKey(now: Date | number | string = new Date()): string {
  return toHoChiMinhDateKey(now);
}

export function getCurrentIsoTimestamp(): string {
  return new Date().toISOString();
}

export function generateProposalCode(now: Date = new Date()): string {
  const dateKey = toHoChiMinhDateKey(now).replace(/-/g, '');
  const shifted = toVietnamShiftedDate(now);
  const timePart = `${pad2(shifted.getUTCHours())}${pad2(shifted.getUTCMinutes())}`;
  const randomSuffix = Math.floor(100 + Math.random() * 900);
  return `DX-${dateKey}-${timePart}${randomSuffix}`;
}

export interface DateRange {
  startDate: string;
  endDate: string;
}

export function getPeriodDateRange(
  preset: PeriodFilterPreset,
  customRange?: DateRange,
  referenceNow: Date | number | string = new Date()
): DateRange {
  const today = toHoChiMinhDateKey(referenceNow);
  const { year, month } = parseDateKey(today);

  switch (preset) {
    case 'today':
      return { startDate: today, endDate: today };
    case 'last_7_days':
      return { startDate: addDaysToDateKey(today, -6), endDate: today };
    case 'current_month': {
      const startDate = `${year}-${pad2(month)}-01`;
      const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const endDate = `${year}-${pad2(month)}-${pad2(lastDay)}`;
      return { startDate, endDate };
    }
    case 'previous_month': {
      const prevMonth = month === 1 ? 12 : month - 1;
      const prevYear = month === 1 ? year - 1 : year;
      const startDate = `${prevYear}-${pad2(prevMonth)}-01`;
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
      const endDate = `${prevYear}-${pad2(prevMonth)}-${pad2(lastDay)}`;
      return { startDate, endDate };
    }
    case 'current_year':
      return { startDate: `${year}-01-01`, endDate: `${year}-12-31` };
    case 'custom': {
      if (customRange && isValidDateKey(customRange.startDate) && isValidDateKey(customRange.endDate)) {
        return customRange.startDate <= customRange.endDate
          ? customRange
          : { startDate: customRange.endDate, endDate: customRange.startDate };
      }
      return { startDate: today, endDate: today };
    }
  }
}

export function isDateInRange(dateKey: string, range: DateRange): boolean {
  const normalized = toHoChiMinhDateKey(dateKey);
  return normalized >= range.startDate && normalized <= range.endDate;
}
