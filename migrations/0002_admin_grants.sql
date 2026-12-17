-- Expand uniquement : colonnes additives pour les attributions de crédits par l'admin
ALTER TABLE credit_ledger ADD COLUMN note TEXT;
ALTER TABLE credit_ledger ADD COLUMN granted_by TEXT;
