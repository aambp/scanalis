-- Expand (additif) : offre Pro, marque blanche, explications IA
ALTER TABLE users ADD COLUMN plan TEXT;            -- NULL = gratuit, 'pro'
ALTER TABLE users ADD COLUMN plan_until INTEGER;   -- échéance (ms), NULL = sans fin
ALTER TABLE users ADD COLUMN plan_source TEXT;     -- 'admin' | 'stripe'
ALTER TABLE users ADD COLUMN stripe_customer TEXT;
ALTER TABLE users ADD COLUMN brand_name TEXT;
ALTER TABLE users ADD COLUMN brand_color TEXT;
ALTER TABLE users ADD COLUMN brand_logo TEXT;

CREATE TABLE ai_explanations (
  scan_id TEXT NOT NULL,
  check_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (scan_id, check_id)
);
CREATE INDEX idx_ai_user ON ai_explanations(user_id, created_at);
