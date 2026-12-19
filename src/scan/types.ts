export type Status = 'pass' | 'warn' | 'fail' | 'info';
export type Category = 'https' | 'headers' | 'cookies' | 'dns' | 'exposure' | 'cms' | 'privacy' | 'tls' | 'ports' | 'files' | 'vulns' | 'a11y' | 'infra' | 'brand';

export type Check = {
  id: string;
  category: Category;
  title: string;
  status: Status;
  weight: number; // pénalité max
  detail: string;
  fix?: string; // correctif copiable
};

export type ScanResult = {
  hostname: string;
  finalUrl?: string;
  checks: Check[];
  score: number;
  grade: string;
  durationMs: number;
  tech?: { name: string; version?: string }[];
  deep?: boolean;
  infra?: import('../addons/infra').Infra;
  ipOnly?: boolean;
  lookalikes?: import('../addons/lookalike').Lookalikes;
  watch?: { ports: Record<string, number[]> };
};

export const CATEGORY_LABEL: Record<Category, string> = {
  https: 'HTTPS & certificat',
  headers: 'En-têtes de sécurité',
  cookies: 'Cookies',
  dns: 'DNS & e-mail',
  exposure: 'Exposition',
  cms: 'CMS & composants',
  privacy: 'RGPD & vie privée',
  tls: 'TLS approfondi',
  ports: 'Ports exposés',
  files: 'Fichiers sensibles',
  vulns: 'Vulnérabilités connues',
  a11y: 'Accessibilité (WCAG / RGAA)',
  infra: 'Infrastructure IP & hôtes',
  brand: 'Usurpation de marque',
};
