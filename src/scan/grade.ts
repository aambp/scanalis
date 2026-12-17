import type { Check } from './types';

export function grade(checks: Check[]): { score: number; grade: string } {
  let score = 100;
  for (const c of checks) {
    if (c.status === 'fail') score -= c.weight;
    else if (c.status === 'warn') score -= Math.ceil(c.weight / 2);
  }
  score = Math.max(0, Math.min(100, score));
  let g = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 65 ? 'C' : score >= 50 ? 'D' : score >= 35 ? 'E' : 'F';
  // Plafonds : sans HTTPS valide, impossible d'avoir mieux que F/E
  const https = checks.find((c) => c.id === 'https');
  const cert = checks.find((c) => c.id === 'certificate');
  if (https?.status === 'fail') g = 'F';
  else if (cert?.status === 'fail' && g < 'E') g = 'E';
  return { score, grade: g };
}
