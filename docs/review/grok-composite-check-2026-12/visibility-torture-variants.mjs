// Copy of scripts/visibility-torture.mjs for the 2026-12 composite check.
// PlayBlocks code is unchanged. This copy only adds:
//   FIXTURE  directory to serve (default: the repo fixture)
//   VIEWPORT WxH CSS pixels (default 1280x720), applied to every newPage
//   SCALE    Playwright deviceScaleFactor (1.25 or 1.5). This is browser-level
//            emulation, not Windows display scaling. OS scaling was not changed.
//   OUT      write the JSON result here
//   REVEAL_ALL  when set, also run reveal steps when the row is reachable but not exact
// FW and ENGINE work as in the original script.
import { readFileSync, existsSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve } from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';
import { detectBrowsers } from '../../../src/config/index.ts';
import { BrowserDriver } from '../../../src/driver-browser/index.ts';
import { Snapshot } from '../../../src/snapshot/index.ts';

const root = resolve(import.meta.dirname, '../../..');
const fixture = process.env.FIXTURE
  ? resolve(process.env.FIXTURE)
  : join(root, 'scripts/fixtures/visibility');
const fw = process.env.FW ?? 'C:/pb/gcc/scratch/fw/node_modules';
const TYPES = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

const [vw, vh] = (process.env.VIEWPORT ?? '1280x720').split('x').map(Number);
const scale = process.env.SCALE ? Number(process.env.SCALE) : undefined;
// Browser-level emulation only. Do not read this as Windows DPI / display scaling.
function pageOpts() {
  const opts = { viewport: { width: vw, height: vh } };
  if (scale) opts.deviceScaleFactor = scale;
  return opts;
}

const seenDir = new Set();
const server = createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = url.startsWith('/fw/') ? join(fw, url.slice(4)) : join(fixture, url === '/' ? 'index.html' : url);
  for (const tail of ['.js', '/index.js']) if (!existsSync(file) && existsSync(file + tail)) file += tail;
  // The original harness reads a path as soon as it exists. On Windows a directory whose name
  // matches an extensionless import (rxjs internal/Observable is the folder "observable") wins
  // over Observable.js, and readFileSync throws EISDIR. Serve the .js file, else index.js.
  if (existsSync(file) && statSync(file).isDirectory()) {
    const fileJs = [`${file}.js`, `${file}.mjs`].find((p) => existsSync(p) && statSync(p).isFile());
    const idx = ['index.js', 'index.mjs'].map((n) => join(file, n)).find((p) => existsSync(p));
    const pick = fileJs || idx;
    if (!seenDir.has(req.url)) {
      seenDir.add(req.url);
      console.error(`DIR ${req.url} -> ${file}${pick ? ` served ${pick}` : ' (404)'}`);
    }
    if (!pick) {
      res.writeHead(404).end();
      return;
    }
    file = pick;
  }
  if (!existsSync(file) || statSync(file).isDirectory()) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

function steps(n) {
  if (!n) return 'absent';
  if (n.level === 'visible') return 'visible';
  if (n.level === 'hidden') return 'hidden';
  const out = [];
  for (const r of n.reveal ?? []) out.push(r.action === 'select' ? 'tab' : r.action);
  return out.join('+') || 'reachable';
}
function levelOf(expect) {
  return expect === 'visible' || expect === 'hidden' || expect === 'absent' ? expect : 'reachable';
}

const engine = process.env.ENGINE ?? 'chromium';
const ch = detectBrowsers()[0];
const browser =
  engine === 'firefox'
    ? await firefox.launch()
    : engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
