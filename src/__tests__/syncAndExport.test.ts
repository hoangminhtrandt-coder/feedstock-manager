import ExcelJS from 'exceljs';
import { computeStatisticsDataset } from '@/features/statistics/statisticsService';
import { buildTrackingMatrix } from '@/models/calculations';
import { buildProposalTrackingWorkbook } from '@/services/export/excelExportService';
import { buildProposalPdfHtml } from '@/services/export/pdfExportService';
import { buildProposalReportFilename } from '@/services/export/reportFilename';
import type { Ingredient, Proposal, ProposalItem, ProposalWithSummary, Receipt } from '@/types';

describe('Excel Export, PDF Export & Statistics Aggregation (Tests 16, 17 & Dashboard)', () => {
  const proposal: Proposal = {
    id: 'prop-exp-1',
    ownerUid: 'uid-1',
    code: 'DX-202611-01',
    title: 'Đề xuất nguyên liệu Tháng 11 & <Kiểm thử>',
    startDate: '2026-11-04',
    endDate: '2026-11-11',
    notes: 'Ưu tiên giao buổi sáng',
    createdByUid: 'uid-1',
    createdByName: 'Nguyễn Văn A',
    status: 'in_progress',
    isDeleted: false,
    createdAt: '2026-11-04T02:00:00.000Z',
    updatedAt: '2026-11-11T09:00:00.000Z',
    syncStatus: 'synced',
    version: 1,
  };

  const items: ProposalItem[] = [
    {
      id: 'it-1',
      proposalId: proposal.id,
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
      proposalId: proposal.id,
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
      proposalId: proposal.id,
      ownerUid: 'uid-1',
      ingredientId: 'bot-ca',
      ingredientNameSnapshot: 'Bột cá',
      unitSnapshot: 'Kg',
      proposedQuantity: 600,
      notes: '',
      sortOrder: 2,
      createdAt: '',
      updatedAt: '',
    },
  ];

  const receipts: Receipt[] = [
    {
      id: 'r1',
      proposalId: proposal.id,
      ownerUid: 'uid-1',
      ingredientId: 'bot-ca',
      ingredientNameSnapshot: 'Bột cá',
      unitSnapshot: 'Kg',
      receiptDate: '2026-11-04',
      receivedAt: '2026-11-04T08:00:00.000Z',
      quantity: 100,
      notes: '',
      createdByUid: 'uid-1',
      createdByName: 'Nguyễn Văn A',
      updatedByUid: 'uid-1',
      isDeleted: false,
      createdAt: '2026-11-04T08:00:00.000Z',
      updatedAt: '2026-11-04T08:00:00.000Z',
      syncStatus: 'synced',
      version: 1,
    },
    {
      id: 'r2',
      proposalId: proposal.id,
      ownerUid: 'uid-1',
      ingredientId: 'bap',
      ingredientNameSnapshot: 'Bắp',
      unitSnapshot: 'Kg',
      receiptDate: '2026-11-05',
      receivedAt: '2026-11-05T08:00:00.000Z',
      quantity: 300,
      notes: '',
      createdByUid: 'uid-1',
      createdByName: 'Nguyễn Văn A',
      updatedByUid: 'uid-1',
      isDeleted: false,
      createdAt: '2026-11-05T08:00:00.000Z',
      updatedAt: '2026-11-05T08:00:00.000Z',
      syncStatus: 'synced',
      version: 1,
    },
    {
      id: 'r3',
      proposalId: proposal.id,
      ownerUid: 'uid-1',
      ingredientId: 'bap',
      ingredientNameSnapshot: 'Bắp',
      unitSnapshot: 'Kg',
      receiptDate: '2026-11-08',
      receivedAt: '2026-11-08T08:00:00.000Z',
      quantity: 1000,
      notes: '',
      createdByUid: 'uid-1',
      createdByName: 'Nguyễn Văn A',
      updatedByUid: 'uid-1',
      isDeleted: false,
      createdAt: '2026-11-08T08:00:00.000Z',
      updatedAt: '2026-11-08T08:00:00.000Z',
      syncStatus: 'synced',
      version: 1,
    },
    {
      id: 'r4',
      proposalId: proposal.id,
      ownerUid: 'uid-1',
      ingredientId: 'nanh',
      ingredientNameSnapshot: 'Nành',
      unitSnapshot: 'Kg',
      receiptDate: '2026-11-11',
      receivedAt: '2026-11-11T08:00:00.000Z',
      quantity: 950,
      notes: '',
      createdByUid: 'uid-1',
      createdByName: 'Nguyễn Văn A',
      updatedByUid: 'uid-1',
      isDeleted: false,
      createdAt: '2026-11-11T08:00:00.000Z',
      updatedAt: '2026-11-11T08:00:00.000Z',
      syncStatus: 'synced',
      version: 1,
    },
    {
      id: 'r5',
      proposalId: proposal.id,
      ownerUid: 'uid-1',
      ingredientId: 'bot-ca',
      ingredientNameSnapshot: 'Bột cá',
      unitSnapshot: 'Kg',
      receiptDate: '2026-11-11',
      receivedAt: '2026-11-11T08:00:00.000Z',
      quantity: 550,
      notes: '',
      createdByUid: 'uid-1',
      createdByName: 'Nguyễn Văn A',
      updatedByUid: 'uid-1',
      isDeleted: false,
      createdAt: '2026-11-11T08:00:00.000Z',
      updatedAt: '2026-11-11T08:00:00.000Z',
      syncStatus: 'synced',
      version: 1,
    },
  ];

  it('exports a valid formatted ExcelJS workbook with Unicode headers, dynamic dates, and summary (Test 16)', async () => {
    const matrix = buildTrackingMatrix(proposal, items, receipts);
    const workbook = await buildProposalTrackingWorkbook(matrix);
    const buffer = await workbook.xlsx.writeBuffer();

    const parsed = new ExcelJS.Workbook();
    await parsed.xlsx.load(buffer);
    const sheet = parsed.getWorksheet('Theo dõi nhập hàng')!;
    expect(sheet).toBeDefined();

    // Header row (Row 6)
    expect(sheet.getRow(6).values).toEqual([
      undefined,
      'Nguyên liệu',
      'ĐX (Kg)',
      '04/11',
      '05/11',
      '08/11',
      '11/11',
      'Ghi chú / Tình trạng',
    ]);

    // Data rows (Rows 7, 8, 9)
    expect(sheet.getRow(7).getCell(1).value).toBe('Bắp');
    expect(sheet.getRow(7).getCell(2).value).toBe(1300);
    expect(sheet.getRow(7).getCell(3).value).toBe('-');
    expect(sheet.getRow(7).getCell(7).value).toBe('Đủ');

    expect(sheet.getRow(8).getCell(1).value).toBe('Nành');
    expect(sheet.getRow(8).getCell(7).value).toBe('Thiếu 50 Kg');

    expect(sheet.getRow(9).getCell(1).value).toBe('Bột cá');
    expect(sheet.getRow(9).getCell(7).value).toBe('Dư 50 Kg');
  });

  it('builds escaped A4 landscape PDF HTML when date columns exceed 3 (Test 17)', () => {
    const matrix = buildTrackingMatrix(proposal, items, receipts);
    const html = buildProposalPdfHtml(matrix);

    expect(html).toContain('size: A4 landscape');
    expect(html).toContain('-webkit-print-color-adjust: exact !important');
    expect(html).toContain('color-scheme: light only');
    expect(html).toContain('&lt;Kiểm thử&gt;'); // HTML escaped
    expect(html).toContain('Bắp');
    expect(html).toContain('Thiếu 50 Kg');
    expect(html).toContain('Dư 50 Kg');
    expect(html).toContain('04/11');
    expect(html).toContain('11/11');
  });

  it('computes statistics datasets accurately and supports single-ingredient filtering', () => {
    const ingredients: Ingredient[] = [
      {
        id: 'bap',
        ownerUid: 'uid-1',
        name: 'Bắp',
        unit: 'Kg',
        isActive: true,
        isDeleted: false,
        createdAt: '',
        updatedAt: '',
        syncStatus: 'synced',
        version: 1,
      },
      {
        id: 'nanh',
        ownerUid: 'uid-1',
        name: 'Nành',
        unit: 'Kg',
        isActive: true,
        isDeleted: false,
        createdAt: '',
        updatedAt: '',
        syncStatus: 'synced',
        version: 1,
      },
    ];

    const proposalsWithSummary: ProposalWithSummary[] = [
      {
        ...proposal,
        items,
        receipts,
        computedStatus: 'in_progress',
        totalProposed: 2900,
        totalReceived: 2900,
        totalShortage: 50,
        totalSurplus: 50,
      },
    ];

    const bapOnly = computeStatisticsDataset({
      proposals: proposalsWithSummary,
      ingredients,
      receipts,
      preset: 'custom',
      customRange: { startDate: '2026-11-01', endDate: '2026-11-30' },
      selectedIngredientId: 'bap',
    });

    expect(bapOnly.kpis.totalProposals).toBe(1);
    expect(bapOnly.dailyReceipts).toEqual([
      { dateKey: '2026-11-05', label: '05/11', totalKg: 300 },
      { dateKey: '2026-11-08', label: '08/11', totalKg: 1000 },
    ]);
    expect(bapOnly.proposedVsReceived).toEqual([
      { ingredientId: 'bap', ingredientName: 'Bắp', proposedKg: 1300, receivedKg: 1300 },
    ]);
    expect(bapOnly.monthlyReceipts).toEqual([
      { monthKey: '2026-11', label: '11/2026', totalKg: 1300 },
    ]);
  });

  it('builds Excel and PDF report filenames with proposal title, creation date, and time', () => {
    expect(
      buildProposalReportFilename('K2-55 con', '2026-11-28T09:05:30.000Z', 'xlsx')
    ).toBe('K2-55_con_28-11-2026_16h05.xlsx');
    expect(
      buildProposalReportFilename('Đề xuất / Tuần 1', '2026-11-28T17:00:00.000Z', 'pdf')
    ).toBe('Đề_xuất_-_Tuần_1_29-11-2026_00h00.pdf');
  });

  it('renders custom units Bịch and Canl in mixed-unit Excel and PDF reports', async () => {
    const mixedItems: ProposalItem[] = [
      ...items,
      {
        id: 'it-men',
        proposalId: proposal.id,
        ownerUid: 'uid-1',
        ingredientId: 'men',
        ingredientNameSnapshot: 'Men',
        unitSnapshot: 'Bịch',
        proposedQuantity: 10,
        notes: '',
        sortOrder: 3,
        createdAt: '',
        updatedAt: '',
      },
      {
        id: 'it-molasses',
        proposalId: proposal.id,
        ownerUid: 'uid-1',
        ingredientId: 'ri-mat',
        ingredientNameSnapshot: 'Rỉ mật đường',
        unitSnapshot: 'Canl',
        proposedQuantity: 4,
        notes: '',
        sortOrder: 4,
        createdAt: '',
        updatedAt: '',
      },
    ];
    const mixedReceipts: Receipt[] = [
      ...receipts,
      {
        id: 'r-men',
        proposalId: proposal.id,
        ownerUid: 'uid-1',
        ingredientId: 'men',
        ingredientNameSnapshot: 'Men',
        unitSnapshot: 'Bịch',
        receiptDate: '2026-11-11',
        receivedAt: '2026-11-11T09:00:00.000Z',
        quantity: 6,
        notes: '',
        createdByUid: 'uid-1',
        createdByName: 'Nguyễn Văn A',
        updatedByUid: 'uid-1',
        isDeleted: false,
        createdAt: '2026-11-11T09:00:00.000Z',
        updatedAt: '2026-11-11T09:00:00.000Z',
        syncStatus: 'synced',
        version: 1,
      },
      {
        id: 'r-molasses',
        proposalId: proposal.id,
        ownerUid: 'uid-1',
        ingredientId: 'ri-mat',
        ingredientNameSnapshot: 'Rỉ mật đường',
        unitSnapshot: 'Canl',
        receiptDate: '2026-11-11',
        receivedAt: '2026-11-11T09:00:00.000Z',
        quantity: 6,
        notes: '',
        createdByUid: 'uid-1',
        createdByName: 'Nguyễn Văn A',
        updatedByUid: 'uid-1',
        isDeleted: false,
        createdAt: '2026-11-11T09:00:00.000Z',
        updatedAt: '2026-11-11T09:00:00.000Z',
        syncStatus: 'synced',
        version: 1,
      },
    ];

    const matrix = buildTrackingMatrix(proposal, mixedItems, mixedReceipts);
    const html = buildProposalPdfHtml(matrix);
    expect(html).toContain('Men (Bịch)');
    expect(html).toContain('Rỉ mật đường (Canl)');
    expect(html).toContain('Thiếu 4 Bịch');
    expect(html).toContain('Dư 2 Canl');

    const wb = await buildProposalTrackingWorkbook(matrix);
    const sheet = wb.getWorksheet('Theo dõi nhập hàng')!;
    expect(sheet.getRow(6).getCell(2).value).toBe('ĐX');
    expect(sheet.getRow(10).getCell(1).value).toBe('Men (Bịch)');
    expect(sheet.getRow(10).getCell(7).value).toBe('Thiếu 4 Bịch');
    expect(sheet.getRow(11).getCell(1).value).toBe('Rỉ mật đường (Canl)');
    expect(sheet.getRow(11).getCell(7).value).toBe('Dư 2 Canl');
  });
});
