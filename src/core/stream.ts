import type { Log } from '../scan/passive';

/** Réponse NDJSON : lignes {t:'log'} en direct, puis {t:'done'} ou {t:'error'}. */
export function ndjson(ctx: { waitUntil(p: Promise<unknown>): void }, work: (log: Log) => Promise<Record<string, unknown>>): Response {
  const { readable, writable } = new TransformStream();
  const w = writable.getWriter();
  const enc = new TextEncoder();
  const send = (o: unknown) => w.write(enc.encode(JSON.stringify(o) + '\n')).catch(() => {});
  const log: Log = (tag, msg, level = 'dim') => { send({ t: 'log', tag, msg: msg.slice(0, 300), level }); };
  ctx.waitUntil((async () => {
    try { await send({ t: 'done', ...(await work(log)) }); }
    catch (e: any) { await send({ t: 'error', message: e?.message ?? 'Erreur' }); }
    finally { await w.close().catch(() => {}); }
  })());
  return new Response(readable, { headers: { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } });
}
