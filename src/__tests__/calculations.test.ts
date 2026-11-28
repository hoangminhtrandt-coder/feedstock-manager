import {
  buildTrackingMatrix,
  calculateDailyReceived,
  calculateIngredientStatus,
  calculateProposalStatus,
  calculateShortage,
  calculateSurplus,
  calculateTotalReceived,
  formatIngredientDifferenceNote,
  getDynamicReceiptDates,
} from '@/models/calculations';
import {
  ingredientFormSchema,
  proposalFormSchema,
  receiptFormSchema,
} from '@/schemas';
import type { Proposal, ProposalItem, Receipt } from '@/types';
import {
  formatDateShort,
  getPeriodDateRange,
  toHoChiMinhDateKey,
} from '@/utils/date';
import {
  formatKg,
  formatLiveQuantityInput,
  formatQuantityForInput,
  parseDecimalInput,
  roundQuantity,
} from '@/utils/number';

const makeReceipt = (
  overrides: Partial<Receipt> & Pick<Receipt, 'id' | 'ingredientId' | 'receiptDate' | 'quantity'>
): Receipt => ({
  proposalId: 'prop-1',
  ownerUid: 'uid-1',
  ingredientNameSnapshot: 'Bắp',
  unitSnapshot: 'Kg',
  receivedAt: '2026-11-04T08:00:00.000Z',
  notes: '',
  createdByUid: 'uid-1',
  createdByName: 'Tester',
  updatedByUid: 'uid-1',
  isDeleted: false,
  createdAt: '2026-11-04T08:00:00.000Z',
  updatedAt: '2026-11-04T08:00:00.000Z',
  syncStatus: 'synced',
  version: 1,
  ...overrides,
});

