import { Buffer } from 'buffer';
import ExcelJS from 'exceljs';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { PROPOSAL_STATUS_LABELS } from '@/constants';
import { buildProposalReportFilename } from '@/services/export/reportFilename';
import type { TrackingMatrix } from '@/types';
import { formatDateShort, formatDateTimeVN, formatDateVN } from '@/utils/date';

const globalWithBuffer = globalThis as typeof globalThis & { Buffer?: typeof Buffer };
if (typeof globalWithBuffer.Buffer === 'undefined') {
  globalWithBuffer.Buffer = Buffer;
}

export async function buildProposalTrackingWorkbook(
  matrix: TrackingMatrix
): Promise<ExcelJS.Workbook> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FeedStock Manager';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Theo dõi nhập hàng', {
    views: [{ state: 'frozen', xSplit: 2, ySplit: 6 }],
    pageSetup: {
      paperSize: 9,
      orientation: matrix.dateColumns.length > 3 ? 'landscape' : 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
    },
  });

  const totalCols = 2 + matrix.dateColumns.length + 1;
  const lastColLetter = sheet.getColumn(totalCols).letter;

  // Title banner
  sheet.mergeCells(`A1:${lastColLetter}1`);
  const titleCell = sheet.getCell('A1');
  titleCell.value = 'BẢNG THEO DÕI NHẬP NGUYÊN LIỆU - FEEDSTOCK MANAGER';
  titleCell.font = { name: 'Arial', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF14532D' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'center' };
  sheet.getRow(1).height = 28;

  // Proposal info rows
  sheet.mergeCells(`A2:${lastColLetter}2`);
  sheet.getCell('A2').value = `Phiếu đề xuất: ${matrix.proposal.title} (${matrix.proposal.code})`;
  sheet.getCell('A2').font = { name: 'Arial', size: 11, bold: true, color: { argb: 'FF0F172A' } };

  sheet.mergeCells(`A3:${lastColLetter}3`);
  sheet.getCell('A3').value = `Kỳ đề xuất: ${formatDateVN(matrix.proposal.startDate)} - ${formatDateVN(
    matrix.proposal.endDate
  )}   |   Trạng thái: ${PROPOSAL_STATUS_LABELS[matrix.summary.overallStatus]}`;
  sheet.getCell('A3').font = { name: 'Arial', size: 10, color: { argb: 'FF334155' } };

  sheet.mergeCells(`A4:${lastColLetter}4`);
  sheet.getCell('A4').value = `Người lập: ${matrix.proposal.createdByName}   |   Xuất lúc: ${formatDateTimeVN(
    new Date()
  )}`;
  sheet.getCell('A4').font = { name: 'Arial', size: 10, italic: true, color: { argb: 'FF475569' } };

  sheet.getRow(5).height = 8;

  const uniqueUnits = Array.from(
    new Set(matrix.rows.map((r) => r.unit).filter(Boolean))
  );
  const singleUnit = uniqueUnits.length === 1 ? uniqueUnits[0] : null;
  const proposedColHeader = singleUnit ? `ĐX (${singleUnit})` : 'ĐX';

  // Table header row (Row 6)
  const headers = [
    'Nguyên liệu',
    proposedColHeader,
    ...matrix.dateColumns.map((d) => formatDateShort(d)),
    'Ghi chú / Tình trạng',
  ];
  const headerRow = sheet.getRow(6);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF166534' } };
    cell.alignment = {
      vertical: 'middle',
      horizontal: colNumber === 1 ? 'left' : colNumber === totalCols ? 'left' : 'right',
    };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      bottom: { style: 'medium', color: { argb: 'FF14532D' } },
      left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
    };
  });

  // Data rows
  const colWidths = headers.map((h) => h.length + 4);

  matrix.rows.forEach((row, idx) => {
    const excelRowIdx = 7 + idx;
    const ingredientLabel =
      singleUnit === null || (row.unit && row.unit !== 'Kg')
        ? `${row.ingredientName} (${row.unit})`
        : row.ingredientName;
    const rowValues: (string | number)[] = [
      ingredientLabel,
      row.proposedQuantity,
      ...matrix.dateColumns.map((dateKey) => {
        const val = row.dailyTotals[dateKey];
        return val && val > 0 ? val : '-';
      }),
      row.statusNote,
    ];

    const excelRow = sheet.getRow(excelRowIdx);
    excelRow.values = rowValues;
    excelRow.height = 21;

    rowValues.forEach((val, cIdx) => {
      const len = String(val).length + 4;
      if (len > colWidths[cIdx]) {
        colWidths[cIdx] = len;
      }
    });

    excelRow.eachCell((cell, colNumber) => {
      const isAlt = idx % 2 === 1;
      cell.font = { name: 'Arial', size: 10, color: { argb: 'FF0F172A' } };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isAlt ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
      };

      if (colNumber === 1) {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
        cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF0F172A' } };
      } else if (colNumber === totalCols) {
        cell.alignment = { vertical: 'middle', horizontal: 'left' };
        if (row.difference === 0) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF15803D' } };
        } else if (row.difference < 0) {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FFDC2626' } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFCCFBF1' } };
          cell.font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF0F766E' } };
        }
      } else {
        const val = cell.value;
        if (typeof val === 'number') {
          cell.numFmt = '#,##0.###';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
          cell.font = { name: 'Arial', size: 10, color: { argb: 'FF94A3B8' } };
        }
      }
    });
  });

  // Summary section
  const summaryStartRow = 7 + matrix.rows.length + 1;
  const summaryUnitSuffix = singleUnit ? ` ${singleUnit}` : '';
  const summaryItems: Array<{ label: string; value: number; color: string }> = [
    { label: `Tổng đề xuất${summaryUnitSuffix} (tham khảo)`, value: matrix.summary.totalProposed, color: 'FF0F172A' },
    { label: `Tổng đã nhập${summaryUnitSuffix} (tham khảo)`, value: matrix.summary.totalReceived, color: 'FF0284C7' },
    { label: `Tổng còn thiếu${summaryUnitSuffix} (tham khảo)`, value: matrix.summary.totalShortage, color: 'FFDC2626' },
    { label: `Tổng nhập dư${summaryUnitSuffix} (tham khảo)`, value: matrix.summary.totalSurplus, color: 'FF0D9488' },
  ];

  summaryItems.forEach((item, idx) => {
    const r = sheet.getRow(summaryStartRow + idx);
    r.getCell(1).value = item.label;
    r.getCell(1).font = { name: 'Arial', size: 10, bold: true, color: { argb: 'FF1E293B' } };
    r.getCell(2).value = item.value;
    r.getCell(2).numFmt = '#,##0.###';
    r.getCell(2).font = { name: 'Arial', size: 10, bold: true, color: { argb: item.color } };
    r.getCell(2).alignment = { vertical: 'middle', horizontal: 'right' };
    r.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
    r.getCell(2).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };

    if (item.label.length + 4 > colWidths[0]) {
      colWidths[0] = item.label.length + 4;
    }
  });

  const noteRowIdx = summaryStartRow + summaryItems.length + 1;
  sheet.mergeCells(`A${noteRowIdx}:${lastColLetter}${noteRowIdx}`);
  const noteCell = sheet.getCell(`A${noteRowIdx}`);
  noteCell.value =
    'Lưu ý: Chỉ số tổng hợp mang tính tham khảo vì có thể cộng nhiều loại nguyên liệu khác nhau.';
  noteCell.font = { name: 'Arial', size: 9, italic: true, color: { argb: 'FF64748B' } };

  // Set column widths cleanly
  colWidths.forEach((w, index) => {
    const col = sheet.getColumn(index + 1);
    col.width = Math.min(Math.max(w, index === 0 ? 18 : 12), 40);
  });

  return workbook;
}

export async function exportProposalToExcel(matrix: TrackingMatrix): Promise<string> {
  const workbook = await buildProposalTrackingWorkbook(matrix);
  const buffer = await workbook.xlsx.writeBuffer();
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);

  const filename = buildProposalReportFilename(
    matrix.proposal.title,
    matrix.proposal.createdAt,
    'xlsx'
  );

  if (Platform.OS === 'web') {
    const desktopBridge =
      typeof window !== 'undefined' ? window.feedstockDesktop : undefined;
    if (desktopBridge?.isDesktop) {
      const saved = await desktopBridge.exportExcel({
        data: bytes,
        suggestedFilename: filename,
      });
      return saved.canceled || !saved.filePath ? 'canceled' : saved.filePath;
    }

    const blob = new Blob([bytes.buffer as ArrayBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    return filename;
  }

  const targetFile = new File(Paths.cache, filename);
  if (targetFile.exists) {
    targetFile.delete();
  }
  await targetFile.write(bytes);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(targetFile.uri, {
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      dialogTitle: `Chia sẻ ${filename}`,
      UTI: 'org.openxmlformats.spreadsheetml.sheet',
    });
  }

  return targetFile.uri;
}
