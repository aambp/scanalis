-- Expand uniquement (additif) : parrainage, badges, clés API, webhooks, essais anonymes
ALTER TABLE users ADD COLUMN referral_code TEXT;
ALTER TABLE users ADD COLUMN referred_by TEXT;
CREATE UNIQUE INDEX idx_users_referral ON users(referral_code) WHERE referral_code IS NOT NULL;

ALTER TABLE monitors ADD COLUMN webhook_url TEXT;

CREATE TABLE badges (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  hostname TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (user_id, hostname)
);

CREATE TABLE api_keys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  key_hash TEXT NOT NULL UNIQUE,
  prefix TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  last_used_at INTEGER,
  revoked_at INTEGER
);
CREATE INDEX idx_api_keys_user ON api_keys(user_id);

CREATE TABLE anon_scans (
  ip_hash TEXT NOT NULL,
  hostname TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX idx_anon_ip ON anon_scans(ip_hash, created_at);
