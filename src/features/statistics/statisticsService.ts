import type {
  Ingredient,
  PeriodFilterPreset,
  ProposalWithSummary,
  Receipt,
} from '@/types';
import {
  type DateRange,
  formatDateShort,
  formatMonthLabel,
  getMonthKey,
  getPeriodDateRange,
  isDateInRange,
} from '@/utils/date';
import { roundQuantity } from '@/utils/number';

export interface DashboardKpis {
  totalProposals: number;
  inProgressProposals: number;
  completedProposals: number;
  activeIngredientsCount: number;
}

export interface DailyReceiptPoint {
  dateKey: string;
  label: string;
  totalKg: number;
}

export interface IngredientStatPoint {
  ingredientId: string;
  ingredientName: string;
  unit: string;
  totalReceivedKg: number;
  receiptCount: number;
}

export interface ProposedVsReceivedPoint {
  ingredientId: string;
  ingredientName: string;
  proposedKg: number;
  receivedKg: number;
}

export interface MonthlyReceiptPoint {
  monthKey: string;
  label: string;
  totalKg: number;
}

export interface StatisticsDataset {
  range: DateRange;
  kpis: DashboardKpis;
  dailyReceipts: DailyReceiptPoint[];
  byIngredient: IngredientStatPoint[];
  proposedVsReceived: ProposedVsReceivedPoint[];
  monthlyReceipts: MonthlyReceiptPoint[];
}

export function computeDashboardKpis(
  proposals: ProposalWithSummary[],
  ingredients: Ingredient[]
): DashboardKpis {
  const totalProposals = proposals.length;
  const completedProposals = proposals.filter((p) => p.computedStatus === 'completed').length;
  const inProgressProposals = totalProposals - completedProposals;
  const activeIngredientsCount = ingredients.filter((i) => i.isActive && !i.isDeleted).length;

  return {
    totalProposals,
    inProgressProposals,
    completedProposals,
    activeIngredientsCount,
  };
}

/**
 * Computes statistical series for charts.
 * Supports optional `ingredientId` filter so users can inspect a single ingredient
 * without conflating weights across different raw material types.
 */
export function computeStatisticsDataset(params: {
  proposals: ProposalWithSummary[];
  ingredients: Ingredient[];
  receipts: Receipt[];
  preset: PeriodFilterPreset;
  customRange?: DateRange;
  selectedIngredientId?: string | null;
  referenceNow?: Date;
}): StatisticsDataset {
  const range = getPeriodDateRange(params.preset, params.customRange, params.referenceNow);
  const kpis = computeDashboardKpis(params.proposals, params.ingredients);

  const filteredReceipts = params.receipts.filter((r) => {
    if (r.isDeleted || r.quantity <= 0) return false;
    if (!isDateInRange(r.receiptDate, range)) return false;
    if (params.selectedIngredientId && r.ingredientId !== params.selectedIngredientId) {
      return false;
    }
    return true;
  });

  // 1. Daily receipts
  const dailyMap = new Map<string, number>();
  for (const r of filteredReceipts) {
    dailyMap.set(r.receiptDate, roundQuantity((dailyMap.get(r.receiptDate) ?? 0) + r.quantity));
  }
  const dailyReceipts: DailyReceiptPoint[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, totalKg]) => ({
      dateKey,
      label: formatDateShort(dateKey),
      totalKg,
    }));

  // 2. Receipts by ingredient (strictly separated per ingredient)
  const ingMap = new Map<string, IngredientStatPoint>();
  for (const r of params.receipts) {
    if (r.isDeleted || r.quantity <= 0 || !isDateInRange(r.receiptDate, range)) continue;
    const prev = ingMap.get(r.ingredientId);
    if (prev) {
      prev.totalReceivedKg = roundQuantity(prev.totalReceivedKg + r.quantity);
      prev.receiptCount += 1;
    } else {
      ingMap.set(r.ingredientId, {
        ingredientId: r.ingredientId,
        ingredientName: r.ingredientNameSnapshot,
        unit: r.unitSnapshot,
        totalReceivedKg: roundQuantity(r.quantity),
        receiptCount: 1,
      });
    }
  }
  const byIngredient = Array.from(ingMap.values()).sort(
    (a, b) => b.totalReceivedKg - a.totalReceivedKg
  );

  // 3. Proposed vs Received per ingredient for proposals overlapping the period
  const comparisonMap = new Map<string, ProposedVsReceivedPoint>();
  for (const proposal of params.proposals) {
    const overlapsRange =
      proposal.startDate <= range.endDate && proposal.endDate >= range.startDate;
    if (!overlapsRange) continue;

    for (const item of proposal.items) {
      if (params.selectedIngredientId && item.ingredientId !== params.selectedIngredientId) {
        continue;
      }
      const existing = comparisonMap.get(item.ingredientId) ?? {
        ingredientId: item.ingredientId,
        ingredientName: item.ingredientNameSnapshot,
        proposedKg: 0,
        receivedKg: 0,
      };
      existing.proposedKg = roundQuantity(existing.proposedKg + item.proposedQuantity);
      comparisonMap.set(item.ingredientId, existing);
    }

    for (const r of proposal.receipts) {
      if (r.isDeleted) continue;
      if (params.selectedIngredientId && r.ingredientId !== params.selectedIngredientId) {
        continue;
      }
      const existing = comparisonMap.get(r.ingredientId);
      if (existing) {
        existing.receivedKg = roundQuantity(existing.receivedKg + r.quantity);
      }
    }
  }
  const proposedVsReceived = Array.from(comparisonMap.values()).sort(
    (a, b) => b.proposedKg - a.proposedKg
  );

  // 4. Monthly receipts
  const monthMap = new Map<string, number>();
  for (const r of filteredReceipts) {
    const mKey = getMonthKey(r.receiptDate);
    monthMap.set(mKey, roundQuantity((monthMap.get(mKey) ?? 0) + r.quantity));
  }
  const monthlyReceipts: MonthlyReceiptPoint[] = Array.from(monthMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([monthKey, totalKg]) => ({
      monthKey,
      label: formatMonthLabel(monthKey),
      totalKg,
    }));

  return {
    range,
    kpis,
    dailyReceipts,
    byIngredient,
    proposedVsReceived,
    monthlyReceipts,
  };
}
