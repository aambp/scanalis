// Gabarit HTML des e-mails Cyberalis (tables + styles en ligne : compatible Gmail, Outlook, Apple Mail)
import type { Env } from './lib';

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export type MailContent = {
  preheader: string;           // aperçu affiché dans la liste des e-mails
  title: string;
  intro: string;               // HTML autorisé (contenu interne uniquement)
  button?: { label: string; url: string };
  body?: string;               // HTML autorisé
  note?: string;               // petit texte gris sous le bouton
  tone?: 'default' | 'alert' | 'success';
};

export function emailHtml(env: Env, m: MailContent) {
  const accent = m.tone === 'alert' ? '#e5484d' : m.tone === 'success' ? '#18b884' : '#14b8a6';
  const logo = `${env.APP_URL}/email-logo.png`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light only"><title>${esc(m.title)}</title></head>
<body style="margin:0;padding:0;background:#eef2f8;-webkit-font-smoothing:antialiased">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(m.preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef2f8;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0d1830">
<tr><td style="background:#0b1530;background-image:linear-gradient(135deg,#0b1530 0%,#15254a 55%,#0f5e63 100%);border-radius:18px 18px 0 0;padding:26px 32px">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="vertical-align:middle"><img src="${logo}" width="40" height="40" alt="" style="display:block;border:0"></td>
    <td style="vertical-align:middle;padding-left:12px"><div style="font-size:20px;font-weight:800;color:#ffffff;letter-spacing:-.3px">Cyber<span style="color:#2ad4c0">alis</span></div>
    <div style="font-size:10px;font-weight:700;color:#2ad4c0;letter-spacing:2px;text-transform:uppercase;margin-top:2px">Radar de sécurité web</div></td>
  </tr></table>
</td></tr>
<tr><td style="background:${accent};height:3px;line-height:3px;font-size:0">&nbsp;</td></tr>
<tr><td style="background:#ffffff;padding:34px 32px 30px;border-radius:0 0 18px 18px;box-shadow:0 10px 30px rgba(20,40,80,.08)">
  <h1 style="margin:0 0 14px;font-size:22px;line-height:1.3;font-weight:800;color:#0d1830">${esc(m.title)}</h1>
  <div style="font-size:15px;line-height:1.65;color:#3b4a66">${m.intro}</div>
  ${m.button ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:26px 0 8px"><tr><td style="border-radius:12px;background:#14b8a6;background-image:linear-gradient(135deg,#2ad4c0,#2a9fd6)">
    <a href="${esc(m.button.url)}" style="display:inline-block;padding:14px 28px;font-size:15px;font-weight:800;color:#04121c;text-decoration:none;border-radius:12px">${esc(m.button.label)} &rarr;</a></td></tr></table>` : ''}
  ${m.note ? `<p style="margin:10px 0 0;font-size:13px;line-height:1.55;color:#6b7a94">${m.note}</p>` : ''}
  ${m.body ? `<div style="margin-top:22px;font-size:14px;line-height:1.6;color:#3b4a66">${m.body}</div>` : ''}
</td></tr>
<tr><td style="padding:22px 32px 0;text-align:center;font-size:12px;line-height:1.6;color:#7b89a3">
  Cyberalis — un service <b>AMN CONSEIL</b> · Les Ulis, France<br>
  <a href="${env.APP_URL}" style="color:#0f9f92;text-decoration:none">cyberalis.amn-conseil.fr</a> · <a href="${env.APP_URL}/aide" style="color:#0f9f92;text-decoration:none">Centre d'aide</a> · <a href="${env.APP_URL}/confidentialite" style="color:#0f9f92;text-decoration:none">Confidentialité</a>
</td></tr>
</table></td></tr></table></body></html>`;
}

/** Tableau de sites (bilan mensuel, alertes). */
export function sitesTable(rows: { host: string; grade?: string | null; score?: number | null; delta?: string; url?: string }[]) {
  const col: Record<string, string> = { A: '#18b884', B: '#6fae2f', C: '#d6a51a', D: '#ea7a1f', E: '#e5484d', F: '#b3123a' };
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e3e8f2;border-radius:12px;border-collapse:separate;overflow:hidden">
${rows.map((r, i) => `<tr><td style="padding:12px 14px;${i ? 'border-top:1px solid #e3e8f2;' : ''}width:40px"><span style="display:inline-block;width:32px;height:32px;line-height:32px;text-align:center;border-radius:9px;background:${col[r.grade ?? ''] ?? '#9aa6bb'};color:#fff;font-weight:800;font-family:Menlo,monospace">${esc(r.grade ?? '?')}</span></td>
<td style="padding:12px 6px;${i ? 'border-top:1px solid #e3e8f2;' : ''}font-weight:700;color:#0d1830">${esc(r.host)}<div style="font-weight:400;font-size:12px;color:#6b7a94">${r.score ?? '—'}/100${r.delta ? ' · ' + esc(r.delta) : ''}</div></td>
<td style="padding:12px 14px;${i ? 'border-top:1px solid #e3e8f2;' : ''}text-align:right">${r.url ? `<a href="${esc(r.url)}" style="color:#0f9f92;font-weight:700;text-decoration:none;font-size:13px">Rapport</a>` : ''}</td></tr>`).join('')}</table>`;
}
