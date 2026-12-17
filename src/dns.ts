// Résolution DNS via DoH Cloudflare (JSON)
export type DnsAnswer = { name: string; type: number; data: string };
export type DnsResult = { status: number; ad: boolean; answers: DnsAnswer[] };

export async function doh(name: string, type: string): Promise<DnsResult> {
  const r = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(name)}&type=${type}&do=1`, {
    headers: { accept: 'application/dns-json' },
  });
  if (!r.ok) throw new Error(`DoH ${r.status}`);
  const j: any = await r.json();
  return { status: j.Status, ad: !!j.AD, answers: (j.Answer ?? []) as DnsAnswer[] };
}

export const txtValues = (r: DnsResult) =>
  r.answers.filter((a) => a.type === 16).map((a) => a.data.replace(/^"|"$/g, '').replace(/"\s*"/g, ''));
