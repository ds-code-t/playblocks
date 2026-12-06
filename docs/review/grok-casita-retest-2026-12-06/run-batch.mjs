// Starts the visibility runs side by side. Each child has its own port (the scripts listen on 0).
// Official engines use scripts/visibility-torture.mjs unchanged. Viewport and scale runs, and the
// extra cases, use visibility-torture-variants.mjs in this folder.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const here = import.meta.dirname;
const root = resolve(here, '../../..');
const raw = join(here, 'raw');
const fw = process.env.FW ?? 'C:\\pb\\gcc\\scratch\\fw\\node_modules';
mkdirSync(raw, { recursive: true });

const variant = join(here, 'visibility-torture-variants.mjs');
const official = join(root, 'scripts', 'visibility-torture.mjs');
const extra = join(here, 'extra');

const onlyFile = join(here, 'only.txt');
const only = new Set(
  (existsSync(onlyFile) ? readFileSync(onlyFile, 'utf8') : (process.env.ONLY ?? ''))
    .split(/[\s,]+/)
    .filter(Boolean),
);
const jobs = [
  // The unchanged script. On this PC its file server dies with EISDIR; the log is the result.
  { name: 'original-chromium', engine: 'chromium', original: true },
  // Same capture as the script above. The copy only refuses to read a directory.
  { name: 'engine-chromium', engine: 'chromium' },
  { name: 'engine-firefox', engine: 'firefox' },
  { name: 'engine-webkit', engine: 'webkit' },
  { name: 'scale-125', engine: 'chromium', scale: '1.25' },
  { name: 'scale-150', engine: 'chromium', scale: '1.5' },
  { name: 'viewport-1366', engine: 'chromium', viewport: '1366x768' },
  { name: 'viewport-1920', engine: 'chromium', viewport: '1920x1080' },
  { name: 'extra-chromium', engine: 'chromium', fixture: extra, revealAll: '1' },
  { name: 'extra-firefox', engine: 'firefox', fixture: extra, revealAll: '1' },
  { name: 'extra-webkit', engine: 'webkit', fixture: extra, revealAll: '1' },
].filter((j) => only.size === 0 || only.has(j.name));

function run(job) {
  const env = { ...process.env, FW: fw, ENGINE: job.engine };
  delete env.SCALE;
  delete env.VIEWPORT;
  delete env.FIXTURE;
  delete env.REVEAL_ALL;
  delete env.OUT;
  const outJson = join(raw, `${job.name}.json`);
  if (job.scale) env.SCALE = job.scale;
  if (job.viewport) env.VIEWPORT = job.viewport;
  if (job.fixture) env.FIXTURE = job.fixture;
  if (job.revealAll) env.REVEAL_ALL = job.revealAll;
  const args = job.original ? [official, '--json'] : [variant];
  if (!job.original) env.OUT = outJson;
  return new Promise((done) => {
    const t = Date.now();
    let child;
    try {
      child = spawn(process.execPath, args, {
        cwd: root,
        env,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (e) {
      console.log(`fail ${job.name} spawn ${e.message}`);
      done({ name: job.name, code: 1, seconds: 0 });
      return;
    }
    const chunks = [];
    const errs = [];
    child.stdout.on('data', (d) => chunks.push(d));
    child.stderr.on('data', (d) => errs.push(d));
    console.log(`start ${job.name} pid ${child.pid}`);
    child.on('exit', (code) => {
      const text = Buffer.concat(chunks).toString('utf8');
      const err = Buffer.concat(errs).toString('utf8');
      if (job.original) writeFileSync(outJson, text);
      const log = join(raw, `${job.name}.log`);
      writeFileSync(log, job.original ? err : `${text}\n${err}`);
      console.log(`done ${job.name} exit ${code} in ${Math.round((Date.now() - t) / 1000)}s`);
      done({ name: job.name, code, seconds: Math.round((Date.now() - t) / 1000) });
    });
  });
}

const results = await Promise.all(jobs.map(run));
console.log(JSON.stringify(results));
process.exit(results.some((r) => r.code !== 0) ? 1 : 0);
