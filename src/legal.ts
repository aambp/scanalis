import { html } from 'hono/html';

const ED = html`<p><b>AMN CONSEIL</b>, SASU au capital de 1 000 €, RCS Evry 988 243 515, siège aux Ulis (91940), France. Contact : <a href="mailto:aam@amn-conseil.fr">aam@amn-conseil.fr</a>.</p>`;

export const mentions = html`<div class="card"><div class="k">Informations légales</div><h1 style="font-size:32px">Mentions légales</h1>
<h2>Éditeur</h2>${ED}<p>Directeur de la publication : le Président d'AMN CONSEIL.</p>
<h2>Hébergement</h2><p>Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis — <a href="https://www.cloudflare.com" rel="noopener">cloudflare.com</a>. Base de données hébergée en Europe de l'Ouest.</p>
<h2>Propriété intellectuelle</h2><p>Le site, sa marque Cyberalis et ses contenus sont la propriété d'AMN CONSEIL. Toute reproduction sans autorisation est interdite.</p></div>`;

export const confidentialite = html`<div class="card"><div class="k">RGPD</div><h1 style="font-size:32px">Politique de confidentialité</h1>
<h2>Responsable du traitement</h2>${ED}
<h2>Données collectées</h2><p>Adresse e-mail (connexion), historique des analyses (domaines analysés, résultats), crédits et achats (le paiement est traité par Stripe : nous ne voyons jamais votre carte), adresse IP sous forme hachée pour limiter les essais gratuits, journaux techniques.</p>
<h2>Finalités et bases légales</h2><p>Fourniture du service (exécution du contrat), facturation (obligation légale), prévention des abus (intérêt légitime), e-mails d'alerte que vous activez (consentement / contrat).</p>
<h2>Durées de conservation</h2><p>Compte et analyses : tant que le compte est actif, puis 3 ans. Pièces comptables : 10 ans. Essais anonymes : 24 heures.</p>
<h2>Destinataires et sous-traitants</h2><p>Cloudflare (hébergement, envoi des e-mails, IA), Stripe (paiement). Certains peuvent traiter des données hors de l'UE dans le cadre des clauses contractuelles types de la Commission européenne.</p>
<h2>Vos droits</h2><p>Accès, rectification, effacement, limitation, opposition et portabilité : écrivez à <a href="mailto:aam@amn-conseil.fr">aam@amn-conseil.fr</a>. Vous pouvez saisir la CNIL (<a href="https://www.cnil.fr" rel="noopener">cnil.fr</a>).</p>
<h2>Cookies</h2><p>Un seul cookie technique de session (connexion) et un cookie de parrainage de 30 jours. Aucun traceur publicitaire ni mesure d'audience tierce.</p></div>`;

export const cgu = html`<div class="card"><div class="k">Conditions</div><h1 style="font-size:32px">Conditions générales d'utilisation et de vente</h1>
<h2>1. Objet</h2><p>Cyberalis, édité par AMN CONSEIL, analyse la configuration de sécurité de sites web et fournit des recommandations. ${ED}</p>
<h2>2. Analyses passives</h2><p>L'analyse passive consulte uniquement des informations publiques (page d'accueil, en-têtes, DNS, journaux de certificats), comme le ferait un navigateur. Elle peut viser tout site.</p>
<h2>3. Analyses approfondies</h2><p>L'analyse approfondie (ports, fichiers sensibles, vulnérabilités connues) n'est possible que sur un domaine dont l'utilisateur a prouvé le contrôle. L'utilisateur garantit être autorisé à faire tester ce domaine et assume seul les conséquences d'une analyse lancée sans droit (article 323-1 du Code pénal). Aucune exploitation de faille n'est réalisée.</p>
<h2>4. Crédits et prix</h2><p>Les analyses consomment des crédits achetés par packs, payables par carte via Stripe. Prix en euros TTC. Les crédits n'expirent pas. Une analyse échouée est remboursée automatiquement en crédits. L'offre Pro est un abonnement mensuel résiliable à tout moment, effectif à la fin de la période payée.</p>
<h2>5. Droit de rétractation</h2><p>Le service étant fourni immédiatement à la demande de l'utilisateur, celui-ci renonce expressément à son droit de rétractation pour les crédits utilisés (article L221-28 du Code de la consommation). Les crédits non utilisés peuvent être remboursés sur demande dans les 14 jours suivant l'achat.</p>
<h2>6. Responsabilité</h2><p>Les résultats sont fournis à titre indicatif : une bonne note ne garantit pas l'absence de faille, et les correctifs proposés doivent être testés avant mise en production. AMN CONSEIL est tenue d'une obligation de moyens.</p>
<h2>7. Données personnelles</h2><p>Voir la <a href="/confidentialite">politique de confidentialité</a>.</p>
<h2>8. Droit applicable</h2><p>Droit français. À défaut d'accord amiable, tribunaux compétents du ressort du siège d'AMN CONSEIL, sous réserve des règles protectrices du consommateur (médiation de la consommation possible).</p>
<p class="mut small">Version du 18 décembre 2026.</p></div>`;
