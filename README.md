# Scanalis

SaaS AMN CONSEIL de vérification de la sécurité d'un site web — note A→F, correctifs copiables, crédits payants (Stripe).
Spec : `docs/2026-12-17-scanalis-design.md`.

## Stack
Cloudflare Worker (Hono) + D1 · Stripe Checkout (API REST, sans SDK) · Resend (lien magique) · Cron (surveillance).
Analyse approfondie (étape 2) : Cloudflare Container (nuclei, testssl.sh, ports) — pas encore livrée.

## Démarrer
```bash
npm i
cp .dev.vars.example .dev.vars        # sans RESEND_API_KEY, le lien magique s'affiche dans la console
npm run db:local
npm run dev                            # http://localhost:8787
npm test
```

## Déployer
```bash
D1 `scanalis` déjà créée (ed4536b8-…, WEUR)
npm run db:remote
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_WEBHOOK_SECRET
npx wrangler secret put TURNSTILE_SECRET   # + var TURNSTILE_SITEKEY (optionnel)
npm run deploy:prod                    # = migrations D1 remote + deploy (commande Workers Builds)
```
Webhook Stripe : `https://scanalis.amn-conseil.fr/stripe/webhook`, événement `checkout.session.completed`.

## Crédits
Grand livre append-only `credit_ledger` (solde = SUM). Débit atomique avec la création du scan (batch D1), remboursement unique en cas d'échec (index unique), achats idempotents (`stripe_session_id` unique + `stripe_events`).

## Tester une vraie analyse en local (Node)
`npx tsx scripts/live.mts`

## TODO
- Étape 2 : container `scanalis-engine` (nuclei -severity critical,high,medium, testssl.sh, top ports) + Queue.
- Option : audit accessibilité axe-core (RGAA), inspiré de cds-snc/scan-websites.
- CGU définitives, mentions légales, validation prix TTC.
