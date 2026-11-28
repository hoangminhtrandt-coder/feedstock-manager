import {
  createReceiptLocal,
  deleteReceiptLocal,
  listReceiptsLocal,
  updateReceiptLocal,
} from '@/database/sqlite/repositories';
import { receiptFormSchema } from '@/schemas';
import { syncCoordinator } from '@/services/sync/syncEngine';
import type { Receipt } from '@/types';

export async function getReceipts(
  uid: string,
  options?: {
    proposalId?: string;
    ingredientId?: string;
    startDate?: string;
    endDate?: string;
  }
): Promise<Receipt[]> {
  return listReceiptsLocal(uid, options);
}

export async function recordReceipt(
  uid: string,
  createdByName: string,
  input: {
    proposalId: string;
    ingredientId: string;
    ingredientNameSnapshot: string;
    unitSnapshot: string;
    receiptDate: string;
    quantity: number | string;
    notes?: string;
  }
): Promise<Receipt> {
  const parsed = receiptFormSchema.parse({
    receiptDate: input.receiptDate,
    ingredientId: input.ingredientId,
    quantity: input.quantity,
    notes: input.notes ?? '',
  });

  const created = await createReceiptLocal(uid, {
    proposalId: input.proposalId,
    ingredientId: parsed.ingredientId,
    ingredientNameSnapshot: input.ingredientNameSnapshot,
    unitSnapshot: input.unitSnapshot,
    receiptDate: parsed.receiptDate,
    quantity: parsed.quantity,
    notes: parsed.notes,
    createdByName,
  });

  syncCoordinator.scheduleFlush(250);
  return created;
}

export async function editReceipt(
  uid: string,
  receiptId: string,
  input: {
    ingredientId: string;
    ingredientNameSnapshot: string;
    unitSnapshot: string;
    receiptDate: string;
    quantity: number | string;
    notes?: string;
  }
): Promise<Receipt> {
  const parsed = receiptFormSchema.parse({
    receiptDate: input.receiptDate,
    ingredientId: input.ingredientId,
    quantity: input.quantity,
    notes: input.notes ?? '',
  });

  const updated = await updateReceiptLocal(uid, receiptId, {
    ingredientId: parsed.ingredientId,
    ingredientNameSnapshot: input.ingredientNameSnapshot,
    unitSnapshot: input.unitSnapshot,
    receiptDate: parsed.receiptDate,
    quantity: parsed.quantity,
    notes: parsed.notes,
  });

  syncCoordinator.scheduleFlush(250);
  return updated;
}

export async function removeReceipt(uid: string, receiptId: string): Promise<void> {
  await deleteReceiptLocal(uid, receiptId);
  syncCoordinator.scheduleFlush(250);
}
