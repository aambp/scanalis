# Cyberalis

SaaS AMN CONSEIL de vérification de la sécurité d'un site web : note A→F, correctifs copiables, surveillance continue, crédits payants et offre Pro (Stripe).
**Carte du code : [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)** (à lire avant toute modification). Spec initiale : `docs/2026-12-17-scanalis-design.md`.

## Démarrer en local
```bash
npm i
npx wrangler d1 migrations apply scanalis --local -c wrangler.local.jsonc
npx wrangler dev -c wrangler.local.jsonc --enable-containers=false   # liens de connexion dans .wrangler/tmp/email/
npm test && npx tsc --noEmit && npx tsx scripts/check-client.mts
```

## Déployer
Push sur `main` : Workers Builds exécute `npm run deploy:prod` (migrations D1 distantes puis `wrangler deploy`).
Secrets (`npx wrangler secret put …`) : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `TURNSTILE_SECRET`, `GSB_KEY` (Google Safe Browsing, facultatif), `HIBP_API_KEY` (facultatif, Have I Been Pwned à la place de XposedOrNot), `RESEND_API_KEY` (secours e-mail).
Webhook Stripe : `https://cyberalis.amn-conseil.fr/stripe/webhook` (`checkout.session.completed`, `invoice.paid`).

## Fonctionnalités
- **Analyse passive** : HTTPS, en-têtes, cookies, CMS et extensions, bibliothèques JS vulnérables, RGPD, DNS et e-mail, fuites connues, réputation (Cloudflare 1.1.1.2, Quad9, Safe Browsing).
- **Modules du rapport** : cartographie IP (ports, CVE, sous-domaines abandonnés), domaines sosies, accessibilité RGAA, configuration prête à coller (CSP déduite de la page), checklist NIS2 (Pro), explications IA.
- **Surveillance** : comparaison avec l'analyse précédente, nouveaux ports, certificats émis (CT), alertes e-mail + Slack / Teams / Discord, rapport mensuel.
- **Compte** : crédits sans expiration, offre Pro, parc multi-sites, comparaison concurrents, marque blanche, API `/api/v1`, badge, parrainage, super admin `/admin`.

## À faire
- Clés Stripe à saisir pour activer les paiements.
- Version anglaise.
- Vérifier les conditions d'usage commercial de Shodan InternetDB.
