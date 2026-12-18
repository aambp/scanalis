import { doh, txtValues } from './dns';

export async function checkOwnership(host: string, token: string): Promise<boolean> {
  const expected = `scanalis-verify=${token}`;
  try { if (txtValues(await doh(`_scanalis.${host}`, 'TXT')).includes(expected)) return true; } catch {}
  try {
    const r = await fetch(`https://${host}/.well-known/scanalis-verify.txt`, { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    if (r.ok && (await r.text()).trim() === expected) return true;
  } catch {}
  return false;
}
