import type { SQLiteDatabase } from 'expo-sqlite';
import {
  DEFAULT_INGREDIENTS,
  DEFAULT_UNIT,
  getDefaultIngredientUnit,
} from '@/constants';
import { getDatabase } from '@/database/sqlite/client';
import {
  calculateProposalStatus,
  calculateTotalReceived,
  groupReceiptsForProposalItems,
} from '@/models/calculations';
import type {
  Ingredient,
  Proposal,
  ProposalItem,
  ProposalStatus,
  ProposalWithSummary,
  Receipt,
  SyncEntityType,
  SyncOperation,
  SyncQueueItem,
  SyncStatus,
  UserProfile,
} from '@/types';
import { getCurrentIsoTimestamp } from '@/utils/date';
import { generateId } from '@/utils/id';
import { roundQuantity } from '@/utils/number';
import { getDefaultIngredientId, normalizeIngredientName } from '@/utils/text';

// ---------------------------------------------------------------------------
// Row Mappers
// ---------------------------------------------------------------------------

interface IngredientRow {
  id: string;
  owner_uid: string;
  name: string;
  unit: string;
  is_active: number;
  is_deleted: number;
  created_at: string;
  updated_at: string;
  sync_status: SyncStatus;
  version: number;
}

interface ProposalRow {
  id: string;
  owner_uid: string;
  code: string;
  title: string;
  start_date: string;
  end_date: string;
  notes: string;
  created_by_uid: string;
  created_by_name: string;
  status: ProposalStatus;
  shared_with_json: string;
  is_deleted: number;
  created_at: string;
  updated_at: string;
  sync_status: SyncStatus;
  version: number;
}

