export type Env = {
  DB: D1Database;
  APP_URL: string;
  MAIL_FROM: string;
  FREE_CREDITS: string;
  ADMIN_EMAILS?: string;
  RESEND_API_KEY?: string;
  EMAIL?: { send(m: any): Promise<{ messageId: string }> };
  MAIL_FROM_ADDR?: string;
  ENGINE?: DurableObjectNamespace;
  AI?: unknown;
  BROWSER?: unknown;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  TURNSTILE_SITEKEY?: string;
  TURNSTILE_SECRET?: string;
  CONTACT_EMAIL?: string;
  HIBP_API_KEY?: string; // Have I Been Pwned (vérification d'e-mail, payant)
  GSB_KEY?: string; // Google Safe Browsing (facultatif)
};

export type User = { id: string; email: string };

export const now = () => Date.now();
export const uuid = () => crypto.randomUUID();

export function randomToken(bytes = 32): string {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const COSTS = { passive: 1, active: 5, monitor: 1 } as const;

export const PACKS = [
  { id: 'p20', credits: 20, priceCents: 900, label: '20 crédits' },
  { id: 'p100', credits: 100, priceCents: 3900, label: '100 crédits' },
  { id: 'p500', credits: 500, priceCents: 14900, label: '500 crédits' },
] as const;

export function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** Adresse de contact affichée (variable CONTACT_EMAIL, sinon premier super admin). */
export const contactEmail = (env: Env) => env.CONTACT_EMAIL || (env.ADMIN_EMAILS ?? '').split(',')[0].trim();

export const isAdmin =(env: Env, email?: string | null) =>
  !!email && (env.ADMIN_EMAILS ?? '').toLowerCase().split(',').map((x) => x.trim()).filter(Boolean).includes(email.toLowerCase());

/** Modèle Workers AI utilisé pour les explications et conseils (réponses plafonnées à 700 jetons, mises en cache). */
export const AI_MODEL = '@cf/google/gemma-4-26b-a4b-it'; // ~6x moins cher que Llama 70B, non déprécié (déc. 2026)
/** Options communes : pas de raisonnement caché (facturé sans être affiché). */
export const AI_OPTS = { chat_template_kwargs: { enable_thinking: false } };
/** Texte d'une réponse Workers AI, quel que soit le format (historique { response } ou compatible OpenAI). */
export const aiText = (out: any): string => String(out?.response ?? out?.choices?.[0]?.message?.content ?? '').trim();
/** Texte d'un fragment de flux (SSE) ; les fragments de raisonnement sont ignorés. */
export const aiDelta = (j: any): string => (typeof j?.response === 'string' ? j.response : j?.choices?.[0]?.delta?.content ?? '') || '';
/** Izem : réponses par IA gratuites dans cette limite par jour ; les réponses sans IA sont illimitées. */
export const IZEM_AI_DAILY = { anon: 5, user: 20, pro: 300 };
