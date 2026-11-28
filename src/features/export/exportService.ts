import { exportProposalToExcel } from '@/services/export/excelExportService';
import { exportProposalToPdf } from '@/services/export/pdfExportService';
import type { TrackingMatrix } from '@/types';

export async function shareProposalExcelReport(matrix: TrackingMatrix): Promise<string> {
  return exportProposalToExcel(matrix);
}

export async function shareProposalPdfReport(matrix: TrackingMatrix): Promise<string> {
  return exportProposalToPdf(matrix);
}