describe('Domain Calculations & Business Logic', () => {
  it('calculates total received ignoring deleted receipts and rounding decimals accurately', () => {
    const receipts = [
      makeReceipt({ id: 'r1', ingredientId: 'i1', receiptDate: '2026-11-04', quantity: 0.1 }),
      makeReceipt({ id: 'r2', ingredientId: 'i1', receiptDate: '2026-11-04', quantity: 0.2 }),
      makeReceipt({
        id: 'r3',
        ingredientId: 'i1',
        receiptDate: '2026-11-05',
        quantity: 999,
        isDeleted: true,
      }),
    ];
    expect(calculateTotalReceived(receipts)).toBe(0.3);
  });

  it('sums multiple deliveries on the same day and sorts unique dynamic dates ascending', () => {
    const receipts = [
      makeReceipt({ id: 'r1', ingredientId: 'i1', receiptDate: '2026-11-11', quantity: 500 }),
      makeReceipt({ id: 'r2', ingredientId: 'i1', receiptDate: '2026-11-05', quantity: 200 }),
      makeReceipt({ id: 'r3', ingredientId: 'i1', receiptDate: '2026-11-05', quantity: 100.5 }),
      makeReceipt({ id: 'r4', ingredientId: 'i2', receiptDate: '2026-11-04', quantity: 400 }),
      makeReceipt({
        id: 'r5',
        ingredientId: 'i2',
        receiptDate: '2026-11-09',
        quantity: 100,
        isDeleted: true,
      }),
    ];

    expect(getDynamicReceiptDates(receipts)).toEqual([
      '2026-11-04',
      '2026-11-05',
      '2026-11-11',
    ]);
    expect(calculateDailyReceived(receipts.filter((r) => r.ingredientId === 'i1'))).toEqual({
      '2026-11-05': 300.5,
      '2026-11-11': 500,
    });
  });

  it('computes shortage, surplus, status, and automatic difference notes', () => {
    expect(calculateShortage(1000, 950)).toBe(50);
    expect(calculateSurplus(1000, 950)).toBe(0);
    expect(calculateIngredientStatus(1000, 0)).toBe('not_received');
    expect(calculateIngredientStatus(1000, 950)).toBe('in_progress');
    expect(formatIngredientDifferenceNote(1000, 950)).toBe('Thiếu 50 Kg');

    expect(calculateShortage(1300, 1300)).toBe(0);
    expect(calculateSurplus(1300, 1300)).toBe(0);
    expect(calculateIngredientStatus(1300, 1300)).toBe('sufficient');
    expect(formatIngredientDifferenceNote(1300, 1300)).toBe('Đủ');

    expect(calculateShortage(600, 625.5)).toBe(0);
    expect(calculateSurplus(600, 625.5)).toBe(25.5);
    expect(calculateIngredientStatus(600, 625.5)).toBe('surplus');
    expect(formatIngredientDifferenceNote(600, 625.5)).toBe('Dư 25,5 Kg');

    expect(formatIngredientDifferenceNote(10, 6, 'Bịch')).toBe('Thiếu 4 Bịch');
    expect(formatIngredientDifferenceNote(5, 7, 'Canl')).toBe('Dư 2 Canl');
  });

  it('computes overall proposal status from actual item fulfillment', () => {
    expect(calculateProposalStatus([])).toBe('in_progress');
    expect(
      calculateProposalStatus([
        { proposedQuantity: 1300, totalReceived: 1300 },
        { proposedQuantity: 1000, totalReceived: 950 },
      ])
    ).toBe('in_progress');
    expect(
      calculateProposalStatus([
        { proposedQuantity: 1300, totalReceived: 1300 },
        { proposedQuantity: 1000, totalReceived: 1050 },
      ])
    ).toBe('completed');
  });

  it('builds the full Excel-style tracking matrix matching prompt example', () => {
    const proposal: Proposal = {
      id: 'prop-1',
      ownerUid: 'uid-1',
      code: 'DX-20261104-001',
      title: 'Đề xuất tuần 1/11',
      startDate: '2026-11-04',
      endDate: '2026-11-11',
      notes: '',
      createdByUid: 'uid-1',
      createdByName: 'Admin',
      status: 'in_progress',
      isDeleted: false,
      createdAt: '2026-11-04T01:00:00.000Z',
      updatedAt: '2026-11-11T08:00:00.000Z',
      syncStatus: 'synced',
      version: 1,
    };

    const items: ProposalItem[] = [
      {
        id: 'it-1',
        proposalId: 'prop-1',
        ownerUid: 'uid-1',
        ingredientId: 'bap',
        ingredientNameSnapshot: 'Bắp',
        unitSnapshot: 'Kg',
        proposedQuantity: 1300,
        notes: '',
        sortOrder: 0,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'it-2',
        proposalId: 'prop-1',
        ownerUid: 'uid-1',
        ingredientId: 'nanh',
        ingredientNameSnapshot: 'Nành',
        unitSnapshot: 'Kg',
        proposedQuantity: 1000,
        notes: '',
        sortOrder: 1,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'it-3',
        proposalId: 'prop-1',
        ownerUid: 'uid-1',
        ingredientId: 'cam',
        ingredientNameSnapshot: 'Cám',
        unitSnapshot: 'Kg',
        proposedQuantity: 1300,
        notes: '',
        sortOrder: 2,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const receipts: Receipt[] = [
      makeReceipt({ id: 'r1', ingredientId: 'cam', ingredientNameSnapshot: 'Cám', receiptDate: '2026-11-04', quantity: 500 }),
      makeReceipt({ id: 'r2', ingredientId: 'bap', ingredientNameSnapshot: 'Bắp', receiptDate: '2026-11-05', quantity: 300 }),
      makeReceipt({ id: 'r3', ingredientId: 'cam', ingredientNameSnapshot: 'Cám', receiptDate: '2026-11-08', quantity: 800 }),
      makeReceipt({ id: 'r4', ingredientId: 'bap', ingredientNameSnapshot: 'Bắp', receiptDate: '2026-11-11', quantity: 1000 }),
      makeReceipt({ id: 'r5', ingredientId: 'nanh', ingredientNameSnapshot: 'Nành', receiptDate: '2026-11-11', quantity: 950 }),
    ];

    const matrix = buildTrackingMatrix(proposal, items, receipts);
    expect(matrix.dateColumns).toEqual(['2026-11-04', '2026-11-05', '2026-11-08', '2026-11-11']);
    expect(matrix.rows[0].statusNote).toBe('Đủ');
    expect(matrix.rows[1].statusNote).toBe('Thiếu 50 Kg');
    expect(matrix.rows[2].statusNote).toBe('Đủ');
    expect(matrix.summary).toEqual({
      totalProposed: 3600,
      totalReceived: 3550,
      totalShortage: 50,
      totalSurplus: 0,
      overallStatus: 'in_progress',
    });
  });

  it('matches cross-device receipts via normalized ingredientNameSnapshot if ingredientId drifted', () => {
    const proposal: Proposal = {
      id: 'prop-drift',
      ownerUid: 'uid-1',
      code: 'DX-DRIFT',
      title: 'Phiếu đối chiếu ID đa thiết bị',
      startDate: '2026-11-28',
      endDate: '2026-11-28',
      notes: '',
      createdByUid: 'uid-1',
      createdByName: 'Tester',
      status: 'in_progress',
      isDeleted: false,
      createdAt: '2026-11-28T01:00:00.000Z',
      updatedAt: '2026-11-28T01:00:00.000Z',
      syncStatus: 'synced',
      version: 1,
    };

    const items: ProposalItem[] = [
      {
        id: 'it-1',
        proposalId: 'prop-drift',
        ownerUid: 'uid-1',
        ingredientId: 'uid-1_default_bap',
        ingredientNameSnapshot: 'Bắp',
        unitSnapshot: 'Kg',
        proposedQuantity: 1300,
        notes: '',
        sortOrder: 0,
        createdAt: '',
        updatedAt: '',
      },
    ];

    const receipts: Receipt[] = [
      makeReceipt({
        id: 'r-other-device',
        proposalId: 'prop-drift',
        ingredientId: 'legacy-android-uuid-bap',
        ingredientNameSnapshot: 'Bắp',
        receiptDate: '2026-11-28',
        quantity: 650,
      }),
    ];

    const matrix = buildTrackingMatrix(proposal, items, receipts);
    expect(matrix.rows[0].totalReceived).toBe(650);
    expect(matrix.rows[0].statusNote).toBe('Thiếu 650 Kg');
    expect(matrix.summary.totalReceived).toBe(650);
  });

  it('handles Asia/Ho_Chi_Minh UTC+7 date transitions accurately across midnight (Test 18)', () => {
    // 2026-11-28T16:59:59.999Z === 2026-11-28 23:59:59.999 in Vietnam (UTC+7)
    expect(toHoChiMinhDateKey('2026-11-28T16:59:59.999Z')).toBe('2026-11-28');
    // 2026-11-28T17:00:00.000Z === 2026-11-29 00:00:00.000 in Vietnam (UTC+7)
    expect(toHoChiMinhDateKey('2026-11-28T17:00:00.000Z')).toBe('2026-11-29');
    expect(formatDateShort('2026-11-04')).toBe('04/11');

    // Previous month across year boundary (Jan -> Dec previous year)
    const janRange = getPeriodDateRange('previous_month', undefined, '2026-01-15T10:00:00.000Z');
    expect(janRange).toEqual({ startDate: '2025-12-01', endDate: '2025-12-31' });
  });

  it('parses decimal quantities, auto-formats thousand separators, and validates Zod schemas', () => {
    expect(parseDecimalInput('125,5')).toBe(125.5);
    expect(parseDecimalInput('100.25')).toBe(100.25);
    expect(parseDecimalInput('1.300')).toBe(1300);
    expect(parseDecimalInput('1.300,5')).toBe(1300.5);
    expect(parseDecimalInput('1.000.000')).toBe(1000000);
    expect(parseDecimalInput('abc')).toBeNull();
    expect(roundQuantity(10.12349)).toBe(10.123);
    expect(formatKg(1300)).toBe('1.300');

    // Live input formatting with thousand separators
    expect(formatLiveQuantityInput('1300', '130')).toBe('1.300');
    expect(formatLiveQuantityInput('1.3005', '1.300')).toBe('13.005');
    expect(formatLiveQuantityInput('1.30', '1.300')).toBe('130'); // backspace last digit
    expect(formatLiveQuantityInput('1.300,', '1.300')).toBe('1.300,');
    expect(formatLiveQuantityInput('1.300,5', '1.300,')).toBe('1.300,5');
    expect(formatLiveQuantityInput('1.300.', '1.300')).toBe('1.300,'); // dot decimal key fallback
    expect(formatLiveQuantityInput('1300.5', '')).toBe('1.300,5'); // pasted decimal
    expect(formatQuantityForInput(1300)).toBe('1.300');
    expect(formatQuantityForInput(1250.5)).toBe('1.250,5');

    expect(() => ingredientFormSchema.parse({ name: '   ', unit: 'Kg' })).toThrow();
    expect(() =>
      proposalFormSchema.parse({
        code: 'DX-1',
        title: '',
        startDate: '2026-11-10',
        endDate: '2026-11-01',
        items: [],
      })
    ).toThrow();
    expect(() =>
      receiptFormSchema.parse({
        receiptDate: '2026-11-10',
        ingredientId: 'ing-1',
        quantity: '0',
      })
    ).toThrow();
  });
});
