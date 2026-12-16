// The receiving end of live reporting: an always-on dashboard server (`dashboard.serve --live`)
// takes the events tests send as they happen (records/live.ts), keeps them in the results folder
// (.live/events.jsonl, the newest file only), and hands them to the dashboard's Live page.
import { appendFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { join } from 'node:path';

/** Where received live events are kept. */
export const liveFile = (resultsDir: string): string => join(resultsDir, '.live', 'events.jsonl');
/** A request larger than this is refused. */
const MAX_BODY = 5 * 1024 * 1024;
/** The events file is started afresh past this size (the older one kept as events.1.jsonl). */
const MAX_FILE = 50 * 1024 * 1024;

const counts = new Map<string, number>();
function countOf(file: string): number {
  let n = counts.get(file);
  if (n === undefined) {
    n = existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).length : 0;
    counts.set(file, n);
  }
  return n;
}

/** Keep received entries; each gets the next number and the time it arrived. Gives how many. */
export function keepLive(resultsDir: string, entries: unknown[], now = Date.now()): number {
  const file = liveFile(resultsDir);
  mkdirSync(join(file, '..'), { recursive: true });
  if (existsSync(file) && statSync(file).size > MAX_FILE) {
    renameSync(file, file.replace(/\.jsonl$/, '.1.jsonl'));
    counts.set(file, 0);
  }
  let n = countOf(file);
  const lines = entries
    .filter((e) => e && typeof e === 'object')
    .map((e) => JSON.stringify({ n: ++n, received: now, ...(e as object) }));
  if (lines.length) appendFileSync(file, `${lines.join('\n')}\n`);
  counts.set(file, n);
  return lines.length;
}

/** The entries after `since`, at most `limit` of the newest, and the number to ask from next. */
export function readLive(resultsDir: string, since = 0, limit = 500): { next: number; entries: unknown[] } {
  const file = liveFile(resultsDir);
  if (!existsSync(file)) return { next: since, entries: [] };
  const all = readFileSync(file, 'utf8').split('\n').filter(Boolean);
  const newer = all
    .map((l) => {
      try {
        return JSON.parse(l) as { n: number };
      } catch {
        return undefined;
      }
    })
    .filter((e): e is { n: number } => !!e && e.n > since);
  const entries = newer.slice(-limit);
  return { next: newer.length ? newer[newer.length - 1].n : since, entries };
}

/**
 * Answer the live requests of a dashboard server: POST /live keeps events (with the token, when the
 * server has one), GET /live.json?since=<n> reads them. False for any other request.
 */
export async function handleLive(
  req: IncomingMessage,
  res: ServerResponse,
  resultsDir: string,
  token: string | undefined,
): Promise<boolean> {
  const url = new URL(req.url ?? '/', 'http://x');
  if (req.method === 'GET' && url.pathname === '/live.json') {
    const since = Number(url.searchParams.get('since') ?? 0) || 0;
    res
      .writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
      .end(JSON.stringify(readLive(resultsDir, since)));
    return true;
  }
  if (req.method !== 'POST' || url.pathname !== '/live') return false;
  if (token && req.headers['x-pb-live-token'] !== token) {
    res.writeHead(403).end();
    return true;
  }
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_BODY) {
      res.writeHead(413).end();
      return true;
    }
    chunks.push(c as Buffer);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as { entries?: unknown[] };
    const kept = keepLive(resultsDir, Array.isArray(body.entries) ? body.entries : []);
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ kept }));
  } catch {
    res.writeHead(400).end();
  }
  return true;
}
