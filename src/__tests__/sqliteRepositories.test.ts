import type { SQLiteDatabase } from 'expo-sqlite';
import { DEFAULT_INGREDIENTS } from '@/constants';
import {
  createIngredientLocal,
  createProposalLocal,
  createReceiptLocal,
  deduplicateIngredientsLocal,
  deleteIngredientLocal,
  deleteReceiptLocal,
  getProposalDetailLocal,
  getSyncCountsLocal,
  listIngredientsLocal,
  listProposalsWithSummaryLocal,
  listSyncQueueLocal,
  markSyncQueueItemResult,
  mergeRemoteIngredientsLocal,
  mergeRemoteReceiptsLocal,
  seedDefaultIngredientsLocal,
  updateIngredientLocal,
  updateReceiptLocal,
} from '@/database/sqlite/repositories';
import { buildTrackingMatrix } from '@/models/calculations';
import { createInMemoryTestDatabase } from './helpers/inMemorySqliteAdapter';

describe('SQLite Local Persistence, History Preservation, UID Isolation & Sync Queue', () => {
  let db: SQLiteDatabase;
  let closeDb: () => void;

  beforeEach(async () => {
    const setup = await createInMemoryTestDatabase();
    db = setup.db;
    closeDb = setup.close;
  });

  afterEach(() => {
    closeDb();
  });

  it('seeds 7 default ingredients, adds new ingredient, and isolates users by UID', async () => {
    const uidA = 'user-uid-a';
    const uidB = 'user-uid-b';

    const seededA = await seedDefaultIngredientsLocal(uidA, db);
    expect(seededA.map((i) => i.name)).toHaveLength(DEFAULT_INGREDIENTS.length);
    expect(seededA.find((i) => i.name === 'Men')?.unit).toBe('Bịch');
    expect(seededA.find((i) => i.name === 'Rỉ mật đường')?.unit).toBe('Canl');
    expect(seededA.find((i) => i.name === 'Bắp')?.unit).toBe('Kg');

    // User B has isolated empty space before seeding
    const listBEmpty = await listIngredientsLocal(uidB, undefined, db);
    expect(listBEmpty).toHaveLength(0);

    // Add new ingredient (Test 3)
    const custom = await createIngredientLocal(uidA, { name: 'Khoáng Premix', unit: 'Kg' }, db);
    expect(custom.name).toBe('Khoáng Premix');

    // Duplicate name rejected (Vietnamese case, spaces, and NFC/NFD normalization)
    await expect(
      createIngredientLocal(uidA, { name: 'khoáng premix', unit: 'Kg' }, db)
    ).rejects.toThrow();
    await expect(
      createIngredientLocal(uidA, { name: '  nành ', unit: 'Kg' }, db)
    ).rejects.toThrow();
    await expect(
      createIngredientLocal(uidA, { name: 'Na\u0300nh', unit: 'Kg' }, db)
    ).rejects.toThrow();
    await expect(
      createIngredientLocal(uidA, { name: 'Bột   cá', unit: 'Kg' }, db)
    ).rejects.toThrow();

    // Remote merge with duplicate "Nành" from another device auto-deduplicates cleanly
    await mergeRemoteIngredientsLocal(
      uidA,
      [
        {
          id: 'remote-dup-nanh',
          ownerUid: uidA,
          name: 'Nành',
          unit: 'Kg',
          isActive: true,
          isDeleted: false,
          createdAt: '2026-11-28T01:00:00.000Z',
          updatedAt: '2026-11-28T01:00:00.000Z',
          syncStatus: 'synced',
          version: 1,
        },
      ],
      db
    );
    await deduplicateIngredientsLocal(uidA, db);
    const listA = await listIngredientsLocal(uidA, undefined, db);
    expect(listA.filter((i) => i.name === 'Nành')).toHaveLength(1);

    // User A sees 8 unique ingredients; User B still sees 0
    expect(listA).toHaveLength(8);
    expect(await listIngredientsLocal(uidB, undefined, db)).toHaveLength(0);
  });

  it('supports 7-ingredient and 2-ingredient proposals, receipts CRUD, and status recalculation (Tests 1, 2, 4-10)', async () => {
    const uid = 'uid-tester';
    const ingredients = await seedDefaultIngredientsLocal(uid, db);

    // Proposal with 7 ingredients (Test 1)
    const p7 = await createProposalLocal(
      uid,
      {
        code: 'DX-7-ITEMS',
        title: 'Phiếu đủ 7 nguyên liệu',
        startDate: '2026-11-01',
        endDate: '2026-11-15',
        createdByName: 'Tester',
        items: ingredients.map((ing) => ({
          ingredientId: ing.id,
          ingredientNameSnapshot: ing.name,
          unitSnapshot: ing.unit,
          proposedQuantity: 100,
        })),
      },
      db
    );
    expect(p7.items).toHaveLength(7);

    // Proposal with only 2 ingredients (Test 2)
    const bap = ingredients.find((i) => i.name === 'Bắp')!;
    const nanh = ingredients.find((i) => i.name === 'Nành')!;
    const p2 = await createProposalLocal(
      uid,
      {
        code: 'DX-2-ITEMS',
        title: 'Phiếu 2 nguyên liệu',
        startDate: '2026-11-04',
        endDate: '2026-11-11',
        createdByName: 'Tester',
        items: [
          {
            ingredientId: bap.id,
            ingredientNameSnapshot: bap.name,
            unitSnapshot: bap.unit,
            proposedQuantity: 500,
          },
          {
            ingredientId: nanh.id,
            ingredientNameSnapshot: nanh.name,
            unitSnapshot: nanh.unit,
            proposedQuantity: 200,
          },
        ],
      },
      db
    );
    expect(p2.items).toHaveLength(2);
    expect(p2.computedStatus).toBe('in_progress');

    // Multiple ingredients on same date + same ingredient multiple times same day (Tests 4 & 5)
    const r1 = await createReceiptLocal(
      uid,
      {
        proposalId: p2.id,
        ingredientId: bap.id,
        ingredientNameSnapshot: bap.name,
        unitSnapshot: bap.unit,
        receiptDate: '2026-11-04',
        quantity: 200,
        createdByName: 'Tester',
      },
      db
    );
    const r2 = await createReceiptLocal(
      uid,
      {
        proposalId: p2.id,
        ingredientId: bap.id,
        ingredientNameSnapshot: bap.name,
        unitSnapshot: bap.unit,
        receiptDate: '2026-11-04',
        quantity: 300,
        createdByName: 'Tester',
      },
      db
    );
    const r3 = await createReceiptLocal(
      uid,
      {
        proposalId: p2.id,
        ingredientId: nanh.id,
        ingredientNameSnapshot: nanh.name,
        unitSnapshot: nanh.unit,
        receiptDate: '2026-11-04',
        quantity: 250.5, // Surplus (Test 8)
        createdByName: 'Tester',
      },
      db
    );

    let detail = (await getProposalDetailLocal(uid, p2.id, db))!;
    expect(detail.receipts).toHaveLength(3); // Never overwrites old records
    expect(detail.computedStatus).toBe('completed'); // 500 == 500 and 250.5 > 200

    const matrix = buildTrackingMatrix(detail, detail.items, detail.receipts);
    expect(matrix.dateColumns).toEqual(['2026-11-04']);
    expect(matrix.rows[0].dailyTotals['2026-11-04']).toBe(500);
    expect(matrix.rows[0].statusNote).toBe('Đủ');
    expect(matrix.rows[1].statusNote).toBe('Dư 50,5 Kg');

    // Edit receipt r2 down to 100 -> total Bắp = 300 < 500 -> Shortage & status reverts to in_progress (Tests 7, 9)
    await updateReceiptLocal(uid, r2.id, { quantity: 100 }, db);
    detail = (await getProposalDetailLocal(uid, p2.id, db))!;
    expect(detail.computedStatus).toBe('in_progress');
    expect(buildTrackingMatrix(detail, detail.items, detail.receipts).rows[0].statusNote).toBe(
      'Thiếu 200 Kg'
    );

    // Delete r3 -> Nành reverts to 0 / Thiếu 200 Kg (Test 10)
    await deleteReceiptLocal(uid, r3.id, db);
    detail = (await getProposalDetailLocal(uid, p2.id, db))!;
    expect(detail.receipts).toHaveLength(2);
    expect(buildTrackingMatrix(detail, detail.items, detail.receipts).rows[1].statusNote).toBe(
      'Thiếu 200 Kg'
    );

    void r1;
  });

  it('prevents deleting used ingredients and preserves historical snapshots when renamed/deactivated (Test 11)', async () => {
    const uid = 'uid-history';
    const ingredients = await seedDefaultIngredientsLocal(uid, db);
    const bap = ingredients.find((i) => i.name === 'Bắp')!;
    const men = ingredients.find((i) => i.name === 'Men')!;

    const proposal = await createProposalLocal(
      uid,
      {
        code: 'DX-HIST',
        title: 'Kiểm tra bảo toàn tên lịch sử',
        startDate: '2026-11-01',
        endDate: '2026-11-10',
        createdByName: 'Tester',
        items: [
          {
            ingredientId: bap.id,
            ingredientNameSnapshot: bap.name,
            unitSnapshot: bap.unit,
            proposedQuantity: 500,
          },
        ],
      },
      db
    );

    // Attempt to delete Bắp (used in proposal) -> MUST fail
    await expect(deleteIngredientLocal(uid, bap.id, db)).rejects.toThrow();

    // Rename & deactivate Bắp -> historical proposal item keeps "Bắp" snapshot!
    await updateIngredientLocal(uid, bap.id, { name: 'Bắp Mỹ Hạt', isActive: false }, db);
    const reloaded = (await getProposalDetailLocal(uid, proposal.id, db))!;
    expect(reloaded.items[0].ingredientNameSnapshot).toBe('Bắp');

    // Unused ingredient Men CAN be deleted cleanly
    await deleteIngredientLocal(uid, men.id, db);
    const activeList = await listIngredientsLocal(uid, { activeOnly: true }, db);
    expect(activeList.find((i) => i.id === men.id)).toBeUndefined();
    expect(activeList.find((i) => i.id === bap.id)).toBeUndefined();
  });

  it('queues offline mutations, keeps local data until sync confirmed, and merges multi-device receipts safely (Tests 12-15)', async () => {
    const uid = 'uid-sync';
    const [bap] = await seedDefaultIngredientsLocal(uid, db);
    const proposal = await createProposalLocal(
      uid,
      {
        code: 'DX-SYNC',
        title: 'Kiểm tra hàng đợi đồng bộ',
        startDate: '2026-11-05',
        endDate: '2026-11-12',
        createdByName: 'Device 1',
        items: [
          {
            ingredientId: bap.id,
            ingredientNameSnapshot: bap.name,
            unitSnapshot: bap.unit,
            proposedQuantity: 1000,
          },
        ],
      },
      db
    );

    const receipt = await createReceiptLocal(
      uid,
      {
        proposalId: proposal.id,
        ingredientId: bap.id,
        ingredientNameSnapshot: bap.name,
        unitSnapshot: bap.unit,
        receiptDate: '2026-11-06',
        quantity: 400,
        createdByName: 'Device 1',
      },
      db
    );

    const pendingQueue = await listSyncQueueLocal(uid, ['pending'], db);
    expect(pendingQueue.length).toBeGreaterThanOrEqual(3); // 7 ingredients + proposal + receipt

    // Simulate failed sync for receipt -> stays in queue as failed & local receipt stays intact
    const receiptQueueItem = pendingQueue.find((q) => q.entityId === receipt.id)!;
    await markSyncQueueItemResult(uid, receiptQueueItem, { ok: false, error: 'Network timeout' }, db);

    const countsAfterFail = await getSyncCountsLocal(uid, db);
    expect(countsAfterFail.failed).toBe(1);
    expect((await listProposalsWithSummaryLocal(uid, db))[0].totalReceived).toBe(400);

    // Simulate second device creating a DIFFERENT receipt (receipt-device-2) while local receipt is pending/failed
    await mergeRemoteReceiptsLocal(
      uid,
      proposal.id,
      [
        {
          id: 'receipt-device-2',
          proposalId: proposal.id,
          ownerUid: uid,
          ingredientId: bap.id,
          ingredientNameSnapshot: bap.name,
          unitSnapshot: bap.unit,
          receiptDate: '2026-11-07',
          receivedAt: '2026-11-07T08:00:00.000Z',
          quantity: 600,
          notes: 'Từ thiết bị 2',
          createdByUid: uid,
          createdByName: 'Device 2',
          updatedByUid: uid,
          isDeleted: false,
          createdAt: '2026-11-07T08:00:00.000Z',
          updatedAt: '2026-11-07T08:00:00.000Z',
          syncStatus: 'synced',
          version: 1,
        },
      ],
      db
    );

    // Both local un-synced receipt (400) AND remote device-2 receipt (600) are preserved!
    const mergedDetail = (await getProposalDetailLocal(uid, proposal.id, db))!;
    expect(mergedDetail.receipts).toHaveLength(2);
    expect(mergedDetail.totalReceived).toBe(1000);
    expect(mergedDetail.computedStatus).toBe('completed');
  });

  it('merges remote receipts missing optional fields cleanly without SQLite constraint failures', async () => {
    const uid = 'uid-null-safe';
    const [bap] = await seedDefaultIngredientsLocal(uid, db);
    const proposal = await createProposalLocal(
      uid,
      {
        code: 'DX-SAFE',
        title: 'Kiểm tra merge receipt thiếu trường',
        startDate: '2026-11-28',
        endDate: '2026-11-28',
        createdByName: 'Android',
        items: [
          {
            ingredientId: bap.id,
            ingredientNameSnapshot: bap.name,
            unitSnapshot: bap.unit,
            proposedQuantity: 1000,
          },
        ],
      },
      db
    );

    const partialRemoteReceipt = {
      id: 'rec-partial-1',
      proposalId: proposal.id,
      ownerUid: uid,
      ingredientId: bap.id,
      ingredientNameSnapshot: bap.name,
      unitSnapshot: '',
      receiptDate: '2026-11-28',
      receivedAt: '',
      quantity: 500,
      createdByUid: '',
      createdByName: '',
      updatedByUid: '',
      isDeleted: false,
      createdAt: '2026-11-28T10:00:00.000Z',
      updatedAt: '2026-11-28T10:00:00.000Z',
      syncStatus: 'synced' as const,
      version: 1,
    } as unknown as Parameters<typeof mergeRemoteReceiptsLocal>[2][number];

    const changed = await mergeRemoteReceiptsLocal(uid, proposal.id, [partialRemoteReceipt], db);
    expect(changed).toBe(true);

    const detail = (await getProposalDetailLocal(uid, proposal.id, db))!;
    expect(detail.receipts).toHaveLength(1);
    expect(detail.receipts[0].notes).toBe('');
    expect(detail.receipts[0].unitSnapshot).toBe('Kg');
    expect(detail.totalReceived).toBe(500);
  });
});
