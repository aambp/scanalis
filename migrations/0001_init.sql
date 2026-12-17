-- Scanalis v1 — schéma initial
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE magic_links (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  used_at INTEGER
);
CREATE INDEX idx_magic_links_email ON magic_links(email);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL
);
CREATE INDEX idx_sessions_user ON sessions(user_id);

-- Grand livre append-only : solde = SUM(delta)
CREATE TABLE credit_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id),
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('welcome','purchase','scan','refund','admin')),
  scan_id TEXT,
  stripe_session_id TEXT UNIQUE,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_ledger_user ON credit_ledger(user_id);
CREATE UNIQUE INDEX idx_ledger_refund_once ON credit_ledger(scan_id) WHERE reason = 'refund';

CREATE TABLE domains (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  hostname TEXT NOT NULL,
  verify_token TEXT NOT NULL,
  verified_at INTEGER,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, hostname)
);

CREATE TABLE scans (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  hostname TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('passive','active')),
  status TEXT NOT NULL CHECK (status IN ('queued','running','done','failed')),
  cost INTEGER NOT NULL,
  score INTEGER,
  grade TEXT,
  result_json TEXT,
  error TEXT,
  share_token TEXT UNIQUE,
  monitor_id TEXT,
  created_at INTEGER NOT NULL,
  finished_at INTEGER
);
CREATE INDEX idx_scans_user ON scans(user_id, created_at DESC);

CREATE TABLE monitors (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  hostname TEXT NOT NULL,
  frequency TEXT NOT NULL CHECK (frequency IN ('daily','weekly')),
  active INTEGER NOT NULL DEFAULT 1,
  last_scan_id TEXT,
  next_run_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, hostname)
);
CREATE INDEX idx_monitors_next ON monitors(active, next_run_at);

CREATE TABLE stripe_events (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  received_at INTEGER NOT NULL
);
