import { doh, txtValues } from '../core/dns';

/** Preuve de propriété : TXT _cyberalis.<domaine> ou fichier /.well-known/cyberalis-verify.txt (anciens noms « scanalis » toujours acceptés). */
export async function checkOwnership(host: string, token: string): Promise<boolean> {
  for (const brand of ['cyberalis', 'scanalis']) {
    const expected = `${brand}-verify=${token}`;
    try { if (txtValues(await doh(`_${brand}.${host}`, 'TXT')).includes(expected)) return true; } catch {}
    try {
      const r = await fetch(`https://${host}/.well-known/${brand}-verify.txt`, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
      if (r.ok && (await r.text()).trim() === expected) return true;
    } catch {}
  }
  return false;
}
