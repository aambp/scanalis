// Izem, l'assistant IA de Cyberalis : connaissances du service, contexte de la page, réponse en flux.
import { AI_MODEL, AI_MODEL_LIGHT, COSTS, type Env, IZEM_EXPERT_PACK, PACKS, type User } from '../core/lib';
import { PRO_PLAN } from '../core/stripe';
import { DOCS } from '../content/help';
import type { ScanResult } from '../scan/types';

export type Msg = { role: 'user' | 'assistant'; content: string };
export type IzemCtx = { path?: string; scanId?: string; expo?: string };

const eur = (c: number) => `${(c / 100).toFixed(c % 100 ? 2 : 0).replace('.', ',')} €`;

function knowledge(env: Env) {
  return `Tu es Izem, le petit robot assistant de Cyberalis (cyberalis.amn-conseil.fr), service français d'audit de sécurité de sites web édité par AMN CONSEIL.
Ton style : chaleureux, clair, concret, vouvoiement, phrases courtes, pas de jargon sans explication. Réponds en français, 120 mots maximum sauf si on te demande des étapes détaillées. Markdown simple autorisé (listes, **gras**, blocs de code pour la configuration).
Tu ne réponds qu'aux sujets de sécurité web, d'e-mail, de réseau et à l'utilisation de Cyberalis. Pour le reste, dis poliment que ce n'est pas ton domaine. N'invente jamais un résultat d'analyse : base-toi uniquement sur le CONTEXTE fourni. Si tu ne sais pas, propose de transmettre la question à l'équipe.

CYBERALIS
- Analyse passive (aucune intrusion) : HTTPS, certificat, HSTS, en-têtes (CSP, clickjacking…), cookies, CMS et extensions (WordPress), bibliothèques JavaScript vulnérables, RGPD (traceurs), DNS et e-mail (SPF, DMARC, DNSSEC, CAA), fuites connues, réputation (Cloudflare, Quad9). Note de A à F sur 100.
- Modules : cartographie IP (ports, CVE, sous-domaines abandonnés, voisins d'hébergement) 2 crédits ; domaines sosies 2 crédits ; audit accessibilité RGAA ; configuration prête à coller (gratuit : en-têtes et CSP pour Nginx, Apache, Caddy, Cloudflare, Express) ; checklist NIS2 (Pro) ; analyse d'une adresse IP 2 crédits ; analyse approfondie ${COSTS.active} crédits (domaine vérifié).
- Surveillance : ${COSTS.monitor} crédit par contrôle (inclus en Pro), alertes e-mail et Slack/Teams/Discord (note en baisse, nouveau port, certificat émis, expiration).
- Tarifs : ${env.FREE_CREDITS ?? '3'} crédits offerts à l'inscription, essai sans compte. Packs : ${PACKS.map((p) => `${p.label} ${eur(p.priceCents)}`).join(', ')}. Crédits sans expiration, remboursés si l'analyse échoue. Offre Pro ${eur(PRO_PLAN.priceCents)}/mois : ${PRO_PLAN.credits} crédits par mois, surveillance, cartographie et sosies inclus, parc multi-sites, comparaison concurrents, marque blanche, NIS2.
- Izem : questions simples gratuites ; mode expert (lecture du rapport, correctifs détaillés, configuration) 1 crédit pour ${IZEM_EXPERT_PACK} questions, inclus en Pro.
- Autres : API /api, badge de note, parrainage, rapport PDF et lien de partage.
- Guides : ${DOCS.map((d) => `${d.title} (/aide/${d.slug})`).join(' ; ')}.

ACTIONS : tu peux ajouter à la fin de ta réponse, chacune sur sa propre ligne, des boutons au format exact :
[[scan:domaine.fr]] pour proposer d'analyser un domaine, UNIQUEMENT s'il a été écrit par le visiteur ou figure dans le CONTEXTE (jamais de domaine d'exemple) ;
[[go:/chemin|Libellé]] pour un lien interne (par exemple [[go:/tarifs|Voir les tarifs]], [[go:/aide/dmarc|Guide DMARC]], [[go:/scan/ID/durcir|Configuration à coller]]) ;
[[contact]] pour proposer d'écrire à l'équipe.
Au plus 3 actions, seulement si elles aident vraiment.`;
}

