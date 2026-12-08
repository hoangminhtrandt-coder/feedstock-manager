import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { SQLiteDatabase } from 'expo-sqlite';
import { runMigrations } from '@/database/migrations';
import { createSerializedSqliteDatabase, type SerializedSqliteBackend } from '@/database/sqlite/queuedDatabase';
import {
  createProposalLocal,
  createReceiptLocal,
  getProposalDetailLocal,
  listSyncQueueLocal,
  markSyncQueueItemResult,
  mergeRemoteIngredientsLocal,
  mergeRemoteReceiptsLocal,
  retryFailedSyncItemsLocal,
  seedDefaultIngredientsLocal,
} from '@/database/sqlite/repositories';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createDesktopSqliteAdapter } = require('../../desktop/sqliteAdapter.cjs') as {
  createDesktopSqliteAdapter: (dbFilePath: string) => {
    exec: (sql: string) => { ok: boolean };
    run: (sql: string, params?: unknown[]) => { changes: number; lastInsertRowId: number };
    getFirst: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => T | null;
    getAll: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => T[];
    close: () => void;
  };
};

function createAsyncBackendFromAdapter(
  adapter: ReturnType<typeof createDesktopSqliteAdapter>
): SerializedSqliteBackend {
  const norm = (args: unknown[]) =>
    args.length === 1 && Array.isArray(args[0]) ? args[0] : args;

  return {
    execAsync: async (source) => {
      adapter.exec(source);
    },
    runAsync: async (source, ...args) => adapter.run(source, norm(args)) as never,
    getFirstAsync: async <T>(source: string, ...args: unknown[]) =>
      adapter.getFirst<T>(source, norm(args)),
    getAllAsync: async <T>(source: string, ...args: unknown[]) =>
      adapter.getAll<T>(source, norm(args)),
    closeAsync: async () => {
      adapter.close();
    },
  };
}

describe('Serialized SQLite database wrapper & SQLITE_BUSY protection', () => {
  let tempDir = '';
  let db: SQLiteDatabase;

  beforeEach(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedstock-queued-db-'));
    const adapter = createDesktopSqliteAdapter(path.join(tempDir, 'test.db'));
    db = createSerializedSqliteDatabase(createAsyncBackendFromAdapter(adapter));
    await runMigrations(db);
  });

  afterEach(async () => {
    await db.closeAsync();
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('serializes overlapping local receipt writes, remote merges, and sync queue updates', async () => {
    const uid = 'ios-sync-user';
    const ingredients = await seedDefaultIngredientsLocal(uid, db);
    const tam = ingredients.find((i) => i.name === 'Tấm') ?? ingredients[0];

    const proposal = await createProposalLocal(
      uid,
      {
        code: 'DX-20261208-001',
        title: 'Phiếu test đồng thời',
        startDate: '2026-12-08',
        endDate: '2026-12-10',
        notes: '',
        createdByName: 'Tester',
        items: [
          {
            ingredientId: tam.id,
            ingredientNameSnapshot: tam.name,
            unitSnapshot: tam.unit,
            proposedQuantity: 1000,
            notes: '',
          },
        ],
      },
      db
    );

    const queueBefore = await listSyncQueueLocal(uid, ['pending'], db);
    expect(queueBefore.length).toBeGreaterThan(0);

    await Promise.all([
      createReceiptLocal(
        uid,
        {
          proposalId: proposal.id,
          ingredientId: tam.id,
          ingredientNameSnapshot: tam.name,
          unitSnapshot: tam.unit,
          receiptDate: '2026-12-08',
          quantity: 350,
          notes: '',
          createdByName: 'Tester',
        },
        db
      ),
      mergeRemoteReceiptsLocal(
        uid,
        proposal.id,
        [
          {
            id: 'remote-receipt-1',
            proposalId: proposal.id,
            ownerUid: uid,
            ingredientId: tam.id,
            ingredientNameSnapshot: tam.name,
            unitSnapshot: tam.unit,
            receiptDate: '2026-12-08',
            receivedAt: '2026-12-08T07:00:00.000Z',
            quantity: 250,
            notes: '',
            createdByUid: uid,
            createdByName: 'Android',
            updatedByUid: uid,
            isDeleted: false,
            createdAt: '2026-12-08T07:00:00.000Z',
            updatedAt: '2026-12-08T07:00:00.000Z',
            syncStatus: 'synced',
            version: 1,
          },
        ],
        db
      ),
      mergeRemoteIngredientsLocal(uid, ingredients, db),
      retryFailedSyncItemsLocal(uid, db),
      markSyncQueueItemResult(uid, queueBefore[0], { ok: true }, db),
    ]);

    const detail = await getProposalDetailLocal(uid, proposal.id, db);
    expect(detail).not.toBeNull();
    expect(detail?.receipts).toHaveLength(2);
    expect(detail?.totalReceived).toBe(600);
  });

  it('retries transient Error code 5: database is locked on BEGIN IMMEDIATE and standalone queries', async () => {
    await db.closeAsync();

    let lockFailuresLeft = 3;
    let queryLockFailuresLeft = 2;
    let beginAttempts = 0;

    const adapter = createDesktopSqliteAdapter(path.join(tempDir, 'retry.db'));
    const baseBackend = createAsyncBackendFromAdapter(adapter);

    const flakyBackend: SerializedSqliteBackend = {
      execAsync: async (source) => {
        if (source.startsWith('BEGIN IMMEDIATE') && lockFailuresLeft > 0) {
          lockFailuresLeft -= 1;
          beginAttempts += 1;
          throw new Error('Error code 5: database is locked');
        }
        if (source.startsWith('BEGIN IMMEDIATE')) {
          beginAttempts += 1;
        }
        return baseBackend.execAsync(source);
      },
      runAsync: async (source, ...args) => {
        if (queryLockFailuresLeft > 0 && source.startsWith('INSERT INTO items')) {
          queryLockFailuresLeft -= 1;
          throw new Error('Calling function runAsync failed: Error code 5: database is locked');
        }
        return baseBackend.runAsync(source, ...args);
      },
      getFirstAsync: baseBackend.getFirstAsync,
      getAllAsync: baseBackend.getAllAsync,
      closeAsync: baseBackend.closeAsync,
    };

    db = createSerializedSqliteDatabase(flakyBackend);
    await db.execAsync('CREATE TABLE items (id TEXT PRIMARY KEY NOT NULL, qty REAL NOT NULL);');

    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync('INSERT INTO items (id, qty) VALUES (?, ?)', ['r1', 350]);
    });

    expect(beginAttempts).toBe(4);
    const saved = await db.getFirstAsync<{ id: string; qty: number }>(
      'SELECT id, qty FROM items WHERE id = ?',
      ['r1']
    );
    expect(saved).toEqual({ id: 'r1', qty: 350 });

    // Non-lock constraint errors must fail immediately without retry and roll back cleanly
    await expect(
      db.withExclusiveTransactionAsync(async (txn) => {
        await txn.runAsync('INSERT INTO items (id, qty) VALUES (?, ?)', ['r2', 100]);
        await txn.runAsync('INSERT INTO items (id, qty) VALUES (?, ?)', ['r1', 999]);
      })
    ).rejects.toThrow();

    const rows = await db.getAllAsync<{ id: string }>('SELECT id FROM items ORDER BY id ASC');
    expect(rows).toEqual([{ id: 'r1' }]);
  });
});