interface ProposalItemRow {
  id: string;
  proposal_id: string;
  owner_uid: string;
  ingredient_id: string;
  ingredient_name_snapshot: string;
  unit_snapshot: string;
  proposed_quantity: number;
  notes: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface ReceiptRow {
  id: string;
  proposal_id: string;
  owner_uid: string;
  ingredient_id: string;
  ingredient_name_snapshot: string;
  unit_snapshot: string;
  receipt_date: string;
  received_at: string;
  quantity: number;
  notes: string;
  created_by_uid: string;
  created_by_name: string;
  updated_by_uid: string;
  is_deleted: number;
  created_at: string;
  updated_at: string;
  sync_status: SyncStatus;
  version: number;
}

interface SyncQueueRow {
  id: string;
  owner_uid: string;
  entity_type: SyncEntityType;
  entity_id: string;
  parent_id: string | null;
  operation: SyncOperation;
  payload_json: string;
  status: SyncStatus;
  retry_count: number;
  last_error: string | null;
  created_at: string;
  updated_at: string;
  synced_at: string | null;
}

function mapIngredient(row: IngredientRow): Ingredient {
  return {
    id: row.id,
    ownerUid: row.owner_uid,
    name: row.name,
    unit: row.unit,
    isActive: row.is_active === 1,
    isDeleted: row.is_deleted === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncStatus: row.sync_status,
    version: row.version,
  };
}

function mapProposal(row: ProposalRow): Proposal {
  let sharedWithUids: string[] = [];
  try {
    const parsed = JSON.parse(row.shared_with_json);
    if (Array.isArray(parsed)) {
      sharedWithUids = parsed.filter((x): x is string => typeof x === 'string');
    }
  } catch {
    sharedWithUids = [];
  }
  return {
    id: row.id,
    ownerUid: row.owner_uid,
    code: row.code,
    title: row.title,
    startDate: row.start_date,
    endDate: row.end_date,
    notes: row.notes,
    createdByUid: row.created_by_uid,
    createdByName: row.created_by_name,
    status: row.status,
    sharedWithUids,
    isDeleted: row.is_deleted === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncStatus: row.sync_status,
    version: row.version,
  };
}

function mapProposalItem(row: ProposalItemRow): ProposalItem {
  return {
    id: row.id,
    proposalId: row.proposal_id,
    ownerUid: row.owner_uid,
    ingredientId: row.ingredient_id,
    ingredientNameSnapshot: row.ingredient_name_snapshot,
    unitSnapshot: row.unit_snapshot,
    proposedQuantity: roundQuantity(row.proposed_quantity),
    notes: row.notes,
    sortOrder: row.sort_order,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapReceipt(row: ReceiptRow): Receipt {
  return {
    id: row.id,
    proposalId: row.proposal_id,
    ownerUid: row.owner_uid,
    ingredientId: row.ingredient_id,
    ingredientNameSnapshot: row.ingredient_name_snapshot,
    unitSnapshot: row.unit_snapshot,
    receiptDate: row.receipt_date,
    receivedAt: row.received_at,
    quantity: roundQuantity(row.quantity),
    notes: row.notes,
    createdByUid: row.created_by_uid,
    createdByName: row.created_by_name,
    updatedByUid: row.updated_by_uid,
    isDeleted: row.is_deleted === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncStatus: row.sync_status,
    version: row.version,
  };
}

function mapSyncQueue(row: SyncQueueRow): SyncQueueItem {
  return {
    id: row.id,
    ownerUid: row.owner_uid,
    entityType: row.entity_type,
    entityId: row.entity_id,
    parentId: row.parent_id,
    operation: row.operation,
    payloadJson: row.payload_json,
    status: row.status,
    retryCount: row.retry_count,
    lastError: row.last_error,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncedAt: row.synced_at,
  };
}

// ---------------------------------------------------------------------------
// Sync Queue Helper (runs inside caller transaction)
// ---------------------------------------------------------------------------

async function enqueueSyncOperation(
  db: SQLiteDatabase,
  params: {
    ownerUid: string;
    entityType: SyncEntityType;
    entityId: string;
    parentId?: string | null;
    operation: SyncOperation;
    payload: unknown;
  }
): Promise<void> {
  const now = getCurrentIsoTimestamp();
  const payloadJson = JSON.stringify(params.payload);

  const existing = await db.getFirstAsync<{ id: string }>(
    `SELECT id FROM sync_queue
     WHERE owner_uid = ? AND entity_type = ? AND entity_id = ? AND status IN ('pending', 'failed')
     ORDER BY created_at DESC LIMIT 1`,
    [params.ownerUid, params.entityType, params.entityId]
  );

  if (existing) {
    await db.runAsync(
      `UPDATE sync_queue
       SET operation = ?, payload_json = ?, parent_id = ?, status = 'pending',
           last_error = NULL, updated_at = ?
       WHERE id = ?`,
      [params.operation, payloadJson, params.parentId ?? null, now, existing.id]
    );
  } else {
    await db.runAsync(
      `INSERT INTO sync_queue (
        id, owner_uid, entity_type, entity_id, parent_id, operation,
        payload_json, status, retry_count, last_error, created_at, updated_at, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, NULL, ?, ?, NULL)`,
      [
        generateId(),
        params.ownerUid,
        params.entityType,
        params.entityId,
        params.parentId ?? null,
        params.operation,
        payloadJson,
        now,
        now,
      ]
    );
  }
}

async function recomputeAndPersistProposalStatus(
  db: SQLiteDatabase,
  ownerUid: string,
  proposalId: string
): Promise<ProposalStatus> {
  const itemRows = await db.getAllAsync<ProposalItemRow>(
    'SELECT * FROM proposal_items WHERE proposal_id = ? AND owner_uid = ?',
    [proposalId, ownerUid]
  );
  const receiptRows = await db.getAllAsync<ReceiptRow>(
    'SELECT * FROM receipts WHERE proposal_id = ? AND owner_uid = ? AND is_deleted = 0',
    [proposalId, ownerUid]
  );

  const items = itemRows.map(mapProposalItem);
  const receipts = receiptRows.map(mapReceipt);
  const receiptsByIng = groupReceiptsForProposalItems(items, receipts);

  const nextStatus = calculateProposalStatus(
    items.map((item) => ({
      proposedQuantity: item.proposedQuantity,
      totalReceived: calculateTotalReceived(receiptsByIng.get(item.ingredientId) ?? []),
    }))
  );

  await db.runAsync(
    'UPDATE proposals SET status = ?, updated_at = ? WHERE id = ? AND owner_uid = ?',
    [nextStatus, getCurrentIsoTimestamp(), proposalId, ownerUid]
  );

  return nextStatus;
}

// ---------------------------------------------------------------------------
// User Profile Repository
// ---------------------------------------------------------------------------

export async function upsertUserProfileLocal(
  profile: UserProfile,
  enqueueSync = true,
  dbOverride?: SQLiteDatabase
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO users_profile (uid, display_name, email, photo_url, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(uid) DO UPDATE SET
         display_name = excluded.display_name,
         email = excluded.email,
         photo_url = excluded.photo_url,
         updated_at = excluded.updated_at`,
      [
        profile.uid,
        profile.displayName,
        profile.email,
        profile.photoURL,
        profile.createdAt,
        profile.updatedAt,
      ]
    );

    if (enqueueSync) {
      await enqueueSyncOperation(txn, {
        ownerUid: profile.uid,
        entityType: 'profile',
        entityId: profile.uid,
        operation: 'UPSERT',
        payload: profile,
      });
    }
  });
}

export async function getUserProfileLocal(
  uid: string,
  dbOverride?: SQLiteDatabase
): Promise<UserProfile | null> {
  const db = dbOverride ?? (await getDatabase());
  const row = await db.getFirstAsync<{
    uid: string;
    display_name: string;
    email: string;
    photo_url: string | null;
    created_at: string;
    updated_at: string;
  }>('SELECT * FROM users_profile WHERE uid = ?', [uid]);

  if (!row) return null;
  return {
    uid: row.uid,
    displayName: row.display_name,
    email: row.email,
    photoURL: row.photo_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// ---------------------------------------------------------------------------
// Ingredients Repository
// ---------------------------------------------------------------------------

const seedLocks = new Map<string, Promise<Ingredient[]>>();

async function deduplicateIngredientsInTxn(
  txn: SQLiteDatabase,
  ownerUid: string
): Promise<boolean> {
  const rows = await txn.getAllAsync<IngredientRow>(
    'SELECT * FROM ingredients WHERE owner_uid = ? AND is_deleted = 0 ORDER BY created_at ASC, id ASC',
    [ownerUid]
  );

  const grouped = new Map<string, IngredientRow[]>();
  for (const row of rows) {
    const key = normalizeIngredientName(row.name);
    const list = grouped.get(key) ?? [];
    list.push(row);
    grouped.set(key, list);
  }

  let removedAny = false;
  const now = getCurrentIsoTimestamp();

  for (const group of grouped.values()) {
    if (group.length <= 1) continue;

    // Prefer keeping the row that is already referenced in proposals/receipts or synced
    let keeper = group[0];
    let keeperScore = -1;
    for (const candidate of group) {
      const refCountRow = await txn.getFirstAsync<{ cnt: number }>(
        `SELECT (
           (SELECT COUNT(*) FROM proposal_items WHERE owner_uid = ? AND ingredient_id = ?) +
           (SELECT COUNT(*) FROM receipts WHERE owner_uid = ? AND ingredient_id = ?)
         ) as cnt`,
        [ownerUid, candidate.id, ownerUid, candidate.id]
      );
      const refCount = refCountRow?.cnt ?? 0;
      const score =
        refCount * 10 +
        (candidate.sync_status === 'synced' ? 3 : 0) +
        (candidate.id.includes('_default_') ? 2 : 0) +
        (candidate.is_active === 1 ? 1 : 0);
      if (score > keeperScore) {
        keeperScore = score;
        keeper = candidate;
      }
    }

    for (const dup of group) {
      if (dup.id === keeper.id) continue;

      // Re-link any historical proposal items & receipts to the canonical keeper ID
      await txn.runAsync(
        'UPDATE proposal_items SET ingredient_id = ? WHERE owner_uid = ? AND ingredient_id = ?',
        [keeper.id, ownerUid, dup.id]
      );
      await txn.runAsync(
        'UPDATE receipts SET ingredient_id = ? WHERE owner_uid = ? AND ingredient_id = ?',
        [keeper.id, ownerUid, dup.id]
      );

      const nextVersion = dup.version + 1;
      await txn.runAsync(
        `UPDATE ingredients
         SET is_deleted = 1, is_active = 0, updated_at = ?, sync_status = 'pending', version = ?
         WHERE id = ? AND owner_uid = ?`,
        [now, nextVersion, dup.id, ownerUid]
      );
      await enqueueSyncOperation(txn, {
        ownerUid,
        entityType: 'ingredient',
        entityId: dup.id,
        operation: 'DELETE',
        payload: { id: dup.id, ownerUid, updatedAt: now, version: nextVersion },
      });
      removedAny = true;
    }
  }

  return removedAny;
}

export async function deduplicateIngredientsLocal(
  ownerUid: string,
  dbOverride?: SQLiteDatabase
): Promise<boolean> {
  const db = dbOverride ?? (await getDatabase());
  let removed = false;
  await db.withExclusiveTransactionAsync(async (txn) => {
    removed = await deduplicateIngredientsInTxn(txn, ownerUid);
  });
  return removed;
}

export async function listIngredientsLocal(
  ownerUid: string,
  options?: { activeOnly?: boolean; search?: string },
  dbOverride?: SQLiteDatabase
): Promise<Ingredient[]> {
  const db = dbOverride ?? (await getDatabase());
  const clauses = ['owner_uid = ?', 'is_deleted = 0'];
  const params: (string | number)[] = [ownerUid];

  if (options?.activeOnly) {
    clauses.push('is_active = 1');
  }

  const rows = await db.getAllAsync<IngredientRow>(
    `SELECT * FROM ingredients WHERE ${clauses.join(' AND ')} ORDER BY is_active DESC, name COLLATE NOCASE ASC`,
    params
  );

  let mapped = rows.map(mapIngredient);
  if (options?.search && options.search.trim().length > 0) {
    const queryNorm = normalizeIngredientName(options.search);
    mapped = mapped.filter((ing) => normalizeIngredientName(ing.name).includes(queryNorm));
  }
  return mapped;
}

export async function seedDefaultIngredientsLocal(
  ownerUid: string,
  dbOverride?: SQLiteDatabase
): Promise<Ingredient[]> {
  if (!dbOverride) {
    const inflight = seedLocks.get(ownerUid);
    if (inflight) {
      return inflight;
    }
  }

  const runSeed = async (): Promise<Ingredient[]> => {
    const db = dbOverride ?? (await getDatabase());
    const existingRows = await db.getAllAsync<IngredientRow>(
      'SELECT * FROM ingredients WHERE owner_uid = ?',
      [ownerUid]
    );

    const hasActiveNonDeleted = existingRows.some((r) => r.is_deleted === 0);
    if (existingRows.length > 0 || hasActiveNonDeleted) {
      await deduplicateIngredientsLocal(ownerUid, db);
      return listIngredientsLocal(ownerUid, undefined, db);
    }

    const now = getCurrentIsoTimestamp();
    const created: Ingredient[] = [];

    await db.withExclusiveTransactionAsync(async (txn) => {
      const currentRows = await txn.getAllAsync<IngredientRow>(
        'SELECT * FROM ingredients WHERE owner_uid = ? AND is_deleted = 0',
        [ownerUid]
      );
      const existingNames = new Set(
        currentRows.map((r) => normalizeIngredientName(r.name))
      );

      for (const name of DEFAULT_INGREDIENTS) {
        if (existingNames.has(normalizeIngredientName(name))) {
          continue;
        }
        const item: Ingredient = {
          id: getDefaultIngredientId(ownerUid, name),
          ownerUid,
          name,
          unit: getDefaultIngredientUnit(name),
          isActive: true,
          isDeleted: false,
          createdAt: now,
          updatedAt: now,
          syncStatus: 'pending',
          version: 1,
        };
        await txn.runAsync(
          `INSERT OR IGNORE INTO ingredients (id, owner_uid, name, unit, is_active, is_deleted, created_at, updated_at, sync_status, version)
           VALUES (?, ?, ?, ?, 1, 0, ?, ?, 'pending', 1)`,
          [item.id, item.ownerUid, item.name, item.unit, item.createdAt, item.updatedAt]
        );
        await enqueueSyncOperation(txn, {
          ownerUid,
          entityType: 'ingredient',
          entityId: item.id,
          operation: 'UPSERT',
          payload: item,
        });
        existingNames.add(normalizeIngredientName(name));
        created.push(item);
      }
    });

    return created.length > 0 ? created : listIngredientsLocal(ownerUid, undefined, db);
  };

  if (dbOverride) {
    return runSeed();
  }

  const promise = runSeed().finally(() => {
    seedLocks.delete(ownerUid);
  });
  seedLocks.set(ownerUid, promise);
  return promise;
}

export async function createIngredientLocal(
  ownerUid: string,
  input: { name: string; unit?: string },
  dbOverride?: SQLiteDatabase
): Promise<Ingredient> {
  const db = dbOverride ?? (await getDatabase());
  const trimmedName = input.name.normalize('NFC').replace(/\s+/g, ' ').trim();
  const normalizedTarget = normalizeIngredientName(trimmedName);

  const existingRows = await db.getAllAsync<{ id: string; name: string }>(
    'SELECT id, name FROM ingredients WHERE owner_uid = ? AND is_deleted = 0',
    [ownerUid]
  );
  const duplicate = existingRows.find(
    (row) => normalizeIngredientName(row.name) === normalizedTarget
  );
  if (duplicate) {
    throw new Error(`Nguyên liệu "${duplicate.name}" đã tồn tại trong danh mục`);
  }

  const now = getCurrentIsoTimestamp();
  const item: Ingredient = {
    id: generateId(),
    ownerUid,
    name: trimmedName,
    unit: (input.unit ?? DEFAULT_UNIT).trim() || DEFAULT_UNIT,
    isActive: true,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    version: 1,
  };

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO ingredients (id, owner_uid, name, unit, is_active, is_deleted, created_at, updated_at, sync_status, version)
       VALUES (?, ?, ?, ?, 1, 0, ?, ?, 'pending', 1)`,
      [item.id, item.ownerUid, item.name, item.unit, item.createdAt, item.updatedAt]
    );
    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'ingredient',
      entityId: item.id,
      operation: 'UPSERT',
      payload: item,
    });
  });

  return item;
}

