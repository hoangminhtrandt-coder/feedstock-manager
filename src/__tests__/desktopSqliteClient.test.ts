import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runMigrations } from '@/database/migrations';
import { createDesktopSqliteDatabase } from '@/database/sqlite/client.web';
import type { DesktopSqliteBridge } from '@/types/desktop';

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { createDesktopSqliteAdapter } = require('../../desktop/sqliteAdapter.cjs') as {
  createDesktopSqliteAdapter: (dbFilePath: string) => {
    dbPath: string;
    exec: (sql: string) => { ok: boolean };
    run: (sql: string, params?: unknown[]) => { changes: number; lastInsertRowId: number };
    getFirst: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => T | null;
    getAll: <T = Record<string, unknown>>(sql: string, params?: unknown[]) => T[];
    close: () => void;
  };
};

function createAsyncBridge(adapter: ReturnType<typeof createDesktopSqliteAdapter>): DesktopSqliteBridge {
  return {
    exec: async (sql: string) => adapter.exec(sql),
    run: async (sql: string, params?: unknown[]) => adapter.run(sql, params),
    getFirst: async <T = Record<string, unknown>>(sql: string, params?: unknown[]) =>
      adapter.getFirst<T>(sql, params),
    getAll: async <T = Record<string, unknown>>(sql: string, params?: unknown[]) =>
      adapter.getAll<T>(sql, params),
  };
}

describe('Windows Desktop SQLite bridge', () => {
  let tempDir = '';
  let adapter: ReturnType<typeof createDesktopSqliteAdapter> | null = null;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'feedstock-desktop-sqlite-'));
    adapter = createDesktopSqliteAdapter(path.join(tempDir, 'feedstock_manager.db'));
  });

  afterEach(() => {
    adapter?.close();
    adapter = null;
    if (tempDir && fs.existsSync(tempDir)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('runs migrations cleanly through IPC bridge and serializes concurrent transactions', async () => {
    const db = createDesktopSqliteDatabase(createAsyncBridge(adapter!));
    await runMigrations(db);

    const migrations = await db.getAllAsync<{ version: number; name: string }>(
      'SELECT version, name FROM schema_migrations ORDER BY version ASC'
    );
    expect(migrations.length).toBeGreaterThanOrEqual(2);

    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name ASC"
    );
    const tableNames = tables.map((row) => row.name);
    expect(tableNames).toEqual(
      expect.arrayContaining([
        'users_profile',
        'ingredients',
        'proposals',
        'proposal_items',
        'receipts',
        'sync_queue',
        'sync_metadata',
      ])
    );

    await db.execAsync('CREATE TABLE IF NOT EXISTS test_counter (id INTEGER PRIMARY KEY, val INTEGER NOT NULL);');
    await db.runAsync('INSERT INTO test_counter (id, val) VALUES (?, ?)', [1, 0]);

    // Simulate overlapping async transactions from UI + sync loop
    await Promise.all([
      db.withExclusiveTransactionAsync(async (txn) => {
        const current = await txn.getFirstAsync<{ val: number }>(
          'SELECT val FROM test_counter WHERE id = ?',
          [1]
        );
        await new Promise((resolve) => setTimeout(resolve, 10));
        await txn.runAsync('UPDATE test_counter SET val = ? WHERE id = ?', [
          (current?.val ?? 0) + 10,
          1,
        ]);
      }),
      db.withExclusiveTransactionAsync(async (txn) => {
        const current = await txn.getFirstAsync<{ val: number }>(
          'SELECT val FROM test_counter WHERE id = ?',
          [1]
        );
        await new Promise((resolve) => setTimeout(resolve, 5));
        await txn.runAsync('UPDATE test_counter SET val = ? WHERE id = ?', [
          (current?.val ?? 0) + 5,
          1,
        ]);
      }),
    ]);

    const finalRow = await db.getFirstAsync<{ val: number }>(
      'SELECT val FROM test_counter WHERE id = ?',
      [1]
    );
    expect(finalRow?.val).toBe(15);
  });

  it('rolls back failed outer transactions and failed nested savepoints', async () => {
    const db = createDesktopSqliteDatabase(createAsyncBridge(adapter!));
    await db.execAsync('CREATE TABLE items (id TEXT PRIMARY KEY, name TEXT NOT NULL);');

    await expect(
      db.withExclusiveTransactionAsync(async (txn) => {
        await txn.runAsync('INSERT INTO items (id, name) VALUES (?, ?)', ['i1', 'Bắp']);
        throw new Error('forced rollback');
      })
    ).rejects.toThrow('forced rollback');

    const rowsAfterOuterRollback = await db.getAllAsync<{ id: string }>('SELECT id FROM items');
    expect(rowsAfterOuterRollback).toHaveLength(0);

    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync('INSERT INTO items (id, name) VALUES (?, ?)', ['outer-1', 'Nành']);
      try {
        await txn.withExclusiveTransactionAsync(async (innerTxn) => {
          await innerTxn.runAsync('INSERT INTO items (id, name) VALUES (?, ?)', ['inner-1', 'Cám']);
          throw new Error('inner failure');
        });
      } catch {
        // Caught nested failure should only roll back inner-1
      }
    });

    const rowsAfterNestedSavepoint = await db.getAllAsync<{ id: string }>(
      'SELECT id FROM items ORDER BY id ASC'
    );
    expect(rowsAfterNestedSavepoint).toEqual([{ id: 'outer-1' }]);
  });
});
