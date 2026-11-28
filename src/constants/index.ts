import type { IngredientTrackingStatus, PeriodFilterPreset, ProposalStatus } from '@/types';
import { normalizeIngredientName } from '@/utils/text';

export const APP_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const VIETNAM_UTC_OFFSET_HOURS = 7;
export const VIETNAM_UTC_OFFSET_MS = VIETNAM_UTC_OFFSET_HOURS * 60 * 60 * 1000;

export const DEFAULT_UNIT = 'Kg';

export const DEFAULT_INGREDIENTS: readonly string[] = [
  'Bắp',
  'Cám',
  'Nành',
  'Tấm',
  'Bột cá',
  'Men',
  'Rỉ mật đường',
] as const;

export const DEFAULT_INGREDIENT_UNITS: Readonly<Record<string, string>> = {
  men: 'Bịch',
  'rỉ mật đường': 'Canl',
};

export function getDefaultIngredientUnit(name: string): string {
  const normalized = normalizeIngredientName(name);
  return DEFAULT_INGREDIENT_UNITS[normalized] ?? DEFAULT_UNIT;
}

export const INGREDIENT_STATUS_LABELS: Record<IngredientTrackingStatus, string> = {
  not_received: 'Chưa nhập',
  in_progress: 'Đang nhập',
  sufficient: 'Đủ',
  surplus: 'Dư',
};

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  in_progress: 'Đang nhập',
  completed: 'Hoàn thành',
};

export const PERIOD_FILTER_LABELS: Record<PeriodFilterPreset, string> = {
  today: 'Hôm nay',
  last_7_days: '7 ngày',
  current_month: 'Tháng hiện tại',
  previous_month: 'Tháng trước',
  current_year: 'Năm hiện tại',
  custom: 'Tùy chọn',
};

export const FIRESTORE_COLLECTIONS = {
  USERS: 'users',
  PROFILE: 'profile',
  INGREDIENTS: 'ingredients',
  PROPOSALS: 'proposals',
  ITEMS: 'items',
  RECEIPTS: 'receipts',
} as const;

export const SYNC_STATUS_LABELS = {
  pending: 'Chờ đồng bộ',
  synced: 'Đã đồng bộ',
  failed: 'Đồng bộ lỗi',
} as const;
