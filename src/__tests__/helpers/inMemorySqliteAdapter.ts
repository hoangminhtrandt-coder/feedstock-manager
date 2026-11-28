import { DatabaseSync, type SQLInputValue } from 'node:sqlite';
import type { SQLiteDatabase } from 'expo-sqlite';
import { runMigrations } from '@/database/migrations';

function normalizeParams(params: unknown[]): SQLInputValue[] {
  return params.map((p) => {
    if (p === undefined || p === null) return null;
    if (typeof p === 'boolean') return p ? 1 : 0;
    return p as SQLInputValue;
  });
}

export async function createInMemoryTestDatabase(): Promise<{
  db: SQLiteDatabase;
  close: () => void;
}> {
  const native = new DatabaseSync(':memory:');

  const adapter = {
    execAsync: async (source: string): Promise<void> => {
      native.exec(source);
    },
    runAsync: async (source: string, ...args: unknown[]) => {
      const flatParams =
        args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      const stmt = native.prepare(source);
      const res = stmt.run(...normalizeParams(flatParams));
      return {
        changes: Number(res.changes),
        lastInsertRowId: Number(res.lastInsertRowid),
      };
    },
    getFirstAsync: async <T>(source: string, ...args: unknown[]): Promise<T | null> => {
      const flatParams =
        args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      const stmt = native.prepare(source);
      const row = stmt.get(...normalizeParams(flatParams));
      return (row as T | undefined) ?? null;
    },
    getAllAsync: async <T>(source: string, ...args: unknown[]): Promise<T[]> => {
      const flatParams =
        args.length === 1 && Array.isArray(args[0]) ? args[0] : args;
      const stmt = native.prepare(source);
      const rows = stmt.all(...normalizeParams(flatParams));
      return rows as T[];
    },
    withExclusiveTransactionAsync: async (
      task: (txn: SQLiteDatabase) => Promise<void>
    ): Promise<void> => {
      native.exec('BEGIN IMMEDIATE');
      try {
        await task(adapter);
        native.exec('COMMIT');
      } catch (err) {
        native.exec('ROLLBACK');
        throw err;
      }
    },
    closeAsync: async () => {
      native.close();
    },
  } as unknown as SQLiteDatabase;

  await runMigrations(adapter);

  return {
    db: adapter,
    close: () => native.close(),
  };
}
