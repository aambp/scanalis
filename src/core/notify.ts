// Alertes vers Slack, Microsoft Teams, Discord ou tout webhook JSON générique.
export type Alert = { title: string; lines: string[]; link?: string; level?: 'alert' | 'info' };

export type Platform = 'slack' | 'discord' | 'teams' | 'generic';

export function platformOf(url: string): Platform {
  const h = new URL(url).hostname;
  if (h === 'hooks.slack.com') return 'slack';
  if (/(^|\.)discord(app)?\.com$/.test(h)) return 'discord';
  if (/\.webhook\.office\.com$|\.logic\.azure\.com$|\.powerautomate\.com$|\.powerplatform\.com$/.test(h)) return 'teams';
  return 'generic';
}

/** Corps du message adapté à la plateforme (exporté pour les tests). */
export function payloadFor(p: Platform, a: Alert): unknown {
  const text = [a.title, ...a.lines, a.link ?? ''].filter(Boolean).join('\n');
  const color = a.level === 'info' ? 0x2ad4c0 : 0xff4d6d;
  switch (p) {
    case 'slack':
      return { text, blocks: [
        { type: 'header', text: { type: 'plain_text', text: a.title.slice(0, 150) } },
        { type: 'section', text: { type: 'mrkdwn', text: a.lines.map((l) => `• ${l}`).join('\n').slice(0, 2900) || ' ' } },
        ...(a.link ? [{ type: 'actions', elements: [{ type: 'button', text: { type: 'plain_text', text: 'Voir le rapport' }, url: a.link }] }] : []),
      ] };
    case 'discord':
      return { content: null, embeds: [{ title: a.title.slice(0, 256), description: a.lines.map((l) => `• ${l}`).join('\n').slice(0, 4000), url: a.link, color }] };
    case 'teams':
      return { type: 'message', text, attachments: [{ contentType: 'application/vnd.microsoft.card.adaptive', content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json', type: 'AdaptiveCard', version: '1.4',
        body: [{ type: 'TextBlock', size: 'Medium', weight: 'Bolder', text: a.title, wrap: true }, ...a.lines.map((l) => ({ type: 'TextBlock', text: `• ${l}`, wrap: true, spacing: 'Small' }))],
        actions: a.link ? [{ type: 'Action.OpenUrl', title: 'Voir le rapport', url: a.link }] : [],
      } }] };
    default:
      return { text, content: text, title: a.title, lines: a.lines, url: a.link };
  }
}

export async function notify(url: string, a: Alert) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payloadFor(platformOf(url), a)), signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`webhook ${r.status}`);
}
