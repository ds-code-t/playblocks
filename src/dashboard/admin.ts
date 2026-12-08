// Retention and the admin page (Dan, voice, 2026-12-06 13:06, locked; batch 2).
//
// - Each store (the dashboard's run records, the ledger) has its own retention: a maximum age, a
//   maximum size (the oldest dropped first) and a manual clear. It is configured in a file on the
//   main branch, `pb_settings/retention.json`, so changing it needs an approved pull request. The
//   data itself lives on a separate branch (GitHub Pages' gh-pages), so uploads need no approval.
// - One admin page serves both stores: filters by initiator, machine, user, tag or launch name.
//   Views never change data. Deletions picked there become a request file under
//   `pb_settings/deletions/` proposed as a pull request (GitHub's own "new file" page), applied by a
//   workflow once merged to main (`playblocks admin apply`).
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PbError } from '../registry/index.ts';

export const RETENTION_FILE = 'pb_settings/retention.json';
export const DELETIONS_DIR = 'pb_settings/deletions';
/** Where the ledger's files live locally (steps/ledger.ts writes them). */
export const LEDGER_LOCAL = '.playblocks/ledger';

export interface StoreRetention {
  /** Entries older than this many days go. */
  days?: number;
  /** Past this size ("2GB", "500MB" or bytes), the oldest go first. */
  size?: number | string;
}

export interface Retention {
  dashboard: StoreRetention;
  ledger: StoreRetention;
}

export const RETENTION_DEFAULTS: Retention = {
  dashboard: { days: 3, size: '2GB' },
  ledger: { days: 90, size: '200MB' },
};

/** The retention file on main (the project's checkout), over the defaults. */
export function readRetention(root: string): Retention {
  const f = join(root, RETENTION_FILE);
  if (!existsSync(f)) return RETENTION_DEFAULTS;
  let raw: Partial<Retention>;
  try {
    raw = JSON.parse(readFileSync(f, 'utf8'));
  } catch (e) {
    throw new PbError('E_CONFIG', `${RETENTION_FILE} cannot be read: ${(e as Error).message}`);
  }
  for (const k of Object.keys(raw))
    if (k !== 'dashboard' && k !== 'ledger')
      throw new PbError('E_CONFIG', `${RETENTION_FILE}: unknown store "${k}"`, {
        candidates: ['dashboard', 'ledger'],
      });
  return {
    dashboard: { ...RETENTION_DEFAULTS.dashboard, ...(raw.dashboard ?? {}) },
    ledger: { ...RETENTION_DEFAULTS.ledger, ...(raw.ledger ?? {}) },
  };
}

export function bytesOf(size: number | string | undefined): number {
  if (size === undefined) return Number.POSITIVE_INFINITY;
  if (typeof size === 'number') return size;
  const m = /^(\d+(?:\.\d+)?)\s*(KB|MB|GB|B)?$/i.exec(size.trim());
  if (!m)
    throw new PbError('E_CONFIG', `"${size}" is not a size`, {
      possibleCause: 'the size may be written in another form (500MB, 2GB or a number of bytes)',
    });
  return Number(m[1]) * ({ b: 1, kb: 1e3, mb: 1e6, gb: 1e9 }[(m[2] ?? 'b').toLowerCase() as 'b'] ?? 1);
}

export interface LedgerLine {
  id: string;
  key: string;
  text: string;
  at: string;
  initiator?: { host?: string; user?: string };
  machine?: { name?: string; remote?: boolean };
  launch?: string;
  launchName?: string;
  test?: string;
  flow?: string;
  interrupted?: boolean;
}

function readLines(f: string): LedgerLine[] {
  return readFileSync(f, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .flatMap((l) => {
      try {
        return [JSON.parse(l) as LedgerLine];
      } catch {
        return [];
      }
    });
}

/** Every ledger entry in a folder of run files (one .jsonl per run). */
export function readLedgerDir(dir: string): LedgerLine[] {
  if (!existsSync(dir)) return [];
  const seen = new Set<string>();
  const out: LedgerLine[] = [];
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith('.jsonl'))
    .sort())
    for (const e of readLines(join(dir, f)))
      if (!seen.has(e.id)) {
        seen.add(e.id);
        out.push(e);
      }
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

/**
 * Trim a folder of ledger run files: entries older than the age go, then the oldest files while
 * the folder is over its size. Returns how many entries were dropped.
 */
export function pruneLedger(dir: string, r: StoreRetention, now = Date.now()): number {
  if (!existsSync(dir)) return 0;
  let dropped = 0;
  const cutoff = r.days !== undefined ? now - r.days * 8.64e7 : undefined;
  const files = readdirSync(dir).filter((x) => x.endsWith('.jsonl'));
  for (const f of files) {
    const p = join(dir, f);
    const lines = readLines(p);
    const keep = cutoff === undefined ? lines : lines.filter((e) => Date.parse(e.at) >= cutoff);
    dropped += lines.length - keep.length;
    if (!keep.length) rmSync(p, { force: true });
    else if (keep.length !== lines.length)
      writeFileSync(p, `${keep.map((e) => JSON.stringify(e)).join('\n')}\n`);
  }
  const max = bytesOf(r.size);
  const left = readdirSync(dir)
    .filter((x) => x.endsWith('.jsonl'))
    .map((f) => ({ f, at: statSync(join(dir, f)).mtimeMs, size: statSync(join(dir, f)).size }))
    .sort((a, b) => a.at - b.at);
  let total = left.reduce((n, x) => n + x.size, 0);
  for (const x of left) {
    if (total <= max) break;
    dropped += readLines(join(dir, x.f)).length;
    rmSync(join(dir, x.f), { force: true });
    total -= x.size;
  }
  return dropped;
}

