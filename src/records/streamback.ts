// Whole-run mode streams its records back: the run on a
// machine sends each finished test's record folder (and the pictures it points at, each once) to the
// initiator over the connection the initiator already holds for the run map, so the record is local
// in every mode. When no initiator serves the run, the machine's server just answers "kept here" and
// the files stay in the run's checkout on the machine. Per test, not per entry: the live view of
// a test still running reads the machine (later).
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { relativePosix } from '../paths/index.ts';
import { later } from '../registry/index.ts';

const sent = new Set<string>();

function filesUnder(base: string, sub = ''): string[] {
  const out: string[] = [];
  for (const n of readdirSync(join(base, sub))) {
    const rel = sub ? `${sub}/${n}` : n;
    if (statSync(join(base, rel)).isDirectory()) out.push(...filesUnder(base, rel));
    else out.push(rel);
  }
  return out;
}

/** The files to send for one finished test: its folder, its launch's launch.json, its pictures. */
export function streamFiles(results: string, runDir: string): { path: string; data: string }[] {
  const launch = join(runDir, '..');
  const out: { path: string; data: string }[] = [];
  const add = (abs: string) => {
    const rel = relativePosix(results, abs);
    if (rel.startsWith('..')) return;
    out.push({ path: rel, data: readFileSync(abs).toString('base64') });
  };
  const own = filesUnder(runDir);
  for (const f of own) add(join(runDir, f));
  if (existsSync(join(launch, 'launch.json'))) add(join(launch, 'launch.json'));
  for (const f of own.filter((x) => /\.(json|jsonl)$/.test(x)))
    for (const m of readFileSync(join(runDir, f), 'utf8').matchAll(
      /shots\/([0-9a-f]{8,64}\.(?:png|jpe?g))/g,
    )) {
      const p = join(launch, 'shots', m[1]);
      if (!sent.has(p) && existsSync(p)) {
        sent.add(p);
        add(p);
      }
    }
  return out;
}

/** Send one finished test's records to the initiator, when this run is a whole-run machine run. */
export async function streamBack(results: string, runDir: string): Promise<string | undefined> {
  const url = process.env.PLAYBLOCKS_RUN_MAP;
  if (!url) return undefined;
  const { syncPost } = await later(() => import('../data/index.ts'));
  const files = streamFiles(results, runDir);
  // In pieces of about 8 MB, so a test with many pictures never makes one huge request.
  let batch: typeof files = [];
  let size = 0;
  const flush = () => {
    if (!batch.length) return;
    syncPost(
      `${url.replace(/\/$/, '')}/pb/map`,
      { op: 'results', files: batch, run: process.env.PLAYBLOCKS_RUN_MAP_RUN ?? 'run' },
      {
        headers: { 'x-pb-local-key': process.env.PLAYBLOCKS_RUN_MAP_KEY ?? '' },
        ...(process.env.PLAYBLOCKS_RUN_MAP_FP ? { fingerprint: process.env.PLAYBLOCKS_RUN_MAP_FP } : {}),
        timeoutMs: 30_000,
      },
    );
    batch = [];
    size = 0;
  };
  for (const f of files) {
    batch.push(f);
    size += f.data.length;
    if (size > 8_000_000) flush();
  }
  flush();
  return `${files.length} files`;
}
