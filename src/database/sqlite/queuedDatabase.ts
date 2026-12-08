import type { SQLiteDatabase, SQLiteRunResult } from 'expo-sqlite';

export interface SerializedSqliteBackend {
  execAsync: (source: string) => Promise<void>;
  runAsync: (source: string, ...args: unknown[]) => Promise<SQLiteRunResult>;
  getFirstAsync: <T>(source: string, ...args: unknown[]) => Promise<T | null>;
  getAllAsync: <T>(source: string, ...args: unknown[]) => Promise<T[]>;
  closeAsync?: () => Promise<void>;
}

const MAX_BUSY_RETRIES = 6;
let savepointCounter = 0;

export function isDatabaseLockedError(error: unknown): boolean {
  const message =
    error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const lower = message.toLowerCase();
  return (
    lower.includes('database is locked') ||
    lower.includes('database table is locked') ||
    lower.includes('sqlite_busy') ||
    lower.includes('error code 5')
  );
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function runWithBusyRetry<T>(work: () => Promise<T>): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await work();
    } catch (error) {
      if (!isDatabaseLockedError(error) || attempt >= MAX_BUSY_RETRIES) {
        throw error;
      }
      const waitMs = Math.min(400, 35 * Math.pow(2, attempt));
      attempt += 1;
      await delayMs(waitMs);
    }
  }
}

/**
 * Serializes all SQLite queries and transactions through a single FIFO queue
 * so overlapping async flows on iOS, Android, and Windows never collide with
 * SQLITE_BUSY ("Error code 5: database is locked") or interleaved BEGIN/COMMIT.
 */
export function createSerializedSqliteDatabase(
  backend: SerializedSqliteBackend
): SQLiteDatabase {
  let queue: Promise<unknown> = Promise.resolve();
  let closed = false;

  const ensureOpen = () => {
    if (closed) {
      throw new Error('Kết nối cơ sở dữ liệu SQLite đã được đóng.');
    }
  };

  const enqueue = <T>(work: () => Promise<T>): Promise<T> => {
    const next = queue.then(work, work);
    queue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  };

  const rawExec = (source: string): Promise<void> =>
    runWithBusyRetry(() => {
      ensureOpen();
      return backend.execAsync(source);
    });

  const rawRun = (source: string, ...args: unknown[]): Promise<SQLiteRunResult> =>
    runWithBusyRetry(() => {
      ensureOpen();
      return backend.runAsync(source, ...args);
    });

  const rawGetFirst = <T>(source: string, ...args: unknown[]): Promise<T | null> =>
    runWithBusyRetry(() => {
      ensureOpen();
      return backend.getFirstAsync<T>(source, ...args);
    });

  const rawGetAll = <T>(source: string, ...args: unknown[]): Promise<T[]> =>
    runWithBusyRetry(() => {
      ensureOpen();
      return backend.getAllAsync<T>(source, ...args);
    });

  const runInSavepoint = async (task: (txn: SQLiteDatabase) => Promise<void>): Promise<void> => {
    savepointCounter += 1;
    const sp = `sp_db_${savepointCounter}`;
    await rawExec(`SAVEPOINT ${sp};`);
    try {
      await task(txnDb);
      await rawExec(`RELEASE SAVEPOINT ${sp};`);
    } catch (err) {
      try {
        await backend.execAsync(`ROLLBACK TO SAVEPOINT ${sp};`);
        await backend.execAsync(`RELEASE SAVEPOINT ${sp};`);
      } catch {
        // Preserve original failure if connection/transaction was already aborted
      }
      throw err;
    }
  };

  const txnDb = {
    execAsync: rawExec,
    runAsync: rawRun,
    getFirstAsync: rawGetFirst,
    getAllAsync: rawGetAll,
    withExclusiveTransactionAsync: runInSavepoint,
    withTransactionAsync: (task: () => Promise<void>) => runInSavepoint(() => task()),
    closeAsync: async () => undefined,
  } as unknown as SQLiteDatabase;

  const runExclusive = (task: (txn: SQLiteDatabase) => Promise<void>): Promise<void> =>
    enqueue(async () => {
      ensureOpen();
      await runWithBusyRetry(() => backend.execAsync('BEGIN IMMEDIATE;'));
      try {
        await task(txnDb);
        await runWithBusyRetry(() => backend.execAsync('COMMIT;'));
      } catch (err) {
        try {
          await backend.execAsync('ROLLBACK;');
        } catch {
          // SQLite may already have rolled back; preserve the original error
        }
        throw err;
      }
    });

  return {
    execAsync: (source: string) => enqueue(() => rawExec(source)),
    runAsync: (source: string, ...args: unknown[]) => enqueue(() => rawRun(source, ...args)),
    getFirstAsync: <T>(source: string, ...args: unknown[]) =>
      enqueue(() => rawGetFirst<T>(source, ...args)),
    getAllAsync: <T>(source: string, ...args: unknown[]) =>
      enqueue(() => rawGetAll<T>(source, ...args)),
    withExclusiveTransactionAsync: runExclusive,
    withTransactionAsync: (task: () => Promise<void>) => runExclusive(() => task()),
    closeAsync: () =>
      enqueue(async () => {
        if (!closed) {
          closed = true;
          await backend.closeAsync?.();
        }
      }),
  } as unknown as SQLiteDatabase;
}