export async function updateIngredientLocal(
  ownerUid: string,
  ingredientId: string,
  updates: { name?: string; unit?: string; isActive?: boolean },
  dbOverride?: SQLiteDatabase
): Promise<Ingredient> {
  const db = dbOverride ?? (await getDatabase());
  const currentRow = await db.getFirstAsync<IngredientRow>(
    'SELECT * FROM ingredients WHERE id = ? AND owner_uid = ? AND is_deleted = 0',
    [ingredientId, ownerUid]
  );
  if (!currentRow) {
    throw new Error('Không tìm thấy nguyên liệu');
  }

  const nextName =
    updates.name !== undefined
      ? updates.name.normalize('NFC').replace(/\s+/g, ' ').trim()
      : currentRow.name;
  if (!nextName) {
    throw new Error('Tên nguyên liệu không được để trống');
  }

  const normalizedTarget = normalizeIngredientName(nextName);
  const existingRows = await db.getAllAsync<{ id: string; name: string }>(
    'SELECT id, name FROM ingredients WHERE owner_uid = ? AND is_deleted = 0 AND id != ?',
    [ownerUid, ingredientId]
  );
  const duplicate = existingRows.find(
    (row) => normalizeIngredientName(row.name) === normalizedTarget
  );
  if (duplicate) {
    throw new Error(`Tên nguyên liệu "${duplicate.name}" đã được sử dụng`);
  }

  const now = getCurrentIsoTimestamp();
  const updated: Ingredient = {
    ...mapIngredient(currentRow),
    name: nextName,
    unit: updates.unit !== undefined ? updates.unit.trim() || DEFAULT_UNIT : currentRow.unit,
    isActive: updates.isActive !== undefined ? updates.isActive : currentRow.is_active === 1,
    updatedAt: now,
    syncStatus: 'pending',
    version: currentRow.version + 1,
  };

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `UPDATE ingredients
       SET name = ?, unit = ?, is_active = ?, updated_at = ?, sync_status = 'pending', version = ?
       WHERE id = ? AND owner_uid = ?`,
      [
        updated.name,
        updated.unit,
        updated.isActive ? 1 : 0,
        updated.updatedAt,
        updated.version,
        updated.id,
        ownerUid,
      ]
    );
    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'ingredient',
      entityId: updated.id,
      operation: 'UPSERT',
      payload: updated,
    });
  });

  return updated;
}

