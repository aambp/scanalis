// Checklist NIS2 (directive UE 2022/2555, article 21.2) : mesures croisées avec les contrôles techniques du rapport.
import type { Check, ScanResult, Status } from '../scan/types';

export type Nis2Item = { ref: string; title: string; why: string; checks: string[]; org: string[] };
export type Nis2Row = Nis2Item & { status: Status | 'todo'; evidence: Check[] };

export const NIS2: Nis2Item[] = [
  { ref: 'a', title: 'Analyse des risques et politique de sécurité', why: 'Connaître sa surface exposée et formaliser une politique.', checks: ['infra-map', 'infra-subs', 'securitytxt'],
    org: ['Politique de sécurité écrite et validée par la direction', 'Inventaire des actifs et analyse de risques annuelle'] },
  { ref: 'b', title: 'Gestion des incidents', why: 'Détecter, signaler (alerte CSIRT sous 24 h) et traiter les incidents.', checks: ['securitytxt', 'reputation', 'breaches'],
    org: ['Procédure de signalement à l\'ANSSI (24 h / 72 h / 1 mois)', 'Contacts d\'urgence et journalisation conservée 6 mois minimum'] },
  { ref: 'c', title: 'Continuité d\'activité et gestion de crise', why: 'Sauvegardes, plan de reprise, gestion de crise.', checks: [],
    org: ['Sauvegardes hors ligne testées régulièrement', 'Plan de continuité / reprise d\'activité documenté et exercé'] },
  { ref: 'd', title: 'Sécurité de la chaîne d\'approvisionnement', why: 'Maîtriser les fournisseurs et composants tiers.', checks: ['js-libs', 'infra-providers', 'infra-shared'],
    org: ['Clauses de sécurité dans les contrats fournisseurs', 'Liste des prestataires ayant accès au SI'] },
  { ref: 'e', title: 'Développement, maintenance et gestion des vulnérabilités', why: 'Mises à jour et correction des failles connues.', checks: ['wp-core', 'wp-plugins', 'php', 'cms', 'js-libs', 'infra-cves', 'infra-takeover', 'nuclei', 'files', 'vulns'],
    org: ['Processus de veille et d\'application des correctifs', 'Revue de sécurité avant mise en production'] },
  { ref: 'f', title: 'Évaluation de l\'efficacité des mesures', why: 'Mesurer et contrôler régulièrement.', checks: ['monitoring'],
    org: ['Audit ou test d\'intrusion annuel', 'Indicateurs de sécurité suivis par la direction'] },
  { ref: 'g', title: 'Cyberhygiène et formation', why: 'Bonnes pratiques de base et sensibilisation.', checks: ['csp', 'clickjacking', 'cookies', 'spf', 'dmarc', 'brand-lookalike'],
    org: ['Sensibilisation annuelle au hameçonnage', 'Formation des dirigeants (obligation NIS2)'] },
  { ref: 'h', title: 'Cryptographie et chiffrement', why: 'Chiffrer les échanges et gérer les certificats.', checks: ['https', 'redirect', 'hsts', 'certificate', 'mixed', 'tls-old', 'tls13', 'tls-ciphers', 'cert-chain'],
    org: ['Politique de chiffrement des données sensibles au repos'] },
  { ref: 'i', title: 'Contrôle d\'accès et gestion des actifs', why: 'Limiter qui accède à quoi.', checks: ['infra-ports', 'ports', 'infra-subs', 'cors'],
    org: ['Revue des comptes et des droits (départs, prestataires)', 'Comptes administrateurs séparés et nominatifs'] },
  { ref: 'j', title: 'Authentification forte et communications sécurisées', why: 'MFA et canaux d\'échange protégés.', checks: ['dnssec', 'caa', 'dmarc'],
    org: ['Double authentification sur la messagerie, le VPN et les outils d\'administration', 'Messagerie de crise sécurisée'] },
];

const WORST: (Status | 'todo')[] = ['fail', 'warn', 'pass', 'info', 'todo'];

export function evaluateNis2(r: ScanResult, monitored: boolean): Nis2Row[] {
  const byId = new Map(r.checks.map((c) => [c.id, c]));
  return NIS2.map((it) => {
    const evidence = it.checks.flatMap((id) => {
      if (id === 'monitoring') return [{ id, category: 'exposure', title: 'Surveillance continue Cyberalis', status: monitored ? 'pass' : 'warn', weight: 0, detail: monitored ? 'Surveillance automatique active sur ce domaine.' : 'Aucune surveillance automatique active.' } as Check];
      const c = byId.get(id) ?? r.checks.find((x) => x.id.startsWith(id + '-'));
      return c ? [c] : [];
    });
    const st = evidence.filter((c) => c.status !== 'info').map((c) => c.status);
    const status = st.length ? WORST.find((w) => st.includes(w as Status))! : 'todo';
    return { ...it, status, evidence };
  });
}
