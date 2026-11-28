import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { PROPOSAL_STATUS_LABELS } from '@/constants';
import { buildProposalReportFilename } from '@/services/export/reportFilename';
import type { TrackingMatrix } from '@/types';
import { formatDateShort, formatDateTimeVN, formatDateVN } from '@/utils/date';
import { escapeHtml } from '@/utils/html';
import { formatKg } from '@/utils/number';

export function buildProposalPdfHtml(matrix: TrackingMatrix): string {
  const isLandscape = matrix.dateColumns.length > 3;
  const orientation = isLandscape ? 'landscape' : 'portrait';
  const exportedAt = formatDateTimeVN(new Date());

  const dateHeaderCells = matrix.dateColumns
    .map((d) => `<th class="num">${escapeHtml(formatDateShort(d))}</th>`)
    .join('');

  const bodyRows = matrix.rows
    .map((row, idx) => {
      const dateCells = matrix.dateColumns
        .map((dateKey) => {
          const val = row.dailyTotals[dateKey];
          return val && val > 0
            ? `<td class="num">${escapeHtml(formatKg(val))}</td>`
            : `<td class="dash">-</td>`;
        })
        .join('');

      const statusClass =
        row.difference === 0
          ? 'status-ok'
          : row.difference < 0
            ? 'status-short'
            : 'status-surplus';

      return `
        <tr class="${idx % 2 === 1 ? 'alt' : ''}">
          <td class="name">${escapeHtml(row.ingredientName)}</td>
          <td class="num bold">${escapeHtml(formatKg(row.proposedQuantity))}</td>
          ${dateCells}
          <td class="status ${statusClass}">${escapeHtml(row.statusNote)}</td>
        </tr>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(matrix.proposal.title)}</title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: 12mm;
    }
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0F172A;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .header {
      background: #14532D;
      color: #FFFFFF;
      padding: 14px 16px;
      border-radius: 6px;
      margin-bottom: 12px;
    }
    .header h1 {
      margin: 0;
      font-size: 16px;
      letter-spacing: 0.3px;
    }
    .header .sub {
      margin-top: 4px;
      font-size: 11px;
      opacity: 0.9;
    }
    .meta-grid {
      display: table;
      width: 100%;
      margin-bottom: 12px;
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 6px;
      padding: 8px 12px;
    }
    .meta-row {
      display: table-row;
    }
    .meta-cell {
      display: table-cell;
      padding: 3px 8px;
      width: 50%;
    }
    .meta-label {
      color: #64748B;
      font-weight: 600;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
    }
    th, td {
      border: 1px solid #CBD5E1;
      padding: 7px 8px;
    }
    th {
      background: #166534;
      color: #FFFFFF;
      font-weight: 700;
      text-align: left;
      white-space: nowrap;
    }
    th.num, td.num {
      text-align: right;
      white-space: nowrap;
    }
    td.dash {
      text-align: center;
      color: #94A3B8;
    }
    td.name {
      font-weight: 600;
      white-space: nowrap;
    }
    td.bold {
      font-weight: 600;
    }
    tr.alt td {
      background: #F8FAFC;
    }
    td.status {
      font-weight: 700;
      white-space: nowrap;
    }
    .status-ok {
      background: #DCFCE7 !important;
      color: #15803D;
    }
    .status-short {
      background: #FEE2E2 !important;
      color: #DC2626;
    }
    .status-surplus {
      background: #CCFBF1 !important;
      color: #0F766E;
    }
    .summary-box {
      border: 1px solid #BBF7D0;
      background: #ECFDF5;
      border-radius: 6px;
      padding: 10px 14px;
      margin-bottom: 8px;
    }
    .summary-title {
      font-weight: 700;
      color: #14532D;
      margin-bottom: 6px;
      font-size: 12px;
    }
    .summary-grid {
      display: table;
      width: 100%;
    }
    .summary-cell {
      display: table-cell;
      width: 25%;
      padding-right: 10px;
    }
    .summary-val {
      font-size: 13px;
      font-weight: 700;
      margin-top: 2px;
    }
    .note {
      color: #64748B;
      font-size: 10px;
      font-style: italic;
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>BÁO CÁO THEO DÕI NHẬP NGUYÊN LIỆU</h1>
    <div class="sub">FeedStock Manager &bull; ${escapeHtml(matrix.proposal.title)} (${escapeHtml(
    matrix.proposal.code
  )})</div>
  </div>

  <div class="meta-grid">
    <div class="meta-row">
      <div class="meta-cell"><span class="meta-label">Kỳ đề xuất:</span> ${escapeHtml(
        formatDateVN(matrix.proposal.startDate)
      )} - ${escapeHtml(formatDateVN(matrix.proposal.endDate))}</div>
      <div class="meta-cell"><span class="meta-label">Trạng thái:</span> ${escapeHtml(
        PROPOSAL_STATUS_LABELS[matrix.summary.overallStatus]
      )}</div>
    </div>
    <div class="meta-row">
      <div class="meta-cell"><span class="meta-label">Người lập:</span> ${escapeHtml(
        matrix.proposal.createdByName
      )}</div>
      <div class="meta-cell"><span class="meta-label">Ngày xuất báo cáo:</span> ${escapeHtml(
        exportedAt
      )}</div>
    </div>
    ${
      matrix.proposal.notes
        ? `<div class="meta-row"><div class="meta-cell" colspan="2"><span class="meta-label">Ghi chú phiếu:</span> ${escapeHtml(
            matrix.proposal.notes
          )}</div></div>`
        : ''
    }
  </div>

  <table>
    <thead>
      <tr>
        <th>Nguyên liệu</th>
        <th class="num">ĐX (Kg)</th>
        ${dateHeaderCells}
        <th>Ghi chú / Tình trạng</th>
      </tr>
    </thead>
    <tbody>
      ${bodyRows}
    </tbody>
  </table>

  <div class="summary-box">
    <div class="summary-title">Tổng hợp tham khảo</div>
    <div class="summary-grid">
      <div class="summary-cell">
        <div>Tổng ĐX</div>
        <div class="summary-val">${escapeHtml(formatKg(matrix.summary.totalProposed))} Kg</div>
      </div>
      <div class="summary-cell">
        <div>Tổng đã nhập</div>
        <div class="summary-val" style="color:#0284C7">${escapeHtml(
          formatKg(matrix.summary.totalReceived)
        )} Kg</div>
      </div>
      <div class="summary-cell">
        <div>Tổng còn thiếu</div>
        <div class="summary-val" style="color:#DC2626">${escapeHtml(
          formatKg(matrix.summary.totalShortage)
        )} Kg</div>
      </div>
      <div class="summary-cell">
        <div>Tổng nhập dư</div>
        <div class="summary-val" style="color:#0D9488">${escapeHtml(
          formatKg(matrix.summary.totalSurplus)
        )} Kg</div>
      </div>
    </div>
  </div>
  <div class="note">
    Lưu ý: Các chỉ số tổng hợp mang tính tham khảo vì có thể cộng các loại nguyên liệu khác nhau. Bố cục tự động ưu tiên ${
      isLandscape ? 'A4 ngang' : 'A4 dọc'
    } theo số lượng cột ngày nhập.
  </div>
</body>
</html>`;
}

export async function exportProposalToPdf(matrix: TrackingMatrix): Promise<string> {
  const html = buildProposalPdfHtml(matrix);

  if (Platform.OS === 'web') {
    await Print.printAsync({ html });
    return 'printed';
  }

  const { uri } = await Print.printToFileAsync({
    html,
  });

  const filename = buildProposalReportFilename(
    matrix.proposal.title,
    matrix.proposal.createdAt,
    'pdf'
  );
  const sourceFile = new File(uri);
  const targetFile = new File(Paths.cache, filename);
  if (targetFile.exists) {
    targetFile.delete();
  }
  await sourceFile.move(targetFile);

  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(targetFile.uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Chia sẻ ${filename}`,
      UTI: 'com.adobe.pdf',
    });
  }

  return targetFile.uri;
}