export async function isIngredientUsedInTransactions(
  ownerUid: string,
  ingredientId: string,
  dbOverride?: SQLiteDatabase
): Promise<boolean> {
  const db = dbOverride ?? (await getDatabase());
  const itemRef = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) as cnt FROM proposal_items pi
     INNER JOIN proposals p ON p.id = pi.proposal_id
     WHERE pi.owner_uid = ? AND pi.ingredient_id = ? AND p.is_deleted = 0`,
    [ownerUid, ingredientId]
  );
  if ((itemRef?.cnt ?? 0) > 0) return true;

  const receiptRef = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) as cnt FROM receipts WHERE owner_uid = ? AND ingredient_id = ? AND is_deleted = 0',
    [ownerUid, ingredientId]
  );
  return (receiptRef?.cnt ?? 0) > 0;
}

export async function deleteIngredientLocal(
  ownerUid: string,
  ingredientId: string,
  dbOverride?: SQLiteDatabase
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  const used = await isIngredientUsedInTransactions(ownerUid, ingredientId, db);
  if (used) {
    throw new Error(
      'Nguyên liệu đã phát sinh trong phiếu đề xuất hoặc giao dịch nhập. Vui lòng chọn "Ngừng sử dụng" để bảo toàn dữ liệu lịch sử.'
    );
  }

  const currentRow = await db.getFirstAsync<IngredientRow>(
    'SELECT * FROM ingredients WHERE id = ? AND owner_uid = ? AND is_deleted = 0',
    [ingredientId, ownerUid]
  );
  if (!currentRow) {
    throw new Error('Không tìm thấy nguyên liệu');
  }

  const now = getCurrentIsoTimestamp();
  const nextVersion = currentRow.version + 1;

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `UPDATE ingredients
       SET is_deleted = 1, is_active = 0, updated_at = ?, sync_status = 'pending', version = ?
       WHERE id = ? AND owner_uid = ?`,
      [now, nextVersion, ingredientId, ownerUid]
    );
    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'ingredient',
      entityId: ingredientId,
      operation: 'DELETE',
      payload: { id: ingredientId, ownerUid, updatedAt: now, version: nextVersion },
    });
  });
}

// ---------------------------------------------------------------------------
// Proposals & Items Repository
// ---------------------------------------------------------------------------

export interface CreateOrUpdateProposalItemInput {
  id?: string;
  ingredientId: string;
  ingredientNameSnapshot: string;
  unitSnapshot: string;
  proposedQuantity: number;
  notes?: string;
}

export async function listProposalsWithSummaryLocal(
  ownerUid: string,
  dbOverride?: SQLiteDatabase
): Promise<ProposalWithSummary[]> {
  const db = dbOverride ?? (await getDatabase());
  const proposalRows = await db.getAllAsync<ProposalRow>(
    'SELECT * FROM proposals WHERE owner_uid = ? AND is_deleted = 0 ORDER BY start_date DESC, created_at DESC',
    [ownerUid]
  );

  if (proposalRows.length === 0) {
    return [];
  }

  const itemRows = await db.getAllAsync<ProposalItemRow>(
    'SELECT * FROM proposal_items WHERE owner_uid = ? ORDER BY sort_order ASC',
    [ownerUid]
  );
  const receiptRows = await db.getAllAsync<ReceiptRow>(
    'SELECT * FROM receipts WHERE owner_uid = ? AND is_deleted = 0 ORDER BY receipt_date ASC, created_at ASC',
    [ownerUid]
  );

  const itemsByProposal = new Map<string, ProposalItem[]>();
  for (const row of itemRows) {
    const mapped = mapProposalItem(row);
    const arr = itemsByProposal.get(mapped.proposalId) ?? [];
    arr.push(mapped);
    itemsByProposal.set(mapped.proposalId, arr);
  }

  const receiptsByProposal = new Map<string, Receipt[]>();
  for (const row of receiptRows) {
    const mapped = mapReceipt(row);
    const arr = receiptsByProposal.get(mapped.proposalId) ?? [];
    arr.push(mapped);
    receiptsByProposal.set(mapped.proposalId, arr);
  }

  return proposalRows.map((pRow) => {
    const proposal = mapProposal(pRow);
    const items = itemsByProposal.get(proposal.id) ?? [];
    const receipts = receiptsByProposal.get(proposal.id) ?? [];

    const receiptsByIng = groupReceiptsForProposalItems(items, receipts);

    let totalProposed = 0;
    let totalReceived = 0;
    let totalShortage = 0;
    let totalSurplus = 0;

    const itemStats = items.map((item) => {
      const ingTotal = calculateTotalReceived(receiptsByIng.get(item.ingredientId) ?? []);
      totalProposed += item.proposedQuantity;
      totalReceived += ingTotal;
      if (ingTotal < item.proposedQuantity) {
        totalShortage += item.proposedQuantity - ingTotal;
      } else if (ingTotal > item.proposedQuantity) {
        totalSurplus += ingTotal - item.proposedQuantity;
      }
      return { proposedQuantity: item.proposedQuantity, totalReceived: ingTotal };
    });

    const computedStatus = calculateProposalStatus(itemStats);

    return {
      ...proposal,
      status: computedStatus,
      items,
      receipts,
      computedStatus,
      totalProposed: roundQuantity(totalProposed),
      totalReceived: roundQuantity(totalReceived),
      totalShortage: roundQuantity(totalShortage),
      totalSurplus: roundQuantity(totalSurplus),
    };
  });
}

export async function getProposalDetailLocal(
  ownerUid: string,
  proposalId: string,
  dbOverride?: SQLiteDatabase
): Promise<ProposalWithSummary | null> {
  const db = dbOverride ?? (await getDatabase());
  const pRow = await db.getFirstAsync<ProposalRow>(
    'SELECT * FROM proposals WHERE id = ? AND owner_uid = ? AND is_deleted = 0',
    [proposalId, ownerUid]
  );
  if (!pRow) return null;

  const itemRows = await db.getAllAsync<ProposalItemRow>(
    'SELECT * FROM proposal_items WHERE proposal_id = ? AND owner_uid = ? ORDER BY sort_order ASC',
    [proposalId, ownerUid]
  );
  const receiptRows = await db.getAllAsync<ReceiptRow>(
    'SELECT * FROM receipts WHERE proposal_id = ? AND owner_uid = ? AND is_deleted = 0 ORDER BY receipt_date ASC, created_at ASC',
    [proposalId, ownerUid]
  );

  const proposal = mapProposal(pRow);
  const items = itemRows.map(mapProposalItem);
  const receipts = receiptRows.map(mapReceipt);
  const receiptsByIng = groupReceiptsForProposalItems(items, receipts);

  let totalProposed = 0;
  let totalReceived = 0;
  let totalShortage = 0;
  let totalSurplus = 0;

  const itemStats = items.map((item) => {
    const ingTotal = calculateTotalReceived(receiptsByIng.get(item.ingredientId) ?? []);
    totalProposed += item.proposedQuantity;
    totalReceived += ingTotal;
    if (ingTotal < item.proposedQuantity) {
      totalShortage += item.proposedQuantity - ingTotal;
    } else if (ingTotal > item.proposedQuantity) {
      totalSurplus += ingTotal - item.proposedQuantity;
    }
    return { proposedQuantity: item.proposedQuantity, totalReceived: ingTotal };
  });

  const computedStatus = calculateProposalStatus(itemStats);

  return {
    ...proposal,
    status: computedStatus,
    items,
    receipts,
    computedStatus,
    totalProposed: roundQuantity(totalProposed),
    totalReceived: roundQuantity(totalReceived),
    totalShortage: roundQuantity(totalShortage),
    totalSurplus: roundQuantity(totalSurplus),
  };
}

export async function createProposalLocal(
  ownerUid: string,
  input: {
    code: string;
    title: string;
    startDate: string;
    endDate: string;
    notes?: string;
    createdByName: string;
    items: CreateOrUpdateProposalItemInput[];
  },
  dbOverride?: SQLiteDatabase
): Promise<ProposalWithSummary> {
  if (input.items.length === 0) {
    throw new Error('Phiếu đề xuất phải có ít nhất 1 nguyên liệu');
  }
  const db = dbOverride ?? (await getDatabase());
  const now = getCurrentIsoTimestamp();
  const proposalId = generateId();

  const proposal: Proposal = {
    id: proposalId,
    ownerUid,
    code: input.code.trim(),
    title: input.title.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    notes: (input.notes ?? '').trim(),
    createdByUid: ownerUid,
    createdByName: input.createdByName,
    status: 'in_progress',
    sharedWithUids: [],
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    version: 1,
  };

  const items: ProposalItem[] = input.items.map((item, idx) => ({
    id: item.id ?? generateId(),
    proposalId,
    ownerUid,
    ingredientId: item.ingredientId,
    ingredientNameSnapshot: item.ingredientNameSnapshot,
    unitSnapshot: item.unitSnapshot || DEFAULT_UNIT,
    proposedQuantity: roundQuantity(item.proposedQuantity),
    notes: (item.notes ?? '').trim(),
    sortOrder: idx,
    createdAt: now,
    updatedAt: now,
  }));

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO proposals (
        id, owner_uid, code, title, start_date, end_date, notes,
        created_by_uid, created_by_name, status, shared_with_json, is_deleted,
        created_at, updated_at, sync_status, version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '[]', 0, ?, ?, 'pending', 1)`,
      [
        proposal.id,
        proposal.ownerUid,
        proposal.code,
        proposal.title,
        proposal.startDate,
        proposal.endDate,
        proposal.notes,
        proposal.createdByUid,
        proposal.createdByName,
        proposal.status,
        proposal.createdAt,
        proposal.updatedAt,
      ]
    );

    for (const item of items) {
      await txn.runAsync(
        `INSERT INTO proposal_items (
          id, proposal_id, owner_uid, ingredient_id, ingredient_name_snapshot,
          unit_snapshot, proposed_quantity, notes, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.proposalId,
          item.ownerUid,
          item.ingredientId,
          item.ingredientNameSnapshot,
          item.unitSnapshot,
          item.proposedQuantity,
          item.notes,
          item.sortOrder,
          item.createdAt,
          item.updatedAt,
        ]
      );
    }

    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'proposal',
      entityId: proposal.id,
      operation: 'UPSERT',
      payload: { proposal, items },
    });
  });

  const totalProposed = roundQuantity(
    items.reduce((acc, item) => acc + item.proposedQuantity, 0)
  );

  return {
    ...proposal,
    items,
    receipts: [],
    computedStatus: 'in_progress',
    totalProposed,
    totalReceived: 0,
    totalShortage: totalProposed,
    totalSurplus: 0,
  };
}

export async function updateProposalLocal(
  ownerUid: string,
  proposalId: string,
  input: {
    code: string;
    title: string;
    startDate: string;
    endDate: string;
    notes?: string;
    items: CreateOrUpdateProposalItemInput[];
  },
  dbOverride?: SQLiteDatabase
): Promise<ProposalWithSummary> {
  if (input.items.length === 0) {
    throw new Error('Phiếu đề xuất phải có ít nhất 1 nguyên liệu');
  }
  const db = dbOverride ?? (await getDatabase());
  const existing = await db.getFirstAsync<ProposalRow>(
    'SELECT * FROM proposals WHERE id = ? AND owner_uid = ? AND is_deleted = 0',
    [proposalId, ownerUid]
  );
  if (!existing) {
    throw new Error('Không tìm thấy phiếu đề xuất');
  }

  const now = getCurrentIsoTimestamp();
  const nextVersion = existing.version + 1;

  const items: ProposalItem[] = input.items.map((item, idx) => ({
    id: item.id ?? generateId(),
    proposalId,
    ownerUid,
    ingredientId: item.ingredientId,
    ingredientNameSnapshot: item.ingredientNameSnapshot,
    unitSnapshot: item.unitSnapshot || DEFAULT_UNIT,
    proposedQuantity: roundQuantity(item.proposedQuantity),
    notes: (item.notes ?? '').trim(),
    sortOrder: idx,
    createdAt: existing.created_at,
    updatedAt: now,
  }));

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `UPDATE proposals
       SET code = ?, title = ?, start_date = ?, end_date = ?, notes = ?,
           updated_at = ?, sync_status = 'pending', version = ?
       WHERE id = ? AND owner_uid = ?`,
      [
        input.code.trim(),
        input.title.trim(),
        input.startDate,
        input.endDate,
        (input.notes ?? '').trim(),
        now,
        nextVersion,
        proposalId,
        ownerUid,
      ]
    );

    await txn.runAsync(
      'DELETE FROM proposal_items WHERE proposal_id = ? AND owner_uid = ?',
      [proposalId, ownerUid]
    );

    for (const item of items) {
      await txn.runAsync(
        `INSERT INTO proposal_items (
          id, proposal_id, owner_uid, ingredient_id, ingredient_name_snapshot,
          unit_snapshot, proposed_quantity, notes, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          item.id,
          item.proposalId,
          item.ownerUid,
          item.ingredientId,
          item.ingredientNameSnapshot,
          item.unitSnapshot,
          item.proposedQuantity,
          item.notes,
          item.sortOrder,
          item.createdAt,
          item.updatedAt,
        ]
      );
    }

    const nextStatus = await recomputeAndPersistProposalStatus(txn, ownerUid, proposalId);
    const updatedProposalRow = await txn.getFirstAsync<ProposalRow>(
      'SELECT * FROM proposals WHERE id = ? AND owner_uid = ?',
      [proposalId, ownerUid]
    );
    if (!updatedProposalRow) {
      throw new Error('Lỗi cập nhật phiếu đề xuất');
    }

    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'proposal',
      entityId: proposalId,
      operation: 'UPSERT',
      payload: {
        proposal: { ...mapProposal(updatedProposalRow), status: nextStatus },
        items,
      },
    });
  });

  const detail = await getProposalDetailLocal(ownerUid, proposalId, db);
  if (!detail) {
    throw new Error('Không tìm thấy phiếu sau khi cập nhật');
  }
  return detail;
}

