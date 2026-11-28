import { VIETNAM_UTC_OFFSET_MS } from '@/constants';

function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/**
 * Formats report filename as:
 * "<Tên phiếu>_<dd-MM-yyyy>_<HHhMM>.<ext>" using Asia/Ho_Chi_Minh timezone.
 */
export function buildProposalReportFilename(
  proposalTitle: string,
  createdAtIso: string,
  extension: 'xlsx' | 'pdf'
): string {
  const millis = Date.parse(createdAtIso);
  const baseDate = Number.isNaN(millis) ? new Date() : new Date(millis);
  const vn = new Date(baseDate.getTime() + VIETNAM_UTC_OFFSET_MS);

  const dd = pad2(vn.getUTCDate());
  const mm = pad2(vn.getUTCMonth() + 1);
  const yyyy = vn.getUTCFullYear();
  const hh = pad2(vn.getUTCHours());
  const min = pad2(vn.getUTCMinutes());

  const cleanTitle = proposalTitle
    .normalize('NFC')
    .trim()
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '');

  const safeTitle = cleanTitle || 'Phieu_de_xuat';
  return `${safeTitle}_${dd}-${mm}-${yyyy}_${hh}h${min}.${extension}`;
}
