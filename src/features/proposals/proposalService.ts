import {
  type CreateOrUpdateProposalItemInput,
  createProposalLocal,
  deleteProposalLocal,
  getProposalDetailLocal,
  listProposalsWithSummaryLocal,
  updateProposalLocal,
} from '@/database/sqlite/repositories';
import { buildTrackingMatrix } from '@/models/calculations';
import { proposalFormSchema } from '@/schemas';
import { syncCoordinator } from '@/services/sync/syncEngine';
import type { ProposalWithSummary, TrackingMatrix } from '@/types';
import { generateProposalCode } from '@/utils/date';

export async function getProposals(uid: string): Promise<ProposalWithSummary[]> {
  return listProposalsWithSummaryLocal(uid);
}

export async function getProposalDetail(
  uid: string,
  proposalId: string
): Promise<ProposalWithSummary | null> {
  return getProposalDetailLocal(uid, proposalId);
}

export async function getProposalTrackingMatrix(
  uid: string,
  proposalId: string
): Promise<TrackingMatrix | null> {
  const detail = await getProposalDetailLocal(uid, proposalId);
  if (!detail) return null;
  return buildTrackingMatrix(detail, detail.items, detail.receipts);
}

export async function createProposal(
  uid: string,
  createdByName: string,
  input: {
    code?: string;
    title: string;
    startDate: string;
    endDate: string;
    notes?: string;
    items: CreateOrUpdateProposalItemInput[];
  }
): Promise<ProposalWithSummary> {
  const parsed = proposalFormSchema.parse({
    ...input,
    code: input.code?.trim() || generateProposalCode(),
  });
  const created = await createProposalLocal(uid, {
    ...parsed,
    createdByName,
  });
  syncCoordinator.scheduleFlush(250);
  return created;
}

export async function updateProposal(
  uid: string,
  proposalId: string,
  input: {
    code: string;
    title: string;
    startDate: string;
    endDate: string;
    notes?: string;
    items: CreateOrUpdateProposalItemInput[];
  }
): Promise<ProposalWithSummary> {
  const parsed = proposalFormSchema.parse(input);
  const updated = await updateProposalLocal(uid, proposalId, parsed);
  syncCoordinator.scheduleFlush(250);
  return updated;
}

export async function cloneProposal(
  uid: string,
  sourceProposalId: string,
  createdByName: string
): Promise<ProposalWithSummary> {
  const source = await getProposalDetailLocal(uid, sourceProposalId);
  if (!source) {
    throw new Error('Không tìm thấy phiếu gốc để sao chép');
  }
  const cloned = await createProposalLocal(uid, {
    code: generateProposalCode(),
    title: `${source.title} (Bản sao)`,
    startDate: source.startDate,
    endDate: source.endDate,
    notes: source.notes,
    createdByName,
    items: source.items.map((item) => ({
      ingredientId: item.ingredientId,
      ingredientNameSnapshot: item.ingredientNameSnapshot,
      unitSnapshot: item.unitSnapshot,
      proposedQuantity: item.proposedQuantity,
      notes: item.notes,
    })),
  });
  syncCoordinator.scheduleFlush(250);
  return cloned;
}

export async function deleteProposal(uid: string, proposalId: string): Promise<void> {
  await deleteProposalLocal(uid, proposalId);
  syncCoordinator.scheduleFlush(250);
}