export async function deleteProposalLocal(
  ownerUid: string,
  proposalId: string,
  dbOverride?: SQLiteDatabase
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  const existing = await db.getFirstAsync<ProposalRow>(
    'SELECT * FROM proposals WHERE id = ? AND owner_uid = ? AND is_deleted = 0',
    [proposalId, ownerUid]
  );
  if (!existing) {
    throw new Error('Không tìm thấy phiếu đề xuất');
  }

  const now = getCurrentIsoTimestamp();
  const nextVersion = existing.version + 1;

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `UPDATE proposals SET is_deleted = 1, updated_at = ?, sync_status = 'pending', version = ?
       WHERE id = ? AND owner_uid = ?`,
      [now, nextVersion, proposalId, ownerUid]
    );
    await txn.runAsync(
      `UPDATE receipts SET is_deleted = 1, updated_at = ?, sync_status = 'pending', version = version + 1
       WHERE proposal_id = ? AND owner_uid = ? AND is_deleted = 0`,
      [now, proposalId, ownerUid]
    );
    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'proposal',
      entityId: proposalId,
      operation: 'DELETE',
      payload: { id: proposalId, ownerUid, updatedAt: now, version: nextVersion },
    });
  });
}

// ---------------------------------------------------------------------------
// Receipts Repository
// ---------------------------------------------------------------------------

