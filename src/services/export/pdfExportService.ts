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
  const uniqueUnits = Array.from(
    new Set(matrix.rows.map((r) => r.unit).filter(Boolean))
  );
  const singleUnit = uniqueUnits.length === 1 ? uniqueUnits[0] : null;
  const summaryUnitSuffix = singleUnit ? ` ${singleUnit}` : '';
  const proposedHeader = singleUnit ? `ĐX (${singleUnit})` : 'ĐX';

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
      const displayIngredient =
        singleUnit === null || (row.unit && row.unit !== 'Kg')
          ? `${row.ingredientName} (${row.unit})`
          : row.ingredientName;

      return `
        <tr class="${idx % 2 === 1 ? 'alt' : ''}">
          <td class="name">${escapeHtml(displayIngredient)}</td>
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
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light only" />
  <title>${escapeHtml(matrix.proposal.title)}</title>
  <style>
    @page {
      size: A4 ${orientation};
      margin: 12mm;
    }
    :root, html, body {
      color-scheme: light only;
      background-color: #FFFFFF !important;
      color: #0F172A !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    @media print {
      :root, html, body, div, table, thead, tbody, tr, th, td, span {
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0F172A;
      background-color: #FFFFFF;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.4;
    }
    .header {
      background-color: #14532D !important;
      color: #FFFFFF !important;
      padding: 14px 16px;
      border-radius: 6px;
      margin-bottom: 12px;
    }
    .header h1 {
      margin: 0;
      font-size: 16px;
      letter-spacing: 0.3px;
      color: #FFFFFF !important;
    }
    .header .sub {
      margin-top: 4px;
      font-size: 11px;
      color: #DCFCE7 !important;
    }
    .meta-box {
      width: 100%;
      margin-bottom: 12px;
      background-color: #F8FAFC !important;
      border: 1px solid #CBD5E1;
      border-radius: 6px;
      padding: 8px 12px;
    }
    .meta-table {
      width: 100%;
      border-collapse: collapse;
    }
    .meta-table td {
      border: none;
      padding: 3px 6px;
      width: 50%;
      vertical-align: top;
    }
    .meta-label {
      color: #475569;
      font-weight: 600;
    }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 14px;
    }
    .data-table th, .data-table td {
      border: 1px solid #CBD5E1;
      padding: 7px 8px;
    }
    .data-table th {
      background-color: #166534 !important;
      color: #FFFFFF !important;
      font-weight: 700;
      text-align: left;
      white-space: nowrap;
    }
    .data-table th.num, .data-table td.num {
      text-align: right;
      white-space: nowrap;
    }
    .data-table td.dash {
      text-align: center;
      color: #94A3B8;
    }
    .data-table td.name {
      font-weight: 600;
      white-space: nowrap;
    }
    .data-table td.bold {
      font-weight: 600;
    }
    .data-table tr.alt td {
      background-color: #F8FAFC !important;
    }
    .data-table td.status {
      font-weight: 700;
      white-space: nowrap;
    }
    .status-ok {
      background-color: #DCFCE7 !important;
      color: #15803D !important;
    }
    .status-short {
      background-color: #FEE2E2 !important;
      color: #DC2626 !important;
    }
    .status-surplus {
      background-color: #CCFBF1 !important;
      color: #0F766E !important;
    }
    .summary-box {
      border: 1px solid #86EFAC;
      background-color: #ECFDF5 !important;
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
    .summary-table {
      width: 100%;
      border-collapse: collapse;
    }
    .summary-table td {
      border: none;
      width: 25%;
      padding: 0 10px 0 0;
      vertical-align: top;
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

  <div class="meta-box">
    <table class="meta-table">
      <tbody>
        <tr>
          <td><span class="meta-label">Kỳ đề xuất:</span> ${escapeHtml(
            formatDateVN(matrix.proposal.startDate)
          )} - ${escapeHtml(formatDateVN(matrix.proposal.endDate))}</td>
          <td><span class="meta-label">Trạng thái:</span> ${escapeHtml(
            PROPOSAL_STATUS_LABELS[matrix.summary.overallStatus]
          )}</td>
        </tr>
        <tr>
          <td><span class="meta-label">Người lập:</span> ${escapeHtml(
            matrix.proposal.createdByName
          )}</td>
          <td><span class="meta-label">Ngày xuất báo cáo:</span> ${escapeHtml(
            exportedAt
          )}</td>
        </tr>
        ${
          matrix.proposal.notes
            ? `<tr><td colspan="2"><span class="meta-label">Ghi chú phiếu:</span> ${escapeHtml(
                matrix.proposal.notes
              )}</td></tr>`
            : ''
        }
      </tbody>
    </table>
  </div>

  <table class="data-table">
    <thead>
      <tr>
        <th>Nguyên liệu</th>
        <th class="num">${escapeHtml(proposedHeader)}</th>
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
    <table class="summary-table">
      <tbody>
        <tr>
          <td>
            <div>Tổng ĐX</div>
            <div class="summary-val">${escapeHtml(formatKg(matrix.summary.totalProposed))}${escapeHtml(summaryUnitSuffix)}</div>
          </td>
          <td>
            <div>Tổng đã nhập</div>
            <div class="summary-val" style="color:#0284C7">${escapeHtml(
              formatKg(matrix.summary.totalReceived)
            )}${escapeHtml(summaryUnitSuffix)}</div>
          </td>
          <td>
            <div>Tổng còn thiếu</div>
            <div class="summary-val" style="color:#DC2626">${escapeHtml(
              formatKg(matrix.summary.totalShortage)
            )}${escapeHtml(summaryUnitSuffix)}</div>
          </td>
          <td>
            <div>Tổng nhập dư</div>
            <div class="summary-val" style="color:#0D9488">${escapeHtml(
              formatKg(matrix.summary.totalSurplus)
            )}${escapeHtml(summaryUnitSuffix)}</div>
          </td>
        </tr>
      </tbody>
    </table>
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
  const isLandscape = matrix.dateColumns.length > 3;
  const filename = buildProposalReportFilename(
    matrix.proposal.title,
    matrix.proposal.createdAt,
    'pdf'
  );

  if (Platform.OS === 'web') {
    const desktopBridge =
      typeof window !== 'undefined' ? window.feedstockDesktop : undefined;
    if (desktopBridge?.isDesktop) {
      const saved = await desktopBridge.exportPdf({
        html,
        suggestedFilename: filename,
        landscape: isLandscape,
      });
      return saved.canceled || !saved.filePath ? 'canceled' : saved.filePath;
    }

    if (typeof document !== 'undefined') {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.srcdoc = html;
      document.body.appendChild(iframe);
      await new Promise<void>((resolve) => {
        iframe.onload = () => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } finally {
            setTimeout(() => {
              iframe.remove();
            }, 1000);
            resolve();
          }
        };
      });
      return 'printed';
    }

    await Print.printAsync({ html });
    return 'printed';
  }

  // Pass explicit A4 dimensions in 72-DPI points so iOS uses A4 (not US Letter)
  const { uri } = await Print.printToFileAsync({
    html,
    width: isLandscape ? 842 : 595,
    height: isLandscape ? 595 : 842,
  });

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
