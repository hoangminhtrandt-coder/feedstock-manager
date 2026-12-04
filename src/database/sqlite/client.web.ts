import type { SQLiteDatabase, SQLiteRunResult } from 'expo-sqlite';
import { runMigrations } from '@/database/migrations';
import type { DesktopSqliteBridge } from '@/types/desktop';

let dbPromise: Promise<SQLiteDatabase> | null = null;
let savepointCounter = 0;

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
  let queue: Promise<unknown> = Promise.resolve();

  const enqueue = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };

  const rawExec = async (source: string): Promise<void> => {
    await bridge.exec(source);
  };

  const rawRun = async (source: string, ...args: unknown[]): Promise<SQLiteRunResult> => {
    const res = await bridge.run(source, extractParams(args));
    return {
      changes: res.changes,
      lastInsertRowId: res.lastInsertRowId,
    } as unknown as SQLiteRunResult;
  };

  const rawGetFirst = async <T>(source: string, ...args: unknown[]): Promise<T | null> => {
    return bridge.getFirst<T>(source, extractParams(args));
  };

  const rawGetAll = async <T>(source: string, ...args: unknown[]): Promise<T[]> => {
    return bridge.getAll<T>(source, extractParams(args));
  };

  const rawDb = {
    execAsync: rawExec,
    runAsync: rawRun,
    getFirstAsync: rawGetFirst,
    getAllAsync: rawGetAll,
    withTransactionAsync: async (task: () => Promise<void>) => {
      await task();
    },
    withExclusiveTransactionAsync: async (task: (txn: SQLiteDatabase) => Promise<void>) => {
      savepointCounter += 1;
      const sp = `sp_desktop_${savepointCounter}`;
      await rawExec(`SAVEPOINT ${sp};`);
      try {
        await task(rawDb);
        await rawExec(`RELEASE SAVEPOINT ${sp};`);
      } catch (err) {
        try {
          await rawExec(`ROLLBACK TO SAVEPOINT ${sp};`);
          await rawExec(`RELEASE SAVEPOINT ${sp};`);
        } catch {
          // Ignore rollback cleanup failure if connection already closed
        }
        throw err;
      }
    },
    closeAsync: async () => undefined,
  } as unknown as SQLiteDatabase;

  const queuedDb = {
    execAsync: (source: string) => enqueue(() => rawExec(source)),
    runAsync: (source: string, ...args: unknown[]) => enqueue(() => rawRun(source, ...args)),
    getFirstAsync: <T>(source: string, ...args: unknown[]) =>
      enqueue(() => rawGetFirst<T>(source, ...args)),
    getAllAsync: <T>(source: string, ...args: unknown[]) =>
      enqueue(() => rawGetAll<T>(source, ...args)),
    withExclusiveTransactionAsync: (task: (txn: SQLiteDatabase) => Promise<void>) =>
      enqueue(async () => {
        await rawExec('BEGIN IMMEDIATE;');
        try {
          await task(rawDb);
          await rawExec('COMMIT;');
        } catch (err) {
          try {
            await rawExec('ROLLBACK;');
          } catch {
            // Ignore rollback error
          }
          throw err;
        }
      }),
    withTransactionAsync: (task: () => Promise<void>) =>
      enqueue(async () => {
        await rawExec('BEGIN IMMEDIATE;');
        try {
          await task();
          await rawExec('COMMIT;');
        } catch (err) {
          try {
            await rawExec('ROLLBACK;');
          } catch {
            // Ignore rollback error
          }
          throw err;
        }
      }),
    closeAsync: async () => undefined,
  } as unknown as SQLiteDatabase;

  return queuedDb;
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