export async function listReceiptsLocal(
  ownerUid: string,
  options?: {
    proposalId?: string;
    ingredientId?: string;
    startDate?: string;
    endDate?: string;
  },
  dbOverride?: SQLiteDatabase
): Promise<Receipt[]> {
  const db = dbOverride ?? (await getDatabase());
  const clauses = ['owner_uid = ?', 'is_deleted = 0'];
  const params: string[] = [ownerUid];

  if (options?.proposalId) {
    clauses.push('proposal_id = ?');
    params.push(options.proposalId);
  }
  if (options?.ingredientId) {
    clauses.push('ingredient_id = ?');
    params.push(options.ingredientId);
  }
  if (options?.startDate) {
    clauses.push('receipt_date >= ?');
    params.push(options.startDate);
  }
  if (options?.endDate) {
    clauses.push('receipt_date <= ?');
    params.push(options.endDate);
  }

  const rows = await db.getAllAsync<ReceiptRow>(
    `SELECT * FROM receipts WHERE ${clauses.join(' AND ')} ORDER BY receipt_date DESC, created_at DESC`,
    params
  );
  return rows.map(mapReceipt);
}

export async function createReceiptLocal(
  ownerUid: string,
  input: {
    proposalId: string;
    ingredientId: string;
    ingredientNameSnapshot: string;
    unitSnapshot: string;
    receiptDate: string;
    quantity: number;
    notes?: string;
    createdByName: string;
  },
  dbOverride?: SQLiteDatabase
): Promise<Receipt> {
  const db = dbOverride ?? (await getDatabase());
  const now = getCurrentIsoTimestamp();
  const receipt: Receipt = {
    id: generateId(),
    proposalId: input.proposalId,
    ownerUid,
    ingredientId: input.ingredientId,
    ingredientNameSnapshot: input.ingredientNameSnapshot,
    unitSnapshot: input.unitSnapshot || DEFAULT_UNIT,
    receiptDate: input.receiptDate,
    receivedAt: now,
    quantity: roundQuantity(input.quantity),
    notes: (input.notes ?? '').trim(),
    createdByUid: ownerUid,
    createdByName: input.createdByName,
    updatedByUid: ownerUid,
    isDeleted: false,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'pending',
    version: 1,
  };

  if (receipt.quantity <= 0) {
    throw new Error('Số lượng nhập phải lớn hơn 0');
  }

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `INSERT INTO receipts (
        id, proposal_id, owner_uid, ingredient_id, ingredient_name_snapshot,
        unit_snapshot, receipt_date, received_at, quantity, notes,
        created_by_uid, created_by_name, updated_by_uid, is_deleted,
        created_at, updated_at, sync_status, version
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, 'pending', 1)`,
      [
        receipt.id,
        receipt.proposalId,
        receipt.ownerUid,
        receipt.ingredientId,
        receipt.ingredientNameSnapshot,
        receipt.unitSnapshot,
        receipt.receiptDate,
        receipt.receivedAt,
        receipt.quantity,
        receipt.notes,
        receipt.createdByUid,
        receipt.createdByName,
        receipt.updatedByUid,
        receipt.createdAt,
        receipt.updatedAt,
      ]
    );

    await recomputeAndPersistProposalStatus(txn, ownerUid, receipt.proposalId);

    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'receipt',
      entityId: receipt.id,
      parentId: receipt.proposalId,
      operation: 'UPSERT',
      payload: receipt,
    });
  });

  return receipt;
}

export async function updateReceiptLocal(
  ownerUid: string,
  receiptId: string,
  updates: {
    ingredientId?: string;
    ingredientNameSnapshot?: string;
    unitSnapshot?: string;
    receiptDate?: string;
    quantity?: number;
    notes?: string;
  },
  dbOverride?: SQLiteDatabase
): Promise<Receipt> {
  const db = dbOverride ?? (await getDatabase());
  const existingRow = await db.getFirstAsync<ReceiptRow>(
    'SELECT * FROM receipts WHERE id = ? AND owner_uid = ? AND is_deleted = 0',
    [receiptId, ownerUid]
  );
  if (!existingRow) {
    throw new Error('Không tìm thấy giao dịch nhập');
  }

  const nextQty =
    updates.quantity !== undefined ? roundQuantity(updates.quantity) : existingRow.quantity;
  if (nextQty <= 0) {
    throw new Error('Số lượng nhập phải lớn hơn 0');
  }

  const now = getCurrentIsoTimestamp();
  const updated: Receipt = {
    ...mapReceipt(existingRow),
    ingredientId: updates.ingredientId ?? existingRow.ingredient_id,
    ingredientNameSnapshot:
      updates.ingredientNameSnapshot ?? existingRow.ingredient_name_snapshot,
    unitSnapshot: updates.unitSnapshot ?? existingRow.unit_snapshot,
    receiptDate: updates.receiptDate ?? existingRow.receipt_date,
    quantity: nextQty,
    notes: updates.notes !== undefined ? updates.notes.trim() : existingRow.notes,
    updatedByUid: ownerUid,
    updatedAt: now,
    syncStatus: 'pending',
    version: existingRow.version + 1,
  };

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `UPDATE receipts
       SET ingredient_id = ?, ingredient_name_snapshot = ?, unit_snapshot = ?,
           receipt_date = ?, quantity = ?, notes = ?, updated_by_uid = ?,
           updated_at = ?, sync_status = 'pending', version = ?
       WHERE id = ? AND owner_uid = ?`,
      [
        updated.ingredientId,
        updated.ingredientNameSnapshot,
        updated.unitSnapshot,
        updated.receiptDate,
        updated.quantity,
        updated.notes,
        updated.updatedByUid,
        updated.updatedAt,
        updated.version,
        updated.id,
        ownerUid,
      ]
    );

    await recomputeAndPersistProposalStatus(txn, ownerUid, updated.proposalId);

    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'receipt',
      entityId: updated.id,
      parentId: updated.proposalId,
      operation: 'UPSERT',
      payload: updated,
    });
  });

  return updated;
}

export async function deleteReceiptLocal(
  ownerUid: string,
  receiptId: string,
  dbOverride?: SQLiteDatabase
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  const existingRow = await db.getFirstAsync<ReceiptRow>(
    'SELECT * FROM receipts WHERE id = ? AND owner_uid = ? AND is_deleted = 0',
    [receiptId, ownerUid]
  );
  if (!existingRow) {
    throw new Error('Không tìm thấy giao dịch nhập');
  }

  const now = getCurrentIsoTimestamp();
  const nextVersion = existingRow.version + 1;

  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync(
      `UPDATE receipts
       SET is_deleted = 1, updated_by_uid = ?, updated_at = ?, sync_status = 'pending', version = ?
       WHERE id = ? AND owner_uid = ?`,
      [ownerUid, now, nextVersion, receiptId, ownerUid]
    );

    await recomputeAndPersistProposalStatus(txn, ownerUid, existingRow.proposal_id);

    await enqueueSyncOperation(txn, {
      ownerUid,
      entityType: 'receipt',
      entityId: receiptId,
      parentId: existingRow.proposal_id,
      operation: 'DELETE',
      payload: {
        id: receiptId,
        proposalId: existingRow.proposal_id,
        ownerUid,
        updatedAt: now,
        version: nextVersion,
      },
    });
  });
}

// ---------------------------------------------------------------------------
// Sync Queue & Remote Merge Helpers
// ---------------------------------------------------------------------------