try {
  const page = await browser.newPage(pageOpts());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(base);
  await page.waitForFunction(() => document.body.dataset.ng, null, { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(300);
  const ng = await page.evaluate(() => document.body.dataset.ng);
  const expected = await page.evaluate(() =>
    [...document.querySelectorAll('[data-expect]')].map((e) => ({
      id: e.textContent.trim().slice(0, 3),
      name: e.textContent.trim(),
      expect: e.getAttribute('data-expect'),
    })),
  );
  const absent = await page.evaluate(() => {
    const el = document.getElementById('absent-expect');
    return el ? JSON.parse(el.textContent) : [];
  });
  for (const row of absent) expected.push(row);
  const builtin = expected.some((e) => e.id === 'V01');
  if (builtin) {
    for (const id of ['V41', 'V43', 'V46', 'V51'])
      expected.push({ id, name: `${id} (not rendered)`, expect: 'absent' });
    expected.push({
      id: 'V74',
      name: 'V74 in a closed shadow panel',
      expect: engine === 'chromium' ? 'expand' : 'absent',
    });
  }
  const t = performance.now();
  const file = await new BrowserDriver(page).snapshot();
  const ms = Math.round(performance.now() - t);
  const snap = new Snapshot(file);
  const rows = expected
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((e) => {
      const n = snap.nodes.find(
        (x) => /^(button|option)$/.test(x.role) && (x.name || x.text || '').startsWith(e.id),
      );
      const got = steps(n);
      return {
        ...e,
        got,
        level: got === e.expect ? 'exact' : levelOf(e.expect) === levelOf(got) ? 'level' : 'WRONG',
        why: n?.why ?? (n?.reveal ? JSON.stringify(n.reveal) : ''),
        ref: n?.ref ?? '',
        role: n?.role ?? '',
      };
    });
  const find = (sn, id) =>
    sn.nodes.find((x) => /^(button|option)$/.test(x.role) && (x.name || '').startsWith(id));
  const revealAll = process.env.REVEAL_ALL === '1';
  const isStep = (v) => !/^(visible|hidden|absent)$/.test(v);
  for (const r of rows.filter((x) => {
    if (x.level === 'exact' && isStep(x.expect)) return true;
    // A wrong step list still has reveal actions, including when the sighted-person
    // expectation was hidden or visible. Run them and record whether they show the element.
    return revealAll && isStep(x.got);
  })) {
    const p = await browser.newPage(pageOpts());
    try {
      await p.goto(base);
      await p.waitForFunction(() => document.body.dataset.ng, null, { timeout: 15000 }).catch(() => {});
      const d = new BrowserDriver(p);
      let after = find(new Snapshot(await d.snapshot()), r.id);
      r.rounds = 0;
      while (after?.level === 'reachable' && r.rounds < 4) {
        await d.reveal(after.reveal);
        await p.waitForTimeout(150);
        after = find(new Snapshot(await d.snapshot()), r.id);
        r.rounds++;
      }
      r.revealed =
        r.role === 'option' && r.expect === 'open'
          ? 'n/a (native list)'
          : r.expect === 'dismiss' && after?.level === 'reachable'
            ? 'n/a (a plain cover: Escape cannot remove it, the step fails with that fix)'
            : (after?.level ?? 'absent');
    } catch (e) {
      r.revealed = `error: ${e.message.split('\n')[0]}`;
    } finally {
      await p.close();
    }
  }
  const tally = { exact: 0, level: 0, WRONG: 0 };
  for (const r of rows) tally[r.level]++;
  const meta = {
    engine,
    viewport: { width: vw, height: vh },
    deviceScaleFactor: scale ?? null,
    scaleNote: scale
      ? 'browser deviceScaleFactor emulation, not Windows display scaling'
      : 'no deviceScaleFactor; OS display scaling was not changed',
    fixture,
    fw,
    ms,
    ng,
    errors,
    port: server.address().port,
  };
  const payload = { meta, tally, rows };
  if (process.env.OUT) {
    mkdirSync(dirname(process.env.OUT), { recursive: true });
    writeFileSync(process.env.OUT, JSON.stringify(payload, null, 1));
  }
  console.log(
    `capture ${ms} ms; engine ${engine}; viewport ${vw}x${vh}; deviceScaleFactor ${scale ?? 'unset'}; angular: ${ng}; page errors: ${errors.length ? errors.join(' | ') : 'none'}`,
  );
  for (const r of rows)
    console.log(
      `${r.level.padEnd(5)} ${r.id} expect ${String(r.expect).padEnd(18)} got ${String(r.got).padEnd(18)} ${r.name.slice(4)}${r.level === 'exact' ? '' : `  [${r.why}]`}${r.revealed ? `  -> after reveal: ${r.revealed} (${r.rounds} round${r.rounds === 1 ? '' : 's'})` : ''}`,
    );
  console.log(
    `exact ${tally.exact}, level only ${tally.level}, wrong ${tally.WRONG} of ${rows.length}; reveals that worked ${rows.filter((r) => r.revealed === 'visible').length} of ${rows.filter((r) => r.revealed && !String(r.revealed).startsWith('n/a')).length}`,
  );
} finally {
  await browser.close();
  server.close();
}
