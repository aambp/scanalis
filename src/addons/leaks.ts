// Fuites de données : e-mail du compte via XposedOrNot (gratuit) ou Have I Been Pwned si HIBP_API_KEY est défini ; mots de passe via Pwned Passwords (gratuit, k-anonymat).
import type { Env } from '../core/lib';

export type Breach = { name: string; title: string; domain: string; date: string; count: number; classes: string[]; verified: boolean; sensitive: boolean };
export type LeakResult = { ok: true; breaches: Breach[]; source: string } | { ok: false; error: 'bad-key' | 'rate' | 'down' };

const UA = 'Cyberalis-AMN-CONSEIL';

const FR: Record<string, string> = {
  'Email addresses': 'Adresses e-mail', Passwords: 'Mots de passe', Usernames: "Noms d'utilisateur", Names: 'Noms', 'Phone numbers': 'Numéros de téléphone',
  'Physical addresses': 'Adresses postales', 'Dates of birth': 'Dates de naissance', 'IP addresses': 'Adresses IP', Genders: 'Genre', 'Geographic locations': 'Localisation',
  'Credit cards': 'Cartes bancaires', 'Partial credit card data': 'Données partielles de carte bancaire', 'Password hints': 'Indices de mot de passe',
  'Social media profiles': 'Profils de réseaux sociaux', 'Job titles': 'Postes', Employers: 'Employeurs', 'Security questions and answers': 'Questions secrètes',
  'Bank account numbers': 'Comptes bancaires', 'Government issued IDs': "Pièces d'identité", 'Auth tokens': 'Jetons de connexion', 'Website activity': 'Activité sur le site',
  'Device information': 'Informations sur les appareils', 'Purchases': 'Achats', 'Private messages': 'Messages privés', 'Spoken languages': 'Langues', Salutations: 'Civilité',
};
export const frClass = (c: string) => FR[c] ?? c;
/** Données dont la fuite impose d'agir tout de suite. */
export const CRITICAL = /Passwords|Credit cards|Bank account|Government issued|Security questions|Auth tokens|Partial credit card/;

export async function breachesForEmail(env: Env, email: string): Promise<LeakResult> {
  return env.HIBP_API_KEY ? hibp(env.HIBP_API_KEY, email) : xposedOrNot(email);
}

async function hibp(key: string, email: string): Promise<LeakResult> {
  const r = await fetch(`https://haveibeenpwned.com/api/v3/breachedaccount/${encodeURIComponent(email)}?truncateResponse=false`, {
    headers: { 'hibp-api-key': key, 'user-agent': UA }, signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!r) return { ok: false, error: 'down' };
  if (r.status === 404) return { ok: true, breaches: [], source: 'Have I Been Pwned' };
  if (r.status === 401 || r.status === 403) return { ok: false, error: 'bad-key' };
  if (r.status === 429) return { ok: false, error: 'rate' };
  if (!r.ok) return { ok: false, error: 'down' };
  const list = (await r.json()) as any[];
  return { ok: true, source: 'Have I Been Pwned', breaches: list.map((b) => ({ name: b.Name, title: b.Title, domain: b.Domain, date: b.BreachDate, count: b.PwnCount, classes: b.DataClasses ?? [], verified: !!b.IsVerified, sensitive: !!b.IsSensitive }))
    .sort((a, b) => b.date.localeCompare(a.date)) };
}

/** XposedOrNot : API gratuite sans clé (usage modéré). */
async function xposedOrNot(email: string): Promise<LeakResult> {
  const r = await fetch(`https://api.xposedornot.com/v1/breach-analytics?email=${encodeURIComponent(email)}`, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(12_000) }).catch(() => null);
  if (!r) return { ok: false, error: 'down' };
  if (r.status === 429) return { ok: false, error: 'rate' };
  if (r.status === 404) return { ok: true, breaches: [], source: 'XposedOrNot' };
  if (!r.ok) return { ok: false, error: 'down' };
  const j: any = await r.json().catch(() => ({}));
  const raw = j?.ExposedBreaches?.breaches_details;
  const list: any[] = Array.isArray(raw) ? raw : [];
  return { ok: true, source: 'XposedOrNot', breaches: list.map((b) => ({
    name: String(b.breach ?? ''), title: String(b.breach ?? ''), domain: String(b.domain ?? ''), date: String(b.xposed_date ?? ''),
    count: Number(b.xposed_records) || 0, classes: String(b.xposed_data ?? '').split(';').map((x: string) => x.trim()).filter(Boolean),
    verified: true, sensitive: false,
  })).sort((a, b) => b.date.localeCompare(a.date)) };
}

/** Mots de passe : seuls les 5 premiers caractères de l'empreinte SHA-1 transitent (k-anonymat). */
export async function pwnedRange(prefix: string): Promise<string | null> {
  if (!/^[0-9A-F]{5}$/.test(prefix)) return null;
  const r = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, { headers: { 'add-padding': 'true', 'user-agent': UA }, signal: AbortSignal.timeout(8000) }).catch(() => null);
  return r?.ok ? r.text() : null;
}
