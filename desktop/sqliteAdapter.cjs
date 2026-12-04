const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

/**
 * Chuẩn hóa tham số SQLite để tương thích với node:sqlite DatabaseSync.
 * Chuyển undefined -> null và boolean -> 1/0.
 */
function normalizeParams(params = []) {
  return params.map((value) => {
    if (value === undefined) return null;
    if (typeof value === 'boolean') return value ? 1 : 0;
    return value;
  });
}

/**
 * Chuyển bản ghi null-prototype từ node:sqlite thành plain object an toàn qua IPC.
 */
function toPlainRow(row) {
  if (row == null) return null;
  return { ...row };
}

/**
 * Tạo adapter SQLite lưu trữ trực tiếp vào tệp local trên Windows (%APPDATA%).
 */
function createDesktopSqliteAdapter(dbFilePath) {
  fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
  const db = new DatabaseSync(dbFilePath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  let closed = false;

  const ensureOpen = () => {
    if (closed) {
      throw new Error('Kết nối SQLite desktop đã được đóng.');
    }
  };

  return {
    dbPath: dbFilePath,

    exec(sql) {
      ensureOpen();
      db.exec(String(sql));
      return { ok: true };
    },

    run(sql, params = []) {
      ensureOpen();
      const stmt = db.prepare(String(sql));
      const result = stmt.run(...normalizeParams(params));
      return {
        changes: Number(result.changes ?? 0),
        lastInsertRowId: Number(result.lastInsertRowid ?? 0),
      };
    },

    getFirst(sql, params = []) {
      ensureOpen();
      const stmt = db.prepare(String(sql));
      const row = stmt.get(...normalizeParams(params));
      return toPlainRow(row);
    },

    getAll(sql, params = []) {
      ensureOpen();
      const stmt = db.prepare(String(sql));
      const rows = stmt.all(...normalizeParams(params));
      return rows.map((row) => ({ ...row }));
    },

    close() {
      if (!closed) {
        closed = true;
        db.close();
      }
    },
  };
}

module.exports = {
  createDesktopSqliteAdapter,
  normalizeParams,
};
