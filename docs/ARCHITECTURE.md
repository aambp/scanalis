# Cyberalis — carte du code

Lire ce fichier en premier : il indique quel fichier ouvrir pour chaque sujet, sans parcourir tout le dépôt.

## Pile

Cloudflare Worker (Hono, TypeScript) · D1 (SQLite) · Containers (moteur approfondi Python) · Workers AI · Browser Rendering · Email Sending · Stripe.
Déploiement : push sur `main` → Workers Builds lance `npm run deploy:prod` (migrations D1 distantes puis `wrangler deploy`). Domaine : cyberalis.amn-conseil.fr (scanalis.amn-conseil.fr redirige).

## Arborescence `src/`

| Dossier | Rôle | Fichiers clés |
|---|---|---|
| `index.ts` | Middlewares (redirection ancien domaine, session, en-têtes), montage des routes, cron | — |
| `core/` | Briques techniques sans page | `lib.ts` (Env, coûts, packs, isAdmin), `credits.ts` (grand livre, débit atomique, remboursement), `auth.ts` (lien magique, Turnstile), `guard.ts` (validation domaine, IP privées), `dns.ts` (DoH JSON), `mail.ts` + `email.ts` (e-mails à la marque), `notify.ts` (Slack/Teams/Discord), `stream.ts` (NDJSON en direct), `stripe.ts` |
| `scan/` | Analyse d'un site | `passive.ts` (orchestration, `fetchHome`), `analyze.ts` (en-têtes, cookies, SPF/DMARC, certificat), `cms.ts`, `privacy.ts` (RGPD), `jslibs.ts` (bibliothèques JS vulnérables), `reputation.ts` (Cloudflare 1.1.1.2, Quad9, Safe Browsing), `takeover.ts` (sous-domaines abandonnés), `grade.ts` (note), `types.ts` (Check, ScanResult, catégories), `run.ts` (analyse facturée d'un utilisateur), `engine.ts` (conteneur approfondi), `ownership.ts` |
| `addons/` | Modules complémentaires d'un rapport | `run.ts` (**débit + travail + recalcul + remboursement : à réutiliser pour tout nouveau module payant**), `infra.ts` (cartographie IP), `lookalike.ts` (sosies), `hardening.ts` (configuration à coller), `nis2.ts`, `izem.ts` (assistant IA : connaissances, contexte de page, flux), `a11y.ts` (RGAA), `exposure.ts` (IP du visiteur) |
| `watch/` | Surveillance planifiée | `monitor.ts` (cron horaire), `diff.ts` (comparaison de deux analyses), `ct.ts` (certificats émis, ports InternetDB) |
| `routes/` | Pages et API (une sous-app Hono par fichier) | `_shared.ts` (page, flash, needUser, types), `public.ts`, `auth.ts`, `account.ts`, `scans.ts`, `addons.ts`, `pro.ts` (offre Pro, IA, parc, comparer, rapport mensuel), `growth.ts` (essai, badge, parrainage, API v1, webhooks), `admin.ts`, `hooks.ts` (Stripe, rappel moteur), `izem.ts` (`/api/izem` en flux, `/api/izem/contact`) |
| `ui/` | Rendu HTML | `layout.ts` (en-tête, pied de page), `landing.ts` (accueil, tarifs, fonctionnalités), `report.ts` (rapport), `css.ts`, `client.ts` (tout le JS navigateur), `icons.ts`, `izem.ts` (mascotte SVG + fenêtre de discussion ; code navigateur écrit comme une vraie fonction TS sérialisée), `index.ts` (exports) |
| `content/` | Textes | `help.ts` (guides SEO), `legal.ts` |

`engine/` : conteneur Python (TLS, naabu, fichiers sensibles, nuclei) qui rappelle `/internal/engine/:id` avec un jeton par analyse.

## Données (D1)

Migrations `migrations/000N_*.sql`, toujours **additives** (expand) : une nouvelle colonne à côté de l'ancienne, jamais de renommage ni suppression dans la même livraison.
Tables : `users` (plan Pro, marque), `sessions`, `magic_links`, `credit_ledger` (append-only, solde = SUM), `scans` (result_json = ScanResult complet), `monitors` (+ `webhook_url`, `ct_seen_at`), `domains` (preuve de propriété), `api_keys`, `badges`, `anon_scans` (quotas anonymes et IA), `ai_explanations` (cache), `stripe_events`.

## Ajouter…

- **un contrôle passif** : une fonction qui renvoie `Check` dans `scan/`, appelée depuis `passive.ts`. Identifiant stable (utilisé par la comparaison, l'aide `content/help.ts` et `addons/nis2.ts`).
- **un module payant sur un rapport** : `runAddon(env, u, scanId, { cost, label, work })` dans `addons/`, route + `/stream` dans `routes/addons.ts`, bouton `toolBtn` dans `ui/report.ts`.
- **une alerte de surveillance** : `watch/diff.ts` (comparaison) ou `watch/monitor.ts`.
- **une page** : route dans le fichier `routes/` du domaine, rendu via `page(c, titre, html, statut, onglet)`.

## Izem

Actions renvoyées par l'IA en fin de réponse : `[[scan:domaine]]`, `[[go:/chemin|Libellé]]`, `[[contact]]` (rendues en boutons). Règle de facturation : **sans IA = gratuit, IA Cloudflare = payant**. `addons/izem-faq.ts` (`freeAnswer`) répond d'abord sans IA : FAQ du service, guides `content/help.ts` (avec la configuration par serveur), lecture directe du rapport. Sinon l'IA (Llama 70B) répond après consentement (`[[consent]]`) : 1 crédit débité toutes les `IZEM_AI_PACK` questions (compteur `@izem-ai`), remboursé si l'IA échoue, illimité Pro/admin, réservé aux comptes. `[[ai]]` sous une réponse gratuite permet de demander une réponse IA. Quota IA journalier (`@izem`) : 60 connecté, 300 Pro/admin. Le contexte d'un rapport n'est envoyé que s'il appartient à l'utilisateur.

## Pièges connus

- `ui/client.ts` est du JS dans un gabarit TS : pas de barre oblique inverse, pas d'accent grave, pas de `${`. Vérifier avec `npx tsx scripts/check-client.mts`.
- Ne rien calculer de daté au chargement du module (horloge à 0 sur Workers) : passer par une fonction.
- Super admin : `ADMIN_EMAILS` (crédits illimités, Pro). Contact affiché : `CONTACT_EMAIL` sinon premier admin.
- Secrets à saisir dans Cloudflare : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `TURNSTILE_SECRET`, `GSB_KEY` (facultatif), `RESEND_API_KEY` (secours).

## Vérifier

`npx tsc --noEmit` · `npm test` · `npx tsx scripts/check-client.mts` · dev local : `npx wrangler dev -c wrangler.local.jsonc --enable-containers=false` (liens de connexion dans `.wrangler/tmp/email/`).
