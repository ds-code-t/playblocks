// HCR cases run by an agent on its own (Dan, 2026-12-14 8:20 PM: "run the non Window parts of the HCR
// by yourself, by using human mode to simulate the human"). A works through `--surface agent-human`;
// P works only through real input (`cdp Input.*`, which PlayBlocks never marks as the agent's) and
// what is on screen (screenshots, and the open overlay's text). Headless Chromium; the fixture site of
// docs/regression/hcr.md, section 2. Each call is timed and sized, so the run doubles as metrics.
// Run after `npm run build`: node scripts/hcr-run.ts [--only 35,40] [--json out.json]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { loadRegistry, main } from '../src/cli/index.ts';
import type { Envelope } from '../src/registry/index.ts';
import { startWorkbench } from '../src/workbench/index.ts';
import { freshProject } from './testkit.ts';

process.env.PLAYBLOCKS_OVERLAY = 'open';

// ---- the fixture site (docs/regression/hcr.md, "Fixture site") ----
const DOC = readFileSync(join(import.meta.dirname, '..', 'docs', 'regression', 'hcr.md'), 'utf8');
const block = (after: string) => {
  const at = DOC.indexOf(after);
  const start = DOC.indexOf('```', at) + DOC.slice(DOC.indexOf('```', at)).indexOf('\n') + 1;
  return DOC.slice(start, DOC.indexOf('```', start));
};
const cleanups: (() => unknown)[] = [];
const dir = freshProject({ after: (f) => cleanups.push(f) }, { 'package.json': '{ "type": "module" }\n' });
const site = join(dir, 'site');
mkdirSync(site);
writeFileSync(join(site, 'hcr.html'), block('`hcr.html`:'));
writeFileSync(join(site, 'hcr.js'), block('`hcr.js`:'));
writeFileSync(join(site, 'data.json'), '{"v":"real"}');
writeFileSync(
  join(site, 'next.html'),
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HCR next</title></head><body><h1>Next page</h1><button>Go</button><a href="hcr.html">Back</a></body></html>',
);
const server = createServer((q, r) => {
  const name = new URL(q.url ?? '/', 'http://x').pathname.slice(1) || 'hcr.html';
  try {
    const body = readFileSync(join(site, name));
    const types: Record<string, string> = {
      '.html': 'text/html',
      '.js': 'text/javascript',
      '.json': 'application/json',
    };
    r.writeHead(200, { 'content-type': types[extname(name)] ?? 'application/octet-stream' }).end(body);
  } catch {
    r.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const BASE = `http://127.0.0.1:${(server.address() as { port: number }).port}`;

// ---- the two sides, timed ----
interface Call {
  side: 'A' | 'A-full' | 'P';
  argv: string[];
  ms: number;
  bytes: number;
  ok: boolean;
}
const calls: Call[] = [];
async function call(side: Call['side'], ...argv: string[]): Promise<Envelope> {
  const full = side === 'A' ? [...argv, '--surface', 'agent-human'] : argv;
  const t0 = performance.now();
  // A call that hangs is a finding, not the end of the run: it fails after 20 s.
  const e: Envelope = await Promise.race([
    main(full, { out: () => {}, cwd: dir, env: {} }),
    new Promise<Envelope>((r) =>
      setTimeout(
        () =>
          r({
            ok: false,
            op: argv[0],
            ms: 20_000,
            err: { code: 'E_TIMEOUT', msg: 'no reply in 20 s (hcr-run)' },
          } as Envelope),
        20_000,
      ),
    ),
  ]);
  if (process.env.HCR_TRACE)
    console.error(
      `${side} ${argv.slice(0, 3).join(' ')} ${Math.round(performance.now() - t0)} ms ${e.ok ? 'ok' : e.err?.code}`,
    );
  calls.push({
    side,
    argv,
    ms: Math.round(performance.now() - t0),
    bytes: JSON.stringify(e).length,
    ok: !!e.ok,
  });
  return e;
}
const A = (...a: string[]) => call('A', ...a);
const AFull = (...a: string[]) => call('A-full', ...a);
const item = (e: Envelope) => e.items?.[0] as Record<string, any> | undefined;
/** P's eyes on the page: an element's centre (aiming only, as the HCR's "Aiming"). */
async function aim(selector: string, inPanel = false): Promise<[number, number]> {
  const root = inPanel ? "document.querySelector('[data-pb-overlay]').shadowRoot" : 'document';
  const e = await call(
    'P',
    'eval',
    `(() => { const r = ${root}.querySelector(${JSON.stringify(selector)}).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`,
  );
  return (item(e)?.value ?? [0, 0]) as [number, number];
}
/** P's hands: a real click, real typing. */
async function click([x, y]: [number, number]) {
  for (const type of ['mousePressed', 'mouseReleased'])
    await call(
      'P',
      'cdp',
      'Input.dispatchMouseEvent',
      '--params',
      JSON.stringify({ type, x, y, button: 'left', clickCount: 1 }),
    );
}
async function type(text: string) {
  await call('P', 'cdp', 'Input.insertText', '--params', JSON.stringify({ text }));
}
async function readPage(js: string) {
  return item(await call('P', 'eval', js))?.value;
}

// ---- results ----
interface Result {
  id: string;
  title: string;
  result: 'pass' | 'fail' | 'blocked';
  evidence: string;
  notes?: string;
}
const results: Result[] = [];
async function hcr(id: string, title: string, body: () => Promise<Omit<Result, 'id' | 'title'>>) {
  const only = process.argv.indexOf('--only');
  if (only > 0 && !process.argv[only + 1].split(',').includes(id.replace(/^PB-HCR-/, ''))) return;
  const from = calls.length;
  console.error(`-- ${id} ${title}`);
  try {
    results.push({ id, title, ...(await body()) });
  } catch (err) {
    results.push({ id, title, result: 'fail', evidence: '', notes: `A: threw ${(err as Error).message}` });
  }
  const mine = calls.slice(from);
  const last = results.at(-1)!;
  last.notes = `${last.notes ? `${last.notes}; ` : ''}${mine.length} calls, ${mine.reduce((n, c) => n + c.ms, 0)} ms, ${mine.reduce((n, c) => n + c.bytes, 0)} B`;
}

const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
try {
  const started = await A('session', 'start', `${BASE}/hcr.html`, '--width', '1280', '--height', '800');
  if (!started.ok) throw new Error(`session start: ${JSON.stringify(started.err)}`);
  await AFull('overlay', 'inject', '--open');

  await hcr('PB-HCR-35', 'A page alert during a session', async () => {
    await click(await aim('#alert'));
    const snap = await A('snap', '--max', '5');
    const chat = await A('chat', 'send', 'after alert');
    // The agent answers the open alert with a step (the page stays blocked until then).
    const step = await A('step', 'accept the Dialog');
    const answer = step;
    const after = await A('chat', 'send', 'after the alert closed');
    const ok = snap.ok && chat.ok && step.ok && after.ok;
    return {
      result: ok ? 'pass' : 'fail',
      evidence: `snap ${snap.ok ? 'ok' : snap.err?.code}; chat send ${chat.ok ? 'ok' : chat.err?.code}; step accept ${step.ok ? 'ok' : `${step.err?.code} ${step.err?.msg}`}; chat send after ${after.ok ? 'ok' : after.err?.code}`,
      notes: 'P: headless, so what the person sees of the alert is not observable here',
    };
  });

  await hcr('PB-HCR-36', 'What the person does on the page reaches the agent', async () => {
    for (const id of ['#load', '#boom', '#log', '#add']) await click(await aim(id));
    const net = await AFull('network');
    const logs = await AFull('logs');
    const wait = await A('wait', 'New row', '--timeout', '5000');
    const n = JSON.stringify(net);
    const l = JSON.stringify(logs);
    const pass = /data\.json/.test(n) && /200/.test(n) && /hcr-log/.test(l) && /hcr-boom/.test(l) && wait.ok;
    return {
      result: pass ? 'pass' : 'fail',
      evidence: `network data.json ${/data\.json/.test(n)}; logs hcr-log ${/hcr-log/.test(l)}, hcr-boom ${/hcr-boom/.test(l)}; wait "New row" ${wait.ok ? 'ok' : wait.err?.code}`,
    };
  });

  await hcr('PB-HCR-75', 'The panel is not recorded: typing in the chat during a recording', async () => {
    await A('open', `${BASE}/hcr.html`);
    await AFull('overlay', 'inject', '--open');
    const start = await A('record', 'start');
    await click(await aim('#email'));
    await type('ada@x.io');
    // P types in the panel's composer and sends it, while the recording runs.
    await click(await aim('#pb-text', true));
    await type('a note for the agent');
    await click(await aim('#pb-send', true));
    await click(await aim('#go'));
    // The page reports what the person did a moment later (the e2e test waits 400 ms too).
    await new Promise((r) => setTimeout(r, 600));
    const stop = await A('record', 'stop');
    const steps = JSON.stringify(stop);
    const pass = start.ok && stop.ok && /ada@x\.io/.test(steps) && !/a note for the agent/.test(steps);
    return {
      result: pass ? 'pass' : 'fail',
      evidence: `record stop: ${steps.slice(0, 300)}`,
      notes: 'section 5: "own UI is not recorded" was not covered by an automated test',
    };
  });

  await hcr('PB-HCR-74', 'Direct control in human mode: batch and --diff on the form', async () => {
    await A('open', `${BASE}/hcr.html`);
    const batch = await A(
      'batch',
      JSON.stringify([
        ['step', 'enter "ada@x.io" into the "Email" Textbox'],
        ['step', 'click the "Go" Button', '--diff'],
      ]),
    );
    const went = await readPage("document.querySelector('#went').textContent");
    const digest = await A('state.digest');
    // Human mode: only what a person sees (page and fields), never the typed value, no storage.
    const seen = JSON.stringify(digest.items ?? []);
    const kinds = Object.keys((digest.items?.[0] ?? {}) as object)
      .sort()
      .join(',');
    const digestOk = digest.ok && kinds === 'fields,page' && !seen.includes('ada@x.io');
    const pass = batch.ok && went === 'Went: ada@x.io' && digestOk;
    return {
      result: pass ? 'pass' : 'fail',
      evidence: `batch ${batch.ok ? 'ok' : `${batch.err?.code} ${batch.err?.msg}`} ${JSON.stringify(batch.items).slice(0, 200)}; page says "${went}"; state.digest in human mode: ${digest.ok ? kinds : digest.err?.code}`,
    };
  });

  await hcr('PB-HCR-76', 'CLI replies while another client works', async () => {
    const busy = (async () => {
      for (let i = 0; i < 10; i++) await AFull('snap', '--max', '5');
    })();
    const times: number[] = [];
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now();
      await A('chat', 'send', `load ${i}`);
      times.push(performance.now() - t0);
    }
    await busy;
    times.sort((a, b) => a - b);
    const p50 = Math.round(times[10]);
    const worst = Math.round(times[19]);
    return {
      result: worst < 1500 ? 'pass' : 'fail',
      evidence: `20 chat send while 10 snaps ran: median ${p50} ms, worst ${worst} ms (budget 1500 ms)`,
      notes: 'section 5: "CLI reply time while other clients run" was not covered',
    };
  });

  // Last: it ends the session.
  await hcr('PB-HCR-40', 'The browser goes away under a session', async () => {
    const sessions = item(await AFull('session', 'list'));
    // P closes the browser: the session's page closes as when its window is closed.
    // Headless has no window to close by hand: the page is closed from outside, as a closed window is.
    await AFull('cdp', 'Page.close');
    const t0 = performance.now();
    const snap = await A('snap');
    const snapMs = Math.round(performance.now() - t0);
    const chat = await A('chat', 'send', 'still there?');
    const list = await AFull('session', 'list');
    const pass = !snap.ok && snapMs < 10_000;
    return {
      result: pass ? 'pass' : 'fail',
      evidence: `snap ${snap.ok ? 'ok' : `${snap.err?.code} "${snap.err?.msg}"`} in ${snapMs} ms; chat send ${chat.ok ? 'ok' : chat.err?.code}; session list ${JSON.stringify(list.items).slice(0, 200)}`,
      notes: `before: ${JSON.stringify(sessions).slice(0, 120)}`,
    };
  });
} finally {
  await main(['session', 'stop', '--all'], { out: () => {}, cwd: dir, env: {} }).catch(() => {});
  await wb.stop();
  server.close();
  for (const f of cleanups) await f();
}

const table = [
  '| ID | Title | Result | Evidence | Notes |',
  '|---|---|---|---|---|',
  ...results.map(
    (r) =>
      `| ${r.id} | ${r.title} | ${r.result} | ${r.evidence.replaceAll('|', '/')} | ${(r.notes ?? '').replaceAll('|', '/')} |`,
  ),
].join('\n');
const bySide = (s: Call['side']) => calls.filter((c) => c.side === s);
const sum = (cs: Call[]) =>
  `${cs.length} calls, median ${[...cs].map((c) => c.ms).sort((a, b) => a - b)[Math.floor(cs.length / 2)] ?? 0} ms, ${cs.reduce((n, c) => n + c.bytes, 0)} B`;
console.log(table);
console.log(`\nA: ${sum(bySide('A'))}; A-full: ${sum(bySide('A-full'))}; P: ${sum(bySide('P'))}`);
const slow = [...calls].sort((a, b) => b.ms - a.ms).slice(0, 5);
console.log(`Slowest: ${slow.map((c) => `${c.argv.slice(0, 2).join(' ')} ${c.ms} ms`).join('; ')}`);
const out = process.argv.indexOf('--json');
if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify({ results, calls }, null, 1));
process.exit(results.some((r) => r.result === 'fail') ? 1 : 0);
