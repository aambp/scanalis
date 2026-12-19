-- Expand (additif) : surveillance des certificats émis (Certificate Transparency)
ALTER TABLE monitors ADD COLUMN ct_seen_at INTEGER; -- dernier certificat vu (ms), NULL = jamais contrôlé
