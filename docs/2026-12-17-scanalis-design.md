# Scanalis — conception v1 (2026-12-17)

Version de référence : doc du projet claude.ai « plateforme qui permet de vérifier la sécurité d'un site » (même nom de fichier).

## Résumé
- Worker Hono + D1 : comptes (lien magique), crédits (grand livre), Stripe, analyse passive, surveillance (Cron).
- Étape 2 : Cloudflare Container `scanalis-engine` (nuclei critical/high/medium, testssl.sh, top ports) via Queue, réservé aux domaines vérifiés (TXT `_scanalis.<domaine>` ou `/.well-known/scanalis-verify.txt`).
- Tarifs : 3 crédits offerts ; 20 cr = 9 €, 100 cr = 39 €, 500 cr = 149 €. Passive 1 cr, approfondie 5 cr, surveillance 1 cr/contrôle.
- Inspiration : cds-snc/scan-websites (MIT) — un runner conteneurisé par outil, sortie JSON normalisée ; axe-core (accessibilité) en option future.
- Contract/migrations : D1 en expand/contract (voir amn-dev-process).
