// Building and serving the static dashboard.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, isAbsolute, join, normalize, relative, resolve, sep } from 'node:path';
import { listRecords } from '../record-tools/index.ts';
import { PbError } from '../registry/index.ts';
import { copyBrowserFiles } from '../views/index.ts';
import { LEDGER_LOCAL, writeLedgerJson } from './admin.ts';
import { buildIndex, type IndexStats, lightenIndex } from './indexer.ts';
import { handleLive } from './live.ts';
import { writeServicesJson } from './services.ts';
import { writeTrialsJson } from './trials.ts';

export const SITE_DIR = join(dirname(import.meta.filename), 'site');
const SITE_FILES = [
  'index.html',
  'timeline.js',
  'search.js',
  'app.js',
  'services.js',
  'trials.js',
  'entities.js',
  'cost.js',
  'admin.html',
  'admin.js',
  'signals.html',
  'signals.js',
  'live.html',
  'live.js',
  'flip.html',
  'flip.js',
  'pbtag.js',
  'style.css',
];

function sqljsDir(): string {
  const req = createRequire(import.meta.filename);
  return dirname(req.resolve('sql.js/dist/sql-wasm.js'));
}

/**
 * Which dashboard this is: the local and the published one
 * keep one layout, each marked by a coloured strip with a label.
 */
export interface SiteOptions {
  mode?: 'local' | 'published';
  /** owner/repo when published to GitHub Pages: the admin page proposes deletions there. */
  repo?: string;
  /** Folders of ledger run files the admin page shows (default: the project's local ledger). */
  ledgerDirs?: string[];
  /**
   * A light index, for a site hosted elsewhere: each run's steps and log lines in a file of its own
   * (`details/<run>.db`), fetched when the run is opened. The local hub's index stays whole.
   */
  light?: boolean;
}

/** Write the static site (app, sql.js, index.db) into outDir. */
export async function buildSite(
  resultsDir: string,
  outDir: string,
  opts: SiteOptions = {},
): Promise<IndexStats & { out: string }> {
  mkdirSync(outDir, { recursive: true });
  for (const f of SITE_FILES) {
    mkdirSync(dirname(join(outDir, f)), { recursive: true });
    copyFileSync(join(SITE_DIR, f), join(outDir, f));
  }
  await copyBrowserFiles(join(outDir, 'lib'));
  const sq = sqljsDir();
  for (const f of ['sql-wasm.js', 'sql-wasm.wasm']) copyFileSync(join(sq, f), join(outDir, f));
  const stats = await buildIndex(resultsDir, join(outDir, 'index.db'));
  if (opts.light) await lightenIndex(join(outDir, 'index.db'));
  // The Services page's data: the services list with its health history.
  writeServicesJson(resultsDir, outDir);
  writeTrialsJson(resultsDir, outDir);
  const mode = opts.mode ?? 'local';
  writeFileSync(
    join(outDir, 'site.json'),
    JSON.stringify({
      mode,
      label: mode === 'local' ? 'Local, this machine only' : 'Published, shared',
      ...(opts.repo ? { repo: opts.repo } : {}),
      built: new Date().toISOString(),
    }),
  );
  // The ledger beside the runs, for the admin page (never read by tests from here).
  const project = resolve(resultsDir, '..');
  writeLedgerJson(
    opts.ledgerDirs ?? ['runs', 'open', 'shared'].map((d) => join(project, LEDGER_LOCAL, d)),
    outDir,
  );
  // Screenshots travel with a static site, so run details can show them anywhere.
  for (const r of listRecords(resultsDir)) {
    // The run's log and signals, which its moments are worked out from (the pictures come with the
    // attachments below).
    for (const f of ['log.jsonl', 'signals.jsonl']) {
      const from = join(resultsDir, r.id, f);
      if (!existsSync(from)) continue;
      const to = join(outDir, 'records', r.id, f);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
    for (const a of r.attachments ?? []) {
      if (!a.file || !a.type.startsWith('image/')) continue;
      const from = join(resultsDir, r.id, a.file);
      if (!existsSync(from)) continue;
      const to = join(outDir, 'records', r.id, a.file);
      mkdirSync(dirname(to), { recursive: true });
      copyFileSync(from, to);
    }
  }
  return { ...stats, out: outDir };
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.wasm': 'application/wasm',
  '.db': 'application/octet-stream',
  '.json': 'application/json',
  '.png': 'image/png',
};

/** Whether `p` is `root` or inside it. A plain prefix test would also accept a sibling such as `root-other`. */
function isInside(root: string, p: string): boolean {
  const rel = relative(resolve(root), resolve(p));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

/** Send one file from `root` (`path` is relative to it), or 404. */
export function sendFile(root: string, urlPath: string, req: IncomingMessage, res: ServerResponse): void {
  // Strip leading slashes first: on Windows, normalize() reads "//a/b" as a network path.
  let path = normalize(decodeURIComponent(urlPath).replace(/^[/\\]+/, '') || '.').replace(/^([/\\])+/, '');
  if (path === '.') path = '';
  if (!path || path.endsWith('/') || path.endsWith('\\')) path += 'index.html';
  const file = resolve(root, path);
  if (!isInside(root, file) || !existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404).end('not found');
    return;
  }
  const st = statSync(file);
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'last-modified': st.mtime.toUTCString(),
    etag: `"${Math.round(st.mtimeMs)}-${st.size}"`,
    'cache-control': 'no-cache',
    'access-control-allow-origin': '*',
    'content-length': st.size,
  });
  if (req.method === 'HEAD') res.end();
  else res.end(readFileSync(file));
}

