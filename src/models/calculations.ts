import type {
  IngredientTrackingStatus,
  Proposal,
  ProposalItem,
  ProposalStatus,
  Receipt,
  TrackingMatrix,
  TrackingMatrixRow,
  TrackingMatrixSummary,
} from '@/types';
import { toHoChiMinhDateKey } from '@/utils/date';
import { formatKg, roundQuantity } from '@/utils/number';

/**
 * Sums total received quantity across all active (non-deleted) receipts.
 */
export function calculateTotalReceived(
  receipts: Pick<Receipt, 'quantity' | 'isDeleted'>[]
): number {
  let sum = 0;
  for (const r of receipts) {
    if (!r.isDeleted && Number.isFinite(r.quantity) && r.quantity > 0) {
      sum += r.quantity;
    }
  }
  return roundQuantity(sum);
}

/**
 * Aggregates active receipts by Asia/Ho_Chi_Minh calendar date key (YYYY-MM-DD).
 * Multiple deliveries on the same day are automatically summed.
 */
export function calculateDailyReceived(
  receipts: Pick<Receipt, 'receiptDate' | 'quantity' | 'isDeleted'>[]
): Record<string, number> {
  const totals: Record<string, number> = {};
  for (const r of receipts) {
    if (r.isDeleted || !Number.isFinite(r.quantity) || r.quantity <= 0) {
      continue;
    }
    const dateKey = toHoChiMinhDateKey(r.receiptDate);
    totals[dateKey] = roundQuantity((totals[dateKey] ?? 0) + r.quantity);
  }
  return totals;
}

/**
 * Returns unique sorted YYYY-MM-DD dates that actually have active receipt transactions.
 */
export function getDynamicReceiptDates(
  receipts: Pick<Receipt, 'receiptDate' | 'quantity' | 'isDeleted'>[]
): string[] {
  const dateSet = new Set<string>();
  for (const r of receipts) {
    if (!r.isDeleted && Number.isFinite(r.quantity) && r.quantity > 0) {
      dateSet.add(toHoChiMinhDateKey(r.receiptDate));
    }
  }
  return Array.from(dateSet).sort((a, b) => a.localeCompare(b));
}

/**
 * Shortage quantity (>= 0) when totalReceived < proposedQuantity.
 */
export function calculateShortage(proposedQuantity: number, totalReceived: number): number {
  const diff = roundQuantity(proposedQuantity - totalReceived);
  return diff > 0 ? diff : 0;
}

/**
 * Surplus quantity (>= 0) when totalReceived > proposedQuantity.
 */
export function calculateSurplus(proposedQuantity: number, totalReceived: number): number {
  const diff = roundQuantity(totalReceived - proposedQuantity);
  return diff > 0 ? diff : 0;
}

/**
 * Computes individual ingredient tracking status:
 * - Chưa nhập (not_received): totalReceived <= 0
 * - Đang nhập (in_progress): 0 < totalReceived < proposedQuantity
 * - Đủ (sufficient): totalReceived === proposedQuantity
 * - Dư (surplus): totalReceived > proposedQuantity
 */
export function calculateIngredientStatus(
  proposedQuantity: number,
  totalReceived: number
): IngredientTrackingStatus {
  const received = roundQuantity(totalReceived);
  const proposed = roundQuantity(proposedQuantity);
  if (received <= 0) {
    return 'not_received';
  }
  if (received < proposed) {
    return 'in_progress';
  }
  if (received === proposed) {
    return 'sufficient';
  }
  return 'surplus';
}

/**
 * Automatic formula for the Excel table "Ghi chú / tình trạng" column:
 * DIFFERENCE = TOTAL_RECEIVED - PROPOSED_QUANTITY
 * - DIFFERENCE = 0 -> "Đủ"
 * - DIFFERENCE < 0 -> "Thiếu X Kg"
 * - DIFFERENCE > 0 -> "Dư X Kg"
 */
export function formatIngredientDifferenceNote(
  proposedQuantity: number,
  totalReceived: number
): string {
  const difference = roundQuantity(totalReceived - proposedQuantity);
  if (difference === 0) {
    return 'Đủ';
  }
  if (difference < 0) {
    return `Thiếu ${formatKg(Math.abs(difference))} Kg`;
  }
  return `Dư ${formatKg(difference)} Kg`;
}

/**
 * Computes overall proposal status from actual item fulfillment:
 * - Hoàn thành (completed): proposal has at least one item AND every item has totalReceived >= proposedQuantity
 * - Đang nhập (in_progress): otherwise
 */
export function calculateProposalStatus(
  items: { proposedQuantity: number; totalReceived: number }[]
): ProposalStatus {
  if (items.length === 0) {
    return 'in_progress';
  }
  const allMetOrExceeded = items.every(
    (item) => roundQuantity(item.totalReceived) >= roundQuantity(item.proposedQuantity)
  );
  return allMetOrExceeded ? 'completed' : 'in_progress';
}

/**
 * Builds the full Excel-style dynamic receipt tracking matrix for a proposal.
 */
export function buildTrackingMatrix(
  proposal: Proposal,
  items: ProposalItem[],
  receipts: Receipt[]
): TrackingMatrix {
  const activeReceipts = receipts.filter((r) => !r.isDeleted && r.quantity > 0);
  const dateColumns = getDynamicReceiptDates(activeReceipts);

  const receiptsByIngredient = new Map<string, Receipt[]>();
  for (const r of activeReceipts) {
    const existing = receiptsByIngredient.get(r.ingredientId);
    if (existing) {
      existing.push(r);
    } else {
      receiptsByIngredient.set(r.ingredientId, [r]);
    }
  }

  const sortedItems = [...items].sort((a, b) => a.sortOrder - b.sortOrder);

  const rows: TrackingMatrixRow[] = sortedItems.map((item) => {
    const itemReceipts = receiptsByIngredient.get(item.ingredientId) ?? [];
    const dailyTotals = calculateDailyReceived(itemReceipts);
    const totalReceived = calculateTotalReceived(itemReceipts);
    const difference = roundQuantity(totalReceived - item.proposedQuantity);
    const shortage = calculateShortage(item.proposedQuantity, totalReceived);
    const surplus = calculateSurplus(item.proposedQuantity, totalReceived);
    const status = calculateIngredientStatus(item.proposedQuantity, totalReceived);
    const statusNote = formatIngredientDifferenceNote(item.proposedQuantity, totalReceived);

    return {
      itemId: item.id,
      ingredientId: item.ingredientId,
      ingredientName: item.ingredientNameSnapshot,
      unit: item.unitSnapshot,
      proposedQuantity: roundQuantity(item.proposedQuantity),
      dailyTotals,
      totalReceived,
      difference,
      shortage,
      surplus,
      status,
      statusNote,
      itemNotes: item.notes,
      sortOrder: item.sortOrder,
    };
  });

  const summary: TrackingMatrixSummary = {
    totalProposed: roundQuantity(rows.reduce((acc, r) => acc + r.proposedQuantity, 0)),
    totalReceived: roundQuantity(rows.reduce((acc, r) => acc + r.totalReceived, 0)),
    totalShortage: roundQuantity(rows.reduce((acc, r) => acc + r.shortage, 0)),
    totalSurplus: roundQuantity(rows.reduce((acc, r) => acc + r.surplus, 0)),
    overallStatus: calculateProposalStatus(
      rows.map((r) => ({
        proposedQuantity: r.proposedQuantity,
        totalReceived: r.totalReceived,
      }))
    ),
  };

  return {
    proposal,
    dateColumns,
    rows,
    summary,
  };
}
