import type { SQLiteDatabase } from 'expo-sqlite';
import { getDefaultIngredientUnit } from '@/constants';
import { getCurrentIsoTimestamp } from '@/utils/date';
import { generateId } from '@/utils/id';
import { normalizeIngredientName } from '@/utils/text';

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
  {
    version: 2,
    name: 'default_units_men_and_molasses',
    up: async (db) => {
      const now = getCurrentIsoTimestamp();
      const targets = new Set(['men', 'rỉ mật đường']);

      const ingRows = await db.getAllAsync<{
        id: string;
        owner_uid: string;
        name: string;
        unit: string;
        is_active: number;
        is_deleted: number;
        created_at: string;
        version: number;
      }>('SELECT id, owner_uid, name, unit, is_active, is_deleted, created_at, version FROM ingredients WHERE is_deleted = 0');

      const affectedProposalIds = new Map<string, string>(); // proposalId -> ownerUid

      for (const row of ingRows) {
        const normName = normalizeIngredientName(row.name);
        if (!targets.has(normName) || row.unit !== 'Kg') continue;

        const targetUnit = getDefaultIngredientUnit(row.name);
        const nextVersion = row.version + 1;

        await db.runAsync(
          `UPDATE ingredients SET unit = ?, updated_at = ?, sync_status = 'pending', version = ?
           WHERE id = ? AND owner_uid = ?`,
          [targetUnit, now, nextVersion, row.id, row.owner_uid]
        );

        const ingPayload = JSON.stringify({
          id: row.id,
          ownerUid: row.owner_uid,
          name: row.name,
          unit: targetUnit,
          isActive: row.is_active === 1,
          isDeleted: row.is_deleted === 1,
          createdAt: row.created_at,
          updatedAt: now,
          syncStatus: 'pending',
          version: nextVersion,
        });

        await db.runAsync(
          `INSERT INTO sync_queue (
            id, owner_uid, entity_type, entity_id, parent_id, operation,
            payload_json, status, retry_count, last_error, created_at, updated_at, synced_at
          ) VALUES (?, ?, 'ingredient', ?, NULL, 'UPSERT', ?, 'pending', 0, NULL, ?, ?, NULL)`,
          [generateId(), row.owner_uid, row.id, ingPayload, now, now]
        );

        const linkedItems = await db.getAllAsync<{ proposal_id: string }>(
          `SELECT DISTINCT proposal_id FROM proposal_items
           WHERE owner_uid = ? AND ingredient_id = ? AND unit_snapshot = 'Kg'`,
          [row.owner_uid, row.id]
        );
        for (const item of linkedItems) {
          affectedProposalIds.set(item.proposal_id, row.owner_uid);
        }

        await db.runAsync(
          `UPDATE proposal_items SET unit_snapshot = ?, updated_at = ?
           WHERE owner_uid = ? AND ingredient_id = ? AND unit_snapshot = 'Kg'`,
          [targetUnit, now, row.owner_uid, row.id]
        );

        const receiptRows = await db.getAllAsync<{
          id: string;
          proposal_id: string;
          owner_uid: string;
          ingredient_id: string;
          ingredient_name_snapshot: string;
          receipt_date: string;
          received_at: string;
          quantity: number;
          notes: string;
          created_by_uid: string;
          created_by_name: string;
          updated_by_uid: string;
          is_deleted: number;
          created_at: string;
          version: number;
        }>(
          `SELECT * FROM receipts WHERE owner_uid = ? AND ingredient_id = ? AND unit_snapshot = 'Kg' AND is_deleted = 0`,
          [row.owner_uid, row.id]
        );

        for (const rec of receiptRows) {
          const recNextVer = rec.version + 1;
          await db.runAsync(
            `UPDATE receipts SET unit_snapshot = ?, updated_at = ?, sync_status = 'pending', version = ?
             WHERE id = ? AND owner_uid = ?`,
            [targetUnit, now, recNextVer, rec.id, rec.owner_uid]
          );
          const recPayload = JSON.stringify({
            id: rec.id,
            proposalId: rec.proposal_id,
            ownerUid: rec.owner_uid,
            ingredientId: rec.ingredient_id,
            ingredientNameSnapshot: rec.ingredient_name_snapshot,
            unitSnapshot: targetUnit,
            receiptDate: rec.receipt_date,
            receivedAt: rec.received_at,
            quantity: rec.quantity,
            notes: rec.notes,
            createdByUid: rec.created_by_uid,
            createdByName: rec.created_by_name,
            updatedByUid: rec.updated_by_uid,
            isDeleted: rec.is_deleted === 1,
            createdAt: rec.created_at,
            updatedAt: now,
            syncStatus: 'pending',
            version: recNextVer,
          });
          await db.runAsync(
            `INSERT INTO sync_queue (
              id, owner_uid, entity_type, entity_id, parent_id, operation,
              payload_json, status, retry_count, last_error, created_at, updated_at, synced_at
            ) VALUES (?, ?, 'receipt', ?, ?, 'UPSERT', ?, 'pending', 0, NULL, ?, ?, NULL)`,
            [generateId(), rec.owner_uid, rec.id, rec.proposal_id, recPayload, now, now]
          );
        }
      }

      for (const [proposalId, ownerUid] of affectedProposalIds.entries()) {
        const pRow = await db.getFirstAsync<{
          id: string;
          owner_uid: string;
          code: string;
          title: string;
          start_date: string;
          end_date: string;
          notes: string;
          created_by_uid: string;
          created_by_name: string;
          status: string;
          shared_with_json: string;
          is_deleted: number;
          created_at: string;
          version: number;
        }>(
          'SELECT * FROM proposals WHERE id = ? AND owner_uid = ? AND is_deleted = 0',
          [proposalId, ownerUid]
        );
        if (!pRow) continue;

        const nextPropVer = pRow.version + 1;
        await db.runAsync(
          `UPDATE proposals SET updated_at = ?, sync_status = 'pending', version = ? WHERE id = ? AND owner_uid = ?`,
          [now, nextPropVer, proposalId, ownerUid]
        );

        const items = await db.getAllAsync<{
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
        }>(
          'SELECT * FROM proposal_items WHERE proposal_id = ? AND owner_uid = ? ORDER BY sort_order ASC',
          [proposalId, ownerUid]
        );

        let sharedWithUids: string[] = [];
        try {
          const parsed = JSON.parse(pRow.shared_with_json);
          if (Array.isArray(parsed)) sharedWithUids = parsed;
        } catch {
          sharedWithUids = [];
        }

        const propPayload = JSON.stringify({
          proposal: {
            id: pRow.id,
            ownerUid: pRow.owner_uid,
            code: pRow.code,
            title: pRow.title,
            startDate: pRow.start_date,
            endDate: pRow.end_date,
            notes: pRow.notes,
            createdByUid: pRow.created_by_uid,
            createdByName: pRow.created_by_name,
            status: pRow.status,
            sharedWithUids,
            isDeleted: pRow.is_deleted === 1,
            createdAt: pRow.created_at,
            updatedAt: now,
            syncStatus: 'pending',
            version: nextPropVer,
          },
          items: items.map((it) => ({
            id: it.id,
            proposalId: it.proposal_id,
            ownerUid: it.owner_uid,
            ingredientId: it.ingredient_id,
            ingredientNameSnapshot: it.ingredient_name_snapshot,
            unitSnapshot: it.unit_snapshot,
            proposedQuantity: it.proposed_quantity,
            notes: it.notes,
            sortOrder: it.sort_order,
            createdAt: it.created_at,
            updatedAt: it.updated_at,
          })),
        });

        await db.runAsync(
          `INSERT INTO sync_queue (
            id, owner_uid, entity_type, entity_id, parent_id, operation,
            payload_json, status, retry_count, last_error, created_at, updated_at, synced_at
          ) VALUES (?, ?, 'proposal', ?, NULL, 'UPSERT', ?, 'pending', 0, NULL, ?, ?, NULL)`,
          [generateId(), ownerUid, proposalId, propPayload, now, now]
        );
      }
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