/** A plain static file server (what GitHub Pages does), with Last-Modified for live refresh. */
export function staticServer(root: string, live?: { resultsDir: string; token?: string }): Server {
  return createServer(async (req, res) => {
    if (live && (await handleLive(req, res, live.resultsDir, live.token))) return;
    sendFile(root, new URL(req.url ?? '/', 'http://x').pathname, req, res);
  });
}

/** Signature of the records folder: changes when a launch or record is added or finished. */
export function recordsSignature(resultsDir: string): string {
  if (!existsSync(resultsDir)) return '';
  return readdirSync(resultsDir)
    .filter((d) => d !== 'exports')
    .map((d) => {
      const p = join(resultsDir, d);
      try {
        const l = statSync(join(p, 'launch.json'));
        // Finished records, not folders: a test's folder appears before its record.json is in it,
        // and a rebuild in between would never be followed by another.
        const records = readdirSync(p, { withFileTypes: true }).filter(
          (e) => e.isDirectory() && existsSync(join(p, e.name, 'record.json')),
        ).length;
        return `${d}:${l.mtimeMs}:${readdirSync(p).length}:${records}`;
      } catch {
        return d;
      }
    })
    .sort()
    .join('|');
}

interface ServeOptions {
  resultsDir: string;
  outDir: string;
  port?: number;
  /** How often to check for new records (ms). */
  every?: number;
  /** Take live events from tests (records/live.ts) and show them on the Live page. */
  live?: boolean;
  /** The address to listen on (127.0.0.1 unless given; a server others send to listens wider). */
  host?: string;
  /** The token live senders must give (x-pb-live-token); required when listening beyond this computer. */
  token?: string;
}

/** Serve the dashboard and rebuild the index when records change. */
export async function serveDashboard(
  o: ServeOptions,
): Promise<{ server: Server; url: string; stop: () => void }> {
  if (!existsSync(SITE_DIR)) throw new PbError('E_STATE', `dashboard files are missing at ${SITE_DIR}`);
  const host = o.host ?? '127.0.0.1';
  const loopback = host === '127.0.0.1' || host === 'localhost' || host === '::1';
  if (o.live && !loopback && !o.token)
    throw new PbError('E_CONFIG', 'a live dashboard that listens beyond this computer needs a token', {
      possibleCause:
        'this may be because PLAYBLOCKS_LIVE_TOKEN is not set on this server (set it here, and the same token where the tests run)',
    });
  await buildSite(o.resultsDir, o.outDir);
  let sig = recordsSignature(o.resultsDir);
  let building = false;
  const timer = setInterval(async () => {
    const now = recordsSignature(o.resultsDir);
    if (now === sig || building) return;
    building = true;
    try {
      await buildIndex(o.resultsDir, join(o.outDir, 'index.db'));
      sig = now;
    } finally {
      building = false;
    }
  }, o.every ?? 2000);
  const server = staticServer(o.outDir, o.live ? { resultsDir: o.resultsDir, token: o.token } : undefined);
  await new Promise<void>((r) => server.listen(o.port ?? 0, host, r));
  const url = `http://${loopback ? '127.0.0.1' : host}:${(server.address() as { port: number }).port}/`;
  return {
    server,
    url,
    stop: () => {
      clearInterval(timer);
      server.close();
      // A browser's or a sender's kept-alive connection would hold the server open.
      server.closeAllConnections();
    },
  };
}
