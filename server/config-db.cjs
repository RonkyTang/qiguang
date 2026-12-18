const { mkdirSync } = require('node:fs');
const { dirname } = require('node:path');
const { DatabaseSync } = require('node:sqlite');

function createConfigDb(file) {
  mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    CREATE TABLE IF NOT EXISTS app_config (
      scope TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  const read = db.prepare('SELECT value FROM app_config WHERE scope = ?');
  const write = db.prepare(`
    INSERT INTO app_config(scope, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(scope) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);
  return {
    get(scope) { const row = read.get(scope); if (!row) return null; try { return JSON.parse(row.value); } catch { return null; } },
    set(scope, value) { write.run(scope, JSON.stringify(value)); },
    close() { db.close(); },
  };
}
module.exports = { createConfigDb };
