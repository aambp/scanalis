-- Expand (additif) : surveillance de disponibilité, incidents, notifications push
CREATE TABLE uptime_monitors (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  interval_min INTEGER NOT NULL DEFAULT 5,      -- 1 (Pro) ou 5
  keyword TEXT,                                 -- mot attendu dans la page (facultatif)
  status TEXT NOT NULL DEFAULT 'unknown',       -- up | down | unknown
  last_change_at INTEGER,
  webhook_url TEXT,
  public_slug TEXT UNIQUE,                      -- page de statut publique /statut/:slug
  active INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_uptime_user ON uptime_monitors(user_id);
CREATE TABLE uptime_checks (
  monitor_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  ok INTEGER NOT NULL,
  ms INTEGER,
  code INTEGER
);
CREATE INDEX idx_uptime_checks ON uptime_checks(monitor_id, at);
CREATE TABLE uptime_incidents (
  id TEXT PRIMARY KEY,
  monitor_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  reason TEXT
);
CREATE INDEX idx_uptime_incidents ON uptime_incidents(monitor_id, started_at);
CREATE TABLE push_subscriptions (
  endpoint TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  p256dh TEXT,
  auth TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_push_user ON push_subscriptions(user_id);
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT,
  seen INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_notif_user ON notifications(user_id, created_at);
CREATE TABLE settings (k TEXT PRIMARY KEY, v TEXT NOT NULL);