/** A request to delete, as the admin page writes it and a workflow applies it. */
export interface DeletionRequest {
  /** Who asked and why (shown in the pull request). */
  by?: string;
  reason?: string;
  launches?: string[];
  entries?: string[];
  /** Clear a whole store. */
  clear?: ('dashboard' | 'ledger')[];
}

export function checkRequest(r: unknown, where: string): DeletionRequest {
  if (!r || typeof r !== 'object' || Array.isArray(r))
    throw new PbError('E_INPUT', `${where}: a deletion request is a map`);
  const q = r as DeletionRequest;
  for (const k of Object.keys(q))
    if (!['by', 'reason', 'launches', 'entries', 'clear'].includes(k))
      throw new PbError('E_INPUT', `${where}: unknown part "${k}"`);
  for (const k of ['launches', 'entries'] as const)
    if (q[k] && (!Array.isArray(q[k]) || q[k]!.some((x) => typeof x !== 'string' || !/^[\w./:-]+$/.test(x))))
      throw new PbError('E_INPUT', `${where}: ${k} is a list of ids`);
  for (const c of q.clear ?? [])
    if (c !== 'dashboard' && c !== 'ledger')
      throw new PbError('E_INPUT', `${where}: clear takes dashboard or ledger`);
  return q;
}

/** The address of GitHub's own "new file" page that proposes a deletion request as a pull request. */
export function deletionPrUrl(repo: string, req: DeletionRequest, now = new Date()): string {
  const name = `${DELETIONS_DIR}/${now.toISOString().replace(/[:.]/g, '-')}.json`;
  const body = JSON.stringify(req, null, 2);
  return `https://github.com/${repo}/new/main?filename=${encodeURIComponent(name)}&value=${encodeURIComponent(body)}`;
}

/** Write a deletion request into the project (to be committed through a pull request). */
export function writeRequest(root: string, req: DeletionRequest, now = new Date()): string {
  checkRequest(req, 'the request');
  const dir = join(root, DELETIONS_DIR);
  mkdirSync(dir, { recursive: true });
  const f = join(dir, `${now.toISOString().replace(/[:.]/g, '-')}.json`);
  writeFileSync(f, `${JSON.stringify(req, null, 2)}\n`);
  return f;
}

/** Every request on main, merged. */
export function readRequests(root: string): DeletionRequest {
  const dir = join(root, DELETIONS_DIR);
  const out: Required<Pick<DeletionRequest, 'launches' | 'entries' | 'clear'>> = {
    launches: [],
    entries: [],
    clear: [],
  };
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith('.json'))
    .sort()) {
    const q = checkRequest(JSON.parse(readFileSync(join(dir, f), 'utf8')), `${DELETIONS_DIR}/${f}`);
    out.launches.push(...(q.launches ?? []));
    out.entries.push(...(q.entries ?? []));
    out.clear.push(...(q.clear ?? []));
  }
  return out;
}

/**
 * Apply deletion requests and retention to a published data folder (the gh-pages checkout, or a
 * folder target): run records under records/, ledger files under ledger/. Idempotent.
 */
export function applyToData(
  data: string,
  req: DeletionRequest,
  retention: Retention,
): { launches: number; entries: number } {
  let launches = 0;
  let entries = 0;
  const records = join(data, 'records');
  const ledger = join(data, 'ledger');
  const clear = new Set(req.clear ?? []);
  if (existsSync(records))
    for (const id of readdirSync(records))
      if (clear.has('dashboard') || req.launches?.includes(id)) {
        rmSync(join(records, id), { recursive: true, force: true });
        launches++;
      }
  if (existsSync(ledger)) {
    const drop = new Set(req.entries ?? []);
    for (const f of readdirSync(ledger).filter((x) => x.endsWith('.jsonl'))) {
      const p = join(ledger, f);
      const lines = readLines(p);
      const keep = clear.has('ledger')
        ? []
        : lines.filter((e) => !drop.has(e.id) && !(e.launch && req.launches?.includes(e.launch)));
      entries += lines.length - keep.length;
      if (!keep.length) rmSync(p, { force: true });
      else if (keep.length !== lines.length)
        writeFileSync(p, `${keep.map((e) => JSON.stringify(e)).join('\n')}\n`);
    }
    entries += pruneLedger(ledger, retention.ledger);
  }
  return { launches, entries };
}

/** What the admin page reads besides the index: every ledger entry it may show. */
export function writeLedgerJson(ledgerDirs: string[], outDir: string): number {
  const seen = new Set<string>();
  const all: LedgerLine[] = [];
  for (const d of ledgerDirs)
    for (const e of readLedgerDir(d))
      if (!seen.has(e.id)) {
        seen.add(e.id);
        all.push(e);
      }
  all.sort((a, b) => a.at.localeCompare(b.at));
  writeFileSync(join(outDir, 'ledger.json'), JSON.stringify(all));
  return all.length;
}
