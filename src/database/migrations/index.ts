import type { SQLiteDatabase } from 'expo-sqlite';
import { getCurrentIsoTimestamp } from '@/utils/date';

interface Migration {
  version: number;
  name: string;
  up: (db: SQLiteDatabase) => Promise<void>;
}

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_feedstock_schema',
    up: async (db) => {
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS users_profile (
          uid TEXT PRIMARY KEY NOT NULL,
          display_name TEXT NOT NULL,
          email TEXT NOT NULL,
          photo_url TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS ingredients (
          id TEXT PRIMARY KEY NOT NULL,
          owner_uid TEXT NOT NULL,
          name TEXT NOT NULL,
          unit TEXT NOT NULL DEFAULT 'Kg',
          is_active INTEGER NOT NULL DEFAULT 1,
          is_deleted INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          version INTEGER NOT NULL DEFAULT 1
        );

        CREATE INDEX IF NOT EXISTS idx_ingredients_owner
          ON ingredients (owner_uid, is_deleted, is_active);

        CREATE TABLE IF NOT EXISTS proposals (
          id TEXT PRIMARY KEY NOT NULL,
          owner_uid TEXT NOT NULL,
          code TEXT NOT NULL,
          title TEXT NOT NULL,
          start_date TEXT NOT NULL,
          end_date TEXT NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          created_by_uid TEXT NOT NULL,
          created_by_name TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'in_progress',
          shared_with_json TEXT NOT NULL DEFAULT '[]',
          is_deleted INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          version INTEGER NOT NULL DEFAULT 1
        );

        CREATE INDEX IF NOT EXISTS idx_proposals_owner
          ON proposals (owner_uid, is_deleted, start_date DESC);

        CREATE TABLE IF NOT EXISTS proposal_items (
          id TEXT PRIMARY KEY NOT NULL,
          proposal_id TEXT NOT NULL,
          owner_uid TEXT NOT NULL,
          ingredient_id TEXT NOT NULL,
          ingredient_name_snapshot TEXT NOT NULL,
          unit_snapshot TEXT NOT NULL DEFAULT 'Kg',
          proposed_quantity REAL NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          FOREIGN KEY (proposal_id) REFERENCES proposals (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_proposal_items_proposal
          ON proposal_items (proposal_id, owner_uid, sort_order);

        CREATE INDEX IF NOT EXISTS idx_proposal_items_ingredient
          ON proposal_items (ingredient_id, owner_uid);

        CREATE TABLE IF NOT EXISTS receipts (
          id TEXT PRIMARY KEY NOT NULL,
          proposal_id TEXT NOT NULL,
          owner_uid TEXT NOT NULL,
          ingredient_id TEXT NOT NULL,
          ingredient_name_snapshot TEXT NOT NULL,
          unit_snapshot TEXT NOT NULL DEFAULT 'Kg',
          receipt_date TEXT NOT NULL,
          received_at TEXT NOT NULL,
          quantity REAL NOT NULL,
          notes TEXT NOT NULL DEFAULT '',
          created_by_uid TEXT NOT NULL,
          created_by_name TEXT NOT NULL,
          updated_by_uid TEXT NOT NULL,
          is_deleted INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          sync_status TEXT NOT NULL DEFAULT 'pending',
          version INTEGER NOT NULL DEFAULT 1,
          FOREIGN KEY (proposal_id) REFERENCES proposals (id) ON DELETE CASCADE
        );

        CREATE INDEX IF NOT EXISTS idx_receipts_proposal
          ON receipts (proposal_id, owner_uid, is_deleted, receipt_date);

        CREATE INDEX IF NOT EXISTS idx_receipts_ingredient
          ON receipts (ingredient_id, owner_uid, is_deleted);

        CREATE INDEX IF NOT EXISTS idx_receipts_date
          ON receipts (owner_uid, is_deleted, receipt_date);

        CREATE TABLE IF NOT EXISTS sync_queue (
          id TEXT PRIMARY KEY NOT NULL,
          owner_uid TEXT NOT NULL,
          entity_type TEXT NOT NULL,
          entity_id TEXT NOT NULL,
          parent_id TEXT,
          operation TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'pending',
          retry_count INTEGER NOT NULL DEFAULT 0,
          last_error TEXT,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          synced_at TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_sync_queue_owner_status
          ON sync_queue (owner_uid, status, created_at);

        CREATE INDEX IF NOT EXISTS idx_sync_queue_entity
          ON sync_queue (owner_uid, entity_type, entity_id);

        CREATE TABLE IF NOT EXISTS sync_metadata (
          owner_uid TEXT PRIMARY KEY NOT NULL,
          last_synced_at TEXT
        );
      `);
    },
  },
];

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC'
  );
  const applied = new Set(appliedRows.map((row) => row.version));

  for (const migration of MIGRATIONS) {
    if (!applied.has(migration.version)) {
      await migration.up(db);
      await db.runAsync(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        [migration.version, migration.name, getCurrentIsoTimestamp()]
      );
    }
  }
}