export async function listSyncQueueLocal(
  ownerUid: string,
  statuses?: SyncStatus[],
  dbOverride?: SQLiteDatabase
): Promise<SyncQueueItem[]> {
  const db = dbOverride ?? (await getDatabase());
  if (statuses && statuses.length > 0) {
    const placeholders = statuses.map(() => '?').join(', ');
    const rows = await db.getAllAsync<SyncQueueRow>(
      `SELECT * FROM sync_queue WHERE owner_uid = ? AND status IN (${placeholders}) ORDER BY created_at ASC`,
      [ownerUid, ...statuses]
    );
    return rows.map(mapSyncQueue);
  }
  const rows = await db.getAllAsync<SyncQueueRow>(
    'SELECT * FROM sync_queue WHERE owner_uid = ? ORDER BY updated_at DESC LIMIT 100',
    [ownerUid]
  );
  return rows.map(mapSyncQueue);
}

export async function getSyncCountsLocal(
  ownerUid: string,
  dbOverride?: SQLiteDatabase
): Promise<{ pending: number; failed: number; synced: number; lastSyncedAt: string | null }> {
  const db = dbOverride ?? (await getDatabase());
  const counts = await db.getAllAsync<{ status: SyncStatus; cnt: number }>(
    'SELECT status, COUNT(*) as cnt FROM sync_queue WHERE owner_uid = ? GROUP BY status',
    [ownerUid]
  );
  const meta = await db.getFirstAsync<{ last_synced_at: string | null }>(
    'SELECT last_synced_at FROM sync_metadata WHERE owner_uid = ?',
    [ownerUid]
  );

  const summary = {
    pending: 0,
    failed: 0,
    synced: 0,
    lastSyncedAt: meta?.last_synced_at ?? null,
  };
  for (const row of counts) {
    summary[row.status] = row.cnt;
  }
  return summary;
}

export async function markSyncQueueItemResult(
  ownerUid: string,
  queueItem: SyncQueueItem,
  result: { ok: true } | { ok: false; error: string },
  dbOverride?: SQLiteDatabase
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  const now = getCurrentIsoTimestamp();

  await db.withExclusiveTransactionAsync(async (txn) => {
    if (result.ok) {
      await txn.runAsync(
        `UPDATE sync_queue SET status = 'synced', last_error = NULL, updated_at = ?, synced_at = ?
         WHERE id = ? AND owner_uid = ? AND updated_at = ?`,
        [now, now, queueItem.id, ownerUid, queueItem.updatedAt]
      );

      const stillPendingRow = await txn.getFirstAsync<{ cnt: number }>(
        `SELECT COUNT(*) as cnt FROM sync_queue
         WHERE owner_uid = ? AND entity_type = ? AND entity_id = ? AND status = 'pending'`,
        [ownerUid, queueItem.entityType, queueItem.entityId]
      );
      const hasNewerPending = (stillPendingRow?.cnt ?? 0) > 0;

      if (!hasNewerPending) {
        if (queueItem.entityType === 'ingredient') {
          await txn.runAsync(
            `UPDATE ingredients SET sync_status = 'synced' WHERE id = ? AND owner_uid = ?`,
            [queueItem.entityId, ownerUid]
          );
        } else if (queueItem.entityType === 'proposal') {
          await txn.runAsync(
            `UPDATE proposals SET sync_status = 'synced' WHERE id = ? AND owner_uid = ?`,
            [queueItem.entityId, ownerUid]
          );
        } else if (queueItem.entityType === 'receipt') {
          await txn.runAsync(
            `UPDATE receipts SET sync_status = 'synced' WHERE id = ? AND owner_uid = ?`,
            [queueItem.entityId, ownerUid]
          );
        }
      }

      await txn.runAsync(
        `INSERT INTO sync_metadata (owner_uid, last_synced_at) VALUES (?, ?)
         ON CONFLICT(owner_uid) DO UPDATE SET last_synced_at = excluded.last_synced_at`,
        [ownerUid, now]
      );
    } else {
      await txn.runAsync(
        `UPDATE sync_queue
         SET status = 'failed', retry_count = retry_count + 1, last_error = ?, updated_at = ?
         WHERE id = ? AND owner_uid = ?`,
        [result.error, now, queueItem.id, ownerUid]
      );

      if (queueItem.entityType === 'ingredient') {
        await txn.runAsync(
          `UPDATE ingredients SET sync_status = 'failed' WHERE id = ? AND owner_uid = ?`,
          [queueItem.entityId, ownerUid]
        );
      } else if (queueItem.entityType === 'proposal') {
        await txn.runAsync(
          `UPDATE proposals SET sync_status = 'failed' WHERE id = ? AND owner_uid = ?`,
          [queueItem.entityId, ownerUid]
        );
      } else if (queueItem.entityType === 'receipt') {
        await txn.runAsync(
          `UPDATE receipts SET sync_status = 'failed' WHERE id = ? AND owner_uid = ?`,
          [queueItem.entityId, ownerUid]
        );
      }
    }
  });
}

export async function retryFailedSyncItemsLocal(
  ownerUid: string,
  dbOverride?: SQLiteDatabase
): Promise<void> {
  const db = dbOverride ?? (await getDatabase());
  const now = getCurrentIsoTimestamp();
  await db.runAsync(
    `UPDATE sync_queue SET status = 'pending', updated_at = ? WHERE owner_uid = ? AND status = 'failed'`,
    [now, ownerUid]
  );
}

/**
 * Merges remote Firestore ingredients into SQLite without clobbering unsynced local mutations.
 * Returns true if any row was inserted or updated.
 */
export async function mergeRemoteIngredientsLocal(
  ownerUid: string,
  remoteIngredients: Ingredient[],
  dbOverride?: SQLiteDatabase
): Promise<boolean> {
  const db = dbOverride ?? (await getDatabase());
  let didChange = false;
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const remote of remoteIngredients) {
      if (remote.ownerUid !== ownerUid) continue;
      const local = await txn.getFirstAsync<{
        sync_status: SyncStatus;
        updated_at: string;
        version: number;
        is_deleted: number;
      }>(
        'SELECT sync_status, updated_at, version, is_deleted FROM ingredients WHERE id = ? AND owner_uid = ?',
        [remote.id, ownerUid]
      );
      if (local && local.sync_status !== 'synced') {
        continue;
      }
      if (
        local &&
        local.sync_status === 'synced' &&
        local.version === remote.version &&
        local.updated_at === remote.updatedAt &&
        (local.is_deleted === 1) === Boolean(remote.isDeleted)
      ) {
        continue;
      }
      await txn.runAsync(
        `INSERT INTO ingredients (id, owner_uid, name, unit, is_active, is_deleted, created_at, updated_at, sync_status, version)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           unit = excluded.unit,
           is_active = excluded.is_active,
           is_deleted = excluded.is_deleted,
           updated_at = excluded.updated_at,
           sync_status = 'synced',
           version = excluded.version`,
        [
          remote.id,
          remote.ownerUid,
          remote.name,
          remote.unit,
          remote.isActive ? 1 : 0,
          remote.isDeleted ? 1 : 0,
          remote.createdAt,
          remote.updatedAt,
          remote.version,
        ]
      );
      didChange = true;
    }
    if (didChange) {
      await deduplicateIngredientsInTxn(txn, ownerUid);
    }
  });
  return didChange;
}

