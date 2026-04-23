import Database from 'better-sqlite3'

let _db = null

export function isDbReady() {
  return _db !== null
}

export function getDb() {
  if (!_db) throw new Error('Database not initialized. Call initDb(path) first.')
  return _db
}

export function initDb(filePath) {
  if (_db) {
    _db.close()
    _db = null
  }

  _db = new Database(filePath)
  _db.pragma('journal_mode = WAL')
  _db.pragma('foreign_keys = ON')

  _db.exec(`
CREATE TABLE IF NOT EXISTS objectives (
  slug TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  default_version_id TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS versions (
  id TEXT PRIMARY KEY,
  objective_slug TEXT NOT NULL REFERENCES objectives(slug),
  version INTEGER NOT NULL,
  label TEXT,
  model TEXT NOT NULL DEFAULT '',
  system_blocks TEXT NOT NULL DEFAULT '[]',
  seed_chat TEXT NOT NULL DEFAULT '[]',
  think INTEGER NOT NULL DEFAULT 0,
  options TEXT NOT NULL DEFAULT '{}',
  committed_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS test_cases (
  id TEXT PRIMARY KEY,
  objective_slug TEXT NOT NULL REFERENCES objectives(slug),
  name TEXT NOT NULL,
  input_blocks TEXT NOT NULL DEFAULT '[]'
);

CREATE TABLE IF NOT EXISTS drafts (
  objective_slug TEXT PRIMARY KEY REFERENCES objectives(slug),
  model TEXT,
  system_blocks TEXT NOT NULL DEFAULT '[]',
  seed_chat TEXT NOT NULL DEFAULT '[]',
  think INTEGER NOT NULL DEFAULT 0,
  options TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  objective_slug TEXT NOT NULL REFERENCES objectives(slug),
  version_id TEXT REFERENCES versions(id),
  caller_id TEXT,
  input TEXT,
  output TEXT,
  tokens_in INTEGER,
  tokens_out INTEGER,
  logprobs TEXT,
  think_content TEXT,
  think_tokens INTEGER,
  latency_ms INTEGER,
  created_at TEXT NOT NULL
);
`)

  try { _db.exec('ALTER TABLE runs ADD COLUMN test_case_id TEXT') } catch {}

  _db.prepare(`UPDATE versions SET model = model || ':latest' WHERE model != '' AND model NOT LIKE '%:%'`).run()
  _db.prepare(`UPDATE drafts SET model = model || ':latest' WHERE model IS NOT NULL AND model != '' AND model NOT LIKE '%:%'`).run()

  return _db
}