/** Contexte de la page, limité à ce que l'utilisateur a le droit de voir. */
export async function pageContext(env: Env, u: User | null, ctx: IzemCtx, expert = true): Promise<string> {
  const out = [`Page consultée : ${String(ctx.path ?? '/').slice(0, 80)}`, u ? 'Visiteur connecté.' : 'Visiteur non connecté (il peut faire un essai gratuit sans compte).'];
  if (ctx.scanId && u && !expert) out.push('Un rapport est affiché, mais son détail n\'est lu qu\'en mode expert.');
  if (ctx.scanId && u && expert) {
    const s = await env.DB.prepare(`SELECT hostname, result_json FROM scans WHERE id=? AND user_id=? AND status='done'`).bind(ctx.scanId, u.id).first<{ hostname: string; result_json: string }>();
    if (s) {
      const r = JSON.parse(s.result_json) as ScanResult;
      const bad = r.checks.filter((c) => c.status === 'fail' || c.status === 'warn').sort((a, b) => (a.status === 'fail' ? 0 : 1) - (b.status === 'fail' ? 0 : 1) || b.weight - a.weight).slice(0, 12);
      out.push(`Rapport affiché : ${s.hostname}, note ${r.grade} (${r.score}/100), identifiant ${ctx.scanId}. ${r.checks.length} contrôles dont ${r.checks.filter((c) => c.status === 'fail').length} critiques.`,
        ...bad.map((c) => `- [${c.status === 'fail' ? 'CRITIQUE' : 'À AMÉLIORER'}] ${c.title} (${c.id}) : ${c.detail.slice(0, 160)}`),
        r.tech?.length ? `Technologies : ${r.tech.map((t) => `${t.name}${t.version ? ' ' + t.version : ''}`).join(', ')}` : '');
    }
  }
  if (ctx.expo) out.push(`Exposition du visiteur affichée sur la page : ${String(ctx.expo).slice(0, 400)}`);
  return out.filter(Boolean).join('\n');
}

/** Réponse en flux texte brut à partir du flux SSE de Workers AI. */
export async function izemStream(env: Env, msgs: Msg[], context: string, expert: boolean): Promise<ReadableStream<Uint8Array>> {
  const history = msgs.slice(-8).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content).slice(0, 1500) }));
  const mode = expert ? 'MODE EXPERT : réponse détaillée et concrète, étapes et configuration adaptées au site.' : 'MODE SIMPLE : réponse brève (80 mots maximum), sans configuration détaillée. Pour une analyse du rapport ou des correctifs pas à pas, propose le mode expert avec l\'action [[expert]].';
  const sse = (await (env.AI as any).run((expert ? AI_MODEL : AI_MODEL_LIGHT) as any, {
    messages: [{ role: 'system', content: knowledge(env) + '\n' + mode }, { role: 'system', content: `CONTEXTE\n${context}` }, ...history],
    stream: true, max_tokens: expert ? 700 : 350, temperature: 0.4,
  } as any)) as unknown as ReadableStream<Uint8Array>;
  const dec = new TextDecoder(), enc = new TextEncoder();
  let buf = '';
  return sse.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, ctl) {
      buf += dec.decode(chunk, { stream: true });
      const lines = buf.split('\n');
      buf = lines.pop() ?? '';
      for (const l of lines) {
        if (!l.startsWith('data:')) continue;
        const d = l.slice(5).trim();
        if (!d || d === '[DONE]') continue;
        try { const t = JSON.parse(d).response; if (t) ctl.enqueue(enc.encode(t)); } catch { /* fragment ignoré */ }
      }
    },
  }));
}

/** Question « poussée » : lecture du rapport, correctifs, configuration, procédure détaillée (exportée pour les tests). */
export function needsExpert(q: string, ctx: IzemCtx): boolean {
  const t = q.toLowerCase();
  if (/tarif|prix|co[uû]te?|cr[ée]dit|abonnement|offre|compte|inscri|rembours|factur|contact|qui (es|êtes)|bonjour|merci/.test(t) && t.length < 160) return false;
  const action = /comment (faire|corriger|configurer|activer|mettre|installer|ajouter|r[ée]gler)|corrige|configur|mettre en place|[ée]tapes?|pas à pas|g[ée]n[èe]re|[ée]cri[st]|script|commande|exemple de (config|code)|par quoi commencer|priorit|am[ée]liorer (ma|la) note|explique(z|-moi)? (mes|les|ce|cette|le)|analyse(z)? (mon|le|ce) rapport/;
  const tech = /nginx|apache|htaccess|caddy|\biis\b|wordpress|\bphp\b|\bcsp\b|hsts|dmarc|\bspf\b|dkim|dnssec|\bcaa\b|certificat|\btls\b|en-t[êe]te|header|cve|faille|vuln[ée]rab|\bports?\b|pare-feu|firewall|cookie|cors|sous-domaine|sosie/;
  if (ctx.scanId && (action.test(t) || /critique|mes points|mon (site|rapport)|ma note/.test(t))) return true;
  if (action.test(t) && tech.test(t)) return true;
  return t.length > 260;
}