/**
 * Merges remote Firestore proposal + items into SQLite without clobbering pending local edits.
 * Returns true if any proposal/item changed.
 */
export async function mergeRemoteProposalsLocal(
  ownerUid: string,
  remoteProposals: Array<{ proposal: Proposal; items: ProposalItem[] }>,
  dbOverride?: SQLiteDatabase
): Promise<boolean> {
  const db = dbOverride ?? (await getDatabase());
  let didChange = false;
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const { proposal, items } of remoteProposals) {
      if (proposal.ownerUid !== ownerUid) continue;
      const local = await txn.getFirstAsync<{
        sync_status: SyncStatus;
        updated_at: string;
        version: number;
        status: ProposalStatus;
        is_deleted: number;
      }>(
        'SELECT sync_status, updated_at, version, status, is_deleted FROM proposals WHERE id = ? AND owner_uid = ?',
        [proposal.id, ownerUid]
      );
      if (local && local.sync_status !== 'synced') {
        continue;
      }
      if (
        local &&
        local.sync_status === 'synced' &&
        local.version === proposal.version &&
        local.updated_at === proposal.updatedAt &&
        local.status === proposal.status &&
        (local.is_deleted === 1) === Boolean(proposal.isDeleted)
      ) {
        const localItemCount = await txn.getFirstAsync<{ cnt: number }>(
          'SELECT COUNT(*) as cnt FROM proposal_items WHERE proposal_id = ? AND owner_uid = ?',
          [proposal.id, ownerUid]
        );
        if ((localItemCount?.cnt ?? 0) === items.length) {
          continue;
        }
      }

      await txn.runAsync(
        `INSERT INTO proposals (
          id, owner_uid, code, title, start_date, end_date, notes,
          created_by_uid, created_by_name, status, shared_with_json, is_deleted,
          created_at, updated_at, sync_status, version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)
        ON CONFLICT(id) DO UPDATE SET
          code = excluded.code,
          title = excluded.title,
          start_date = excluded.start_date,
          end_date = excluded.end_date,
          notes = excluded.notes,
          status = excluded.status,
          shared_with_json = excluded.shared_with_json,
          is_deleted = excluded.is_deleted,
          updated_at = excluded.updated_at,
          sync_status = 'synced',
          version = excluded.version`,
        [
          proposal.id,
          proposal.ownerUid,
          proposal.code,
          proposal.title,
          proposal.startDate,
          proposal.endDate,
          proposal.notes,
          proposal.createdByUid,
          proposal.createdByName,
          proposal.status,
          JSON.stringify(proposal.sharedWithUids ?? []),
          proposal.isDeleted ? 1 : 0,
          proposal.createdAt,
          proposal.updatedAt,
          proposal.version,
        ]
      );

      await txn.runAsync(
        'DELETE FROM proposal_items WHERE proposal_id = ? AND owner_uid = ?',
        [proposal.id, ownerUid]
      );
      for (const item of items) {
        await txn.runAsync(
          `INSERT INTO proposal_items (
            id, proposal_id, owner_uid, ingredient_id, ingredient_name_snapshot,
            unit_snapshot, proposed_quantity, notes, sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            item.id,
            item.proposalId,
            ownerUid,
            item.ingredientId,
            item.ingredientNameSnapshot,
            item.unitSnapshot,
            roundQuantity(item.proposedQuantity),
            item.notes,
            item.sortOrder,
            item.createdAt,
            item.updatedAt,
          ]
        );
      }
      await recomputeAndPersistProposalStatus(txn, ownerUid, proposal.id);
      didChange = true;
    }
  });
  return didChange;
}

/**
 * Merges remote Firestore receipts into SQLite without clobbering pending local edits.
 * Returns true if any receipt was inserted or updated.
 */
export async function mergeRemoteReceiptsLocal(
  ownerUid: string,
  proposalId: string,
  remoteReceipts: Receipt[],
  dbOverride?: SQLiteDatabase
): Promise<boolean> {
  const db = dbOverride ?? (await getDatabase());
  let didChange = false;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const proposalExists = await txn.getFirstAsync<{ id: string }>(
      'SELECT id FROM proposals WHERE id = ? AND owner_uid = ?',
      [proposalId, ownerUid]
    );
    if (!proposalExists) return;

    for (const r of remoteReceipts) {
      const resolvedOwner = r.ownerUid || ownerUid;
      if (resolvedOwner !== ownerUid) continue;
      const resolvedProposalId = r.proposalId || proposalId;
      const safeCreatedAt = r.createdAt || getCurrentIsoTimestamp();
      const safeUpdatedAt = r.updatedAt || safeCreatedAt;
      const safeReceivedAt = r.receivedAt || safeCreatedAt;
      const safeVersion = Number.isFinite(r.version) ? r.version : 1;
      const safeCreatedByUid = r.createdByUid || ownerUid;
      const safeUpdatedByUid = r.updatedByUid || safeCreatedByUid;
      const safeCreatedByName = r.createdByName || 'Người dùng';
      const safeNotes = r.notes ?? '';
      const safeUnit = r.unitSnapshot || DEFAULT_UNIT;
      const safeIsDeleted = Boolean(r.isDeleted);

      const local = await txn.getFirstAsync<{
        sync_status: SyncStatus;
        updated_at: string;
        version: number;
        is_deleted: number;
      }>(
        'SELECT sync_status, updated_at, version, is_deleted FROM receipts WHERE id = ? AND owner_uid = ?',
        [r.id, ownerUid]
      );
      if (local && local.sync_status !== 'synced') {
        continue;
      }
      if (
        local &&
        local.sync_status === 'synced' &&
        local.version === safeVersion &&
        local.updated_at === safeUpdatedAt &&
        (local.is_deleted === 1) === safeIsDeleted
      ) {
        continue;
      }

      await txn.runAsync(
        `INSERT INTO receipts (
          id, proposal_id, owner_uid, ingredient_id, ingredient_name_snapshot,
          unit_snapshot, receipt_date, received_at, quantity, notes,
          created_by_uid, created_by_name, updated_by_uid, is_deleted,
          created_at, updated_at, sync_status, version
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'synced', ?)
        ON CONFLICT(id) DO UPDATE SET
          ingredient_id = excluded.ingredient_id,
          ingredient_name_snapshot = excluded.ingredient_name_snapshot,
          unit_snapshot = excluded.unit_snapshot,
          receipt_date = excluded.receipt_date,
          received_at = excluded.received_at,
          quantity = excluded.quantity,
          notes = excluded.notes,
          updated_by_uid = excluded.updated_by_uid,
          is_deleted = excluded.is_deleted,
          updated_at = excluded.updated_at,
          sync_status = 'synced',
          version = excluded.version`,
        [
          r.id,
          resolvedProposalId,
          ownerUid,
          r.ingredientId,
          r.ingredientNameSnapshot,
          safeUnit,
          r.receiptDate,
          safeReceivedAt,
          roundQuantity(r.quantity),
          safeNotes,
          safeCreatedByUid,
          safeCreatedByName,
          safeUpdatedByUid,
          safeIsDeleted ? 1 : 0,
          safeCreatedAt,
          safeUpdatedAt,
          safeVersion,
        ]
      );
      didChange = true;
    }

    if (didChange) {
      await recomputeAndPersistProposalStatus(txn, ownerUid, proposalId);
    }
  });
  return didChange;
}
