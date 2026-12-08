import type { SQLiteDatabase, SQLiteRunResult } from 'expo-sqlite';
import { runMigrations } from '@/database/migrations';
import { createSerializedSqliteDatabase } from '@/database/sqlite/queuedDatabase';
import type { DesktopSqliteBridge } from '@/types/desktop';

let dbPromise: Promise<SQLiteDatabase> | null = null;

function extractParams(args: unknown[]): unknown[] {
  if (args.length === 0) return [];
  if (args.length === 1 && Array.isArray(args[0])) {
    return args[0];
  }
  return args;
}

/**
 * Bọc bridge SQLite IPC của Electron bằng chuẩn SQLiteDatabase (có serial mutex
 * để đảm bảo mọi truy vấn trong withExclusiveTransactionAsync luôn tách biệt hoàn toàn).
 */
export function createDesktopSqliteDatabase(bridge: DesktopSqliteBridge): SQLiteDatabase {
  return createSerializedSqliteDatabase({
    execAsync: async (source: string) => {
      await bridge.exec(source);
    },
    runAsync: async (source: string, ...args: unknown[]) => {
      const res = await bridge.run(source, extractParams(args));
      return {
        changes: res.changes,
        lastInsertRowId: res.lastInsertRowId,
      } as unknown as SQLiteRunResult;
    },
    getFirstAsync: <T>(source: string, ...args: unknown[]) =>
      bridge.getFirst<T>(source, extractParams(args)),
    getAllAsync: <T>(source: string, ...args: unknown[]) =>
      bridge.getAll<T>(source, extractParams(args)),
  });
}

export async function getDatabase(): Promise<SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const bridge =
        typeof window !== 'undefined' ? window.feedstockDesktop?.sqlite : undefined;
      if (!bridge) {
        throw new Error(
          'SQLite cục bộ trên Windows chỉ hoạt động bên trong ứng dụng FeedStock Manager Desktop (.exe).'
        );
      }
      const db = createDesktopSqliteDatabase(bridge);
      await runMigrations(db);
      return db;
    })().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function resetDatabaseConnection(): Promise<void> {
  dbPromise = null;
}
