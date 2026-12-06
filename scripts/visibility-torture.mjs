// Visibility and human mode torture test (Dan, 2026-12-05 20:58; docs/plan.md K0).
// Serves scripts/fixtures/visibility/ (React, Vue and Angular from FW, a folder holding their
// node_modules; default /tmp/pbfw/node_modules), captures it with today's browser driver, and
// compares each "Vnn" button's level and reveal steps with what a sighted person can do
// (data-expect on the page). Research harness; run: node scripts/visibility-torture.mjs [--json]
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { chromium, firefox, webkit } from '@playwright/test';
import { detectBrowsers } from '../src/config/index.ts';
import { BrowserDriver } from '../src/driver-browser/index.ts';
import { RECIPES, Snapshot } from '../src/snapshot/index.ts';

const root = resolve(import.meta.dirname, '..');
const fixture = join(root, 'scripts/fixtures/visibility');
const fw = process.env.FW ?? '/tmp/pbfw/node_modules';
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript' };

const server = createServer((req, res) => {
  const url = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file = url.startsWith('/fw/')
    ? join(fw, url.slice(4))
    : join(fixture, url === '/' ? 'index.html' : url);
  // rxjs's ES modules import without extensions. On a disk that ignores case (Windows, macOS),
  // ./internal/Observable is also the folder "observable": a folder is never served, its .js twin is.
  const isDir = (f) => existsSync(f) && statSync(f).isDirectory();
  if (!existsSync(file) || isDir(file))
    for (const tail of ['.js', '.mjs', '/index.js'])
      if (existsSync(file + tail) && !isDir(file + tail)) {
        file += tail;
        break;
      }
  if (isDir(file)) {
    res.writeHead(404).end();
    return;
  }
  if (!existsSync(file)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

/** Steps from a reveal list, in the page's words: scroll, expand, open, dismiss, resize. */
function steps(n) {
  if (!n) return 'absent';
  if (n.level === 'visible') return 'visible';
  if (n.level === 'hidden') return 'hidden';
  const out = [];
  for (const r of n.reveal ?? []) out.push(r.action === 'select' ? 'tab' : r.action);
  return out.join('+') || 'reachable';
}
/** "tab" and "hover" are not reveal actions yet; a match on level alone is recorded too. */
function levelOf(expect) {
  return expect === 'visible' || expect === 'hidden' || expect === 'absent' ? expect : 'reachable';
}

// ENGINE=firefox or webkit runs the same page in those engines (the capture is the same code).
const engine = process.env.ENGINE ?? 'chromium';
const ch = detectBrowsers()[0];
const browser =
  engine === 'firefox'
    ? await firefox.launch()
    : engine === 'webkit'
      ? await webkit.launch()
      : await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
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
  for (const id of ['V41', 'V43', 'V46', 'V51'])
    expected.push({ id, name: `${id} (not rendered)`, expect: 'absent' });
  // Inside a closed shadow root: the page's own query cannot see it.
  // Closed roots are read through DevTools: Chromium only for now (Firefox's BiDi can, M51; not built).
  expected.push({
    id: 'V74',
    name: 'V74 in a closed shadow panel',
    expect: engine === 'chromium' ? 'expand' : 'absent',
  });
  const t = performance.now();
  const driver0 = new BrowserDriver(page);
  const file = await driver0.snapshot(
    process.env.BASE ? { ...RECIPES.step, base: process.env.BASE } : undefined,
  );
  const used = driver0.lastBase;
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
      };
    });
  // Live state (call 19): the snapshot reads the value and ticks a person sees now, and keeps the
  // HTML attributes (the starting values) as they were.
  const live = await page.evaluate(() =>
    [...document.querySelectorAll('[data-live]')].map((e) => ({
      id: e.id,
      spec: e.getAttribute('data-live'),
    })),
  );
  const liveRows = live.map(({ id, spec }) => {
    const n = snap.nodes.find((x) => x.el.getAttribute('id') === id);
    const want = Object.fromEntries(spec.split(';').map((kv) => kv.split('=')));
    const bad = [];
    if (!n) bad.push('not in the snapshot');
    else {
      if ('value' in want && (n.value ?? '') !== want.value) bad.push(`value "${n.value}"`);
      if ('state' in want && !n.states.includes(want.state)) bad.push(`states ${n.states.join(',')}`);
      if (want.attr === 'none' && n.el.hasAttribute('checked')) bad.push('checked attribute appeared');
      else if (want.attr === 'checked' && !n.el.hasAttribute('checked')) bad.push('checked attribute lost');
      else if (
        want.attr &&
        !['none', 'checked'].includes(want.attr) &&
        n.el.getAttribute('value') !== want.attr
      )
        bad.push(`value attribute "${n.el.getAttribute('value')}"`);
    }
    return { id, ok: !bad.length, bad };
  });
  // Do the reveal steps on a fresh page, the way a person would, and check the element is then
  // visible: the steps must really work, not only look right.
  const find = (sn, id) =>
    sn.nodes.find((x) => /^(button|option)$/.test(x.role) && (x.name || '').startsWith(id));
  for (const r of rows.filter((x) => x.level === 'exact' && !/^(visible|hidden|absent)$/.test(x.expect))) {
    const p = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    try {
      await p.goto(base);
      await p.waitForFunction(() => document.body.dataset.ng, null, { timeout: 15000 }).catch(() => {});
      const d = new BrowserDriver(p);
      const rec = process.env.BASE ? { ...RECIPES.step, base: process.env.BASE } : undefined;
      // As steps do it (revealOn): reveal, look again, up to four rounds.
      let after = find(new Snapshot(await d.snapshot(rec)), r.id);
      r.rounds = 0;
      while (after?.level === 'reachable' && r.rounds < 4) {
        await d.reveal(after.reveal);
        await p.waitForTimeout(150);
        after = find(new Snapshot(await d.snapshot(rec)), r.id);
        r.rounds++;
      }
      // An option in an open select is drawn by the browser outside the page: it stays "open".
      r.revealed =
        r.expect === 'open' && after?.role === 'option'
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
  if (process.argv.includes('--json'))
    console.log(JSON.stringify({ ms, ng, errors, tally, rows, live: liveRows }, null, 1));
  else {
    console.log(
      `base ${used?.base} (${used?.why}); capture ${ms} ms; angular: ${ng}; page errors: ${errors.length ? errors.join(' | ') : 'none'}`,
    );
    for (const r of rows)
      console.log(
        `${r.level.padEnd(5)} ${r.id} expect ${r.expect.padEnd(18)} got ${r.got.padEnd(18)} ${r.name.slice(4)}${r.level === 'exact' ? '' : `  [${r.why}]`}${r.revealed ? `  -> after reveal: ${r.revealed} (${r.rounds} round${r.rounds === 1 ? '' : 's'})` : ''}`,
      );
    for (const l of liveRows)
      console.log(`${l.ok ? 'live ' : 'WRONG'} ${l.id}${l.ok ? '' : `  [${l.bad.join('; ')}]`}`);
    console.log(`live state right ${liveRows.filter((l) => l.ok).length} of ${liveRows.length}`);
    console.log(
      `exact ${tally.exact}, level only ${tally.level}, wrong ${tally.WRONG} of ${rows.length}; reveals that worked ${rows.filter((r) => r.revealed === 'visible').length} of ${rows.filter((r) => r.revealed && !r.revealed.startsWith('n/a')).length}`,
    );
  }
} finally {
  await browser.close();
  server.close();
}
