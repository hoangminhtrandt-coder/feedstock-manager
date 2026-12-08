import * as SQLite from 'expo-sqlite';
import { runMigrations } from '@/database/migrations';
import {
  createSerializedSqliteDatabase,
  runWithBusyRetry,
  type SerializedSqliteBackend,
} from '@/database/sqlite/queuedDatabase';

const DB_NAME = 'feedstock_manager.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

function createNativeBackend(db: SQLite.SQLiteDatabase): SerializedSqliteBackend {
  return {
    execAsync: (source) => db.execAsync(source),
    runAsync: (source, ...args) =>
      (db.runAsync as (src: string, ...params: unknown[]) => Promise<SQLite.SQLiteRunResult>)(
        source,
        ...args
      ),
    getFirstAsync: <T>(source: string, ...args: unknown[]) =>
      (db.getFirstAsync as <R>(src: string, ...params: unknown[]) => Promise<R | null>)<T>(
        source,
        ...args
      ),
    getAllAsync: <T>(source: string, ...args: unknown[]) =>
      (db.getAllAsync as <R>(src: string, ...params: unknown[]) => Promise<R[]>)(
        source,
        ...args
      ),
    closeAsync: () => db.closeAsync(),
  };
}

export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const rawDb = await SQLite.openDatabaseAsync(DB_NAME);
      await runWithBusyRetry(() =>
        rawDb.execAsync(`
          PRAGMA journal_mode = WAL;
          PRAGMA synchronous = NORMAL;
          PRAGMA foreign_keys = ON;
          PRAGMA busy_timeout = 10000;
        `)
      );
      const queuedDb = createSerializedSqliteDatabase(createNativeBackend(rawDb));
      await runMigrations(queuedDb);
      return queuedDb;
    })().catch((err) => {
      dbPromise = null;
      throw err;
    });
  }
  return dbPromise;
}

export async function resetDatabaseConnection(): Promise<void> {
  const pending = dbPromise;
  dbPromise = null;
  if (pending) {
    const db = await pending;
    await db.closeAsync();
  }
}
