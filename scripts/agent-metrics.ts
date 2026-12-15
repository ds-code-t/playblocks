// Agent metrics: what an agent pays, in time and reply size, for the calls it makes most, on a local
// page and in the Workbench. The same rows as the Windows runs in docs/review/agent-control-retest-2026-12-14.md
// (section 4 to 6) and docs/review/gui-test-2026-12-14-r2.md (wb.snap and other metrics), so the
// numbers can be compared. Targeted, not a regression run. Run after `npm run build`:
//   node scripts/agent-metrics.ts [--json out.json]
// Bytes are the JSON envelope an agent reads; tokens are bytes / 4.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { chromium } from '@playwright/test';
import { loadRegistry, main } from '../src/cli/index.ts';
import { detectBrowsers } from '../src/config/index.ts';
import { serveMcp } from '../src/mcp/server.ts';
import type { Envelope } from '../src/registry/index.ts';
import { startWorkbench } from '../src/workbench/index.ts';
import { freshProject } from './testkit.ts';

interface Row {
  area: string;
  call: string;
  n: number;
  medianMs: number;
  worstMs: number;
  bytes: number;
  tokens: number;
  ok: boolean;
  note?: string;
}
const rows: Row[] = [];
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];

async function measure(
  area: string,
  call: string,
  n: number,
  run: () => Promise<Envelope>,
  note?: string,
): Promise<Envelope> {
  const ms: number[] = [];
  let last: Envelope | undefined;
  let bytes = 0;
  for (let i = 0; i < n; i++) {
    const t0 = performance.now();
    last = await run();
    ms.push(performance.now() - t0);
    bytes = JSON.stringify(last).length;
  }
  rows.push({
    area,
    call,
    n,
    medianMs: Math.round(median(ms)),
    worstMs: Math.round(Math.max(...ms)),
    bytes,
    tokens: Math.round(bytes / 4),
    ok: !!last?.ok,
    ...(note ? { note } : {}),
    ...(last?.ok ? {} : { note: `${note ? `${note}; ` : ''}${last?.err?.code}: ${last?.err?.msg}` }),
  });
  return last!;
}

// ---- a small app: a form, a list with Delete behind a confirm ----
const PAGE = `<!doctype html><html><head><title>Orders</title></head><body>
<nav><a href="#">Home</a> <a href="#">Orders</a> <a href="#">Help</a></nav>
<main><h1>Orders</h1>
<form onsubmit="event.preventDefault(); add()">
  <label>Name <input id="name"></label>
  <label>Email <input id="email" type="email"></label>
  <label>Plan <select id="plan"><option>Basic</option><option>Pro</option></select></label>
  <button>Save</button>
</form>
<table id="rows"><tr><th>Name</th><th>Plan</th><th></th></tr></table>
<p id="note" role="status"></p></main>
<script>
function add() {
  const tr = document.createElement('tr');
  tr.innerHTML = '<td>' + document.querySelector('#name').value + '</td><td>' + document.querySelector('#plan').value + '</td><td><button onclick="del(this)">Delete</button></td>';
  document.querySelector('#rows').append(tr);
  document.querySelector('#note').textContent = 'Saved';
}
function del(b) { if (confirm('Delete this row?')) { b.closest('tr').remove(); document.querySelector('#note').textContent = 'Deleted'; } }
for (let i = 0; i < 40; i++) { document.querySelector('#name').value = 'Row ' + i; add(); }
document.querySelector('#name').value = '';
document.querySelector('#note').textContent = '';
</script></body></html>`;

function serve(_req: IncomingMessage, res: ServerResponse): void {
  res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
}

async function pageSession(cwd: string, url: string) {
  const cli = (...argv: string[]) => main(argv, { out: () => {}, cwd, env: {} });
  const A = 'page session';
  await measure(A, 'session start <url>', 1, () => cli('session', 'start', url));
  await measure(A, 'snap', 5, () => cli('snap'));
  await measure(A, 'snap --max 15', 3, () => cli('snap', '--max', '15'));
  await measure(A, 'snap --roles button', 3, () => cli('snap', '--roles', 'button'));
  await measure(A, 'find the "Save" Button', 5, () => cli('find', 'the "Save" Button'));
  await measure(A, 'step click', 5, () => cli('step', 'click the "Help" Link'));
  await measure(A, 'step --receipt false', 5, () =>
    cli('step', 'click the "Help" Link', '--receipt', 'false'),
  );
  await measure(A, 'step enter text', 3, () => cli('step', 'enter "Ada" into the "Name" Textbox'));
  await measure(A, 'step --diff (one change)', 3, () => cli('step', 'click the "Save" Button', '--diff'));
  await measure(A, 'watch --since 0', 3, () => cli('watch', '--since', '0'));
  await measure(A, 'state.digest', 3, () => cli('state.digest'));
  await measure(A, 'screenshot --marks', 1, () => cli('screenshot', '--marks'));
  await measure(A, 'attention.rules', 1, () => cli('attention.rules'));
  await measure(A, 'session stop', 1, () => cli('session', 'stop'));
  // Lean session.
  await measure(A, 'session start <url> --lean', 1, () => cli('session', 'start', url, '--lean'));
  await measure(A, 'snap (lean)', 5, () => cli('snap'));
  await measure(A, 'step click (lean)', 5, () => cli('step', 'click the "Help" Link'));
  await measure(A, 'watch --since 0 (lean)', 3, () => cli('watch', '--since', '0'));
  await measure(A, 'session stop', 1, () => cli('session', 'stop'));
}

/** The realistic task of the Windows runs: fill the form, save, see the change, delete with the confirm, check state. */
async function task(cwd: string, url: string) {
  const cli = (...argv: string[]) => main(argv, { out: () => {}, cwd, env: {} });
  const run = async (style: string, calls: string[][]) => {
    let bytes = 0;
    let ok = true;
    let note: string | undefined;
    const t0 = performance.now();
    let snapId = '';
    for (const c0 of calls) {
      // snap.diff compares with the snapshot taken earlier in the same task.
      const c = c0[0] === 'snap.diff' ? ['snap.diff', '--since', snapId] : c0;
      const e = await cli(...c);
      // A snap reply names its snapshot only by file (.playblocks/snapshots/s1-1.json).
      const head = e.items?.[0] as { id?: string; file?: string } | undefined;
      const id = head?.id ?? head?.file?.match(/([^/\\]+)\.json$/)?.[1];
      if (c[0] === 'snap' && id && !snapId) snapId = id;
      bytes += JSON.stringify(e).length;
      if (!e.ok) {
        ok = false;
        note ??= `${c.slice(0, 2).join(' ')}: ${e.err?.code} ${e.err?.msg}`;
      }
    }
    const ms = Math.round(performance.now() - t0);
    rows.push({
      area: 'task',
      call: style,
      n: calls.length,
      medianMs: ms,
      worstMs: ms,
      bytes,
      tokens: Math.round(bytes / 4),
      ok,
      ...(note ? { note } : {}),
    });
    await cli('session', 'stop');
  };
  await run('one call per action', [
    ['session', 'start', url],
    ['snap'],
    ['step', 'enter "Ada" into the "Name" Textbox'],
    ['step', 'enter "ada@x.io" into the "Email" Textbox'],
    ['step', 'click the "Save" Button'],
    ['snap.diff'],
    ['step', 'dismiss the next Dialog, then click the last "Delete" Button'],
    ['snap'],
    ['state.digest'],
  ]);
  await run('batch and --diff', [
    ['session', 'start', url],
    ['snap', '--max', '15'],
    [
      'batch',
      JSON.stringify([
        ['step', 'enter "Ada" into the "Name" Textbox'],
        ['step', 'enter "ada@x.io" into the "Email" Textbox'],
        ['step', 'click the "Save" Button', '--diff'],
      ]),
    ],
    ['step', 'dismiss the next Dialog, then click the last "Delete" Button', '--diff'],
    ['state.digest'],
  ]);
  await run('batch and --diff, lean', [
    ['session', 'start', url, '--lean'],
    ['snap', '--max', '15'],
    [
      'batch',
      JSON.stringify([
        ['step', 'enter "Ada" into the "Name" Textbox'],
        ['step', 'enter "ada@x.io" into the "Email" Textbox'],
        ['step', 'click the "Save" Button', '--diff'],
      ]),
    ],
    ['step', 'dismiss the next Dialog, then click the last "Delete" Button', '--diff'],
    ['state.digest'],
  ]);
}

async function discovery(cwd: string) {
  const cli = (...argv: string[]) => main(argv, { out: () => {}, cwd, env: {} });
  const A = 'discovery';
  await measure(A, 'agents guide', 1, () => cli('agents', 'guide'));
  const idx = await measure(A, 'ops (the group index)', 1, () => cli('ops'));
  await measure(A, 'ops --all', 1, () => cli('ops', '--all'));
  await measure(A, 'grammar.card', 1, () => cli('grammar.card'));
  await measure(A, 'grammar.card --full', 1, () => cli('grammar.card', '--full'));
  for (const g of (idx.items ?? []) as { group?: string }[])
    if (g.group) await measure(A, `ops ${g.group}`, 1, () => cli('ops', g.group!));
  // MCP: initialize and tools/list, as an agent's client reads them.
  const registry = await loadRegistry();
  const input = new PassThrough();
  const output = new PassThrough();
  const replies: string[] = [];
  let buf = '';
  output.on('data', (d) => {
    buf += String(d);
    let k = buf.indexOf('\n');
    while (k >= 0) {
      replies.push(buf.slice(0, k));
      buf = buf.slice(k + 1);
      k = buf.indexOf('\n');
    }
  });
  const served = serveMcp({ registry, input, output, cwd });
  const ask = async (id: number, method: string, params: unknown) => {
    const before = replies.length;
    const t0 = performance.now();
    input.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
    while (replies.length === before) await new Promise((r) => setTimeout(r, 2));
    return { ms: performance.now() - t0, text: replies[replies.length - 1] };
  };
  const init = await ask(1, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'metrics', version: '1' },
  });
  const list = await ask(2, 'tools/list', {});
  for (const [call, r] of [
    ['MCP initialize', init],
    ['MCP tools/list', list],
  ] as const)
    rows.push({
      area: A,
      call,
      n: 1,
      medianMs: Math.round(r.ms),
      worstMs: Math.round(r.ms),
      bytes: r.text.length,
      tokens: Math.round(r.text.length / 4),
      ok: !r.text.includes('"error"'),
    });
  input.end();
  await served.catch(() => {});
}

function bigSpec(): string {
  const tests = [1, 2, 3].map(
    (t) =>
      `test('flow ${t}', async () => {\n${Array.from({ length: 80 }, (_, i) =>
        i % 2
          ? `  await pb('click the "Next ${i}" Button');`
          : `  await pb('enter "v${i}" into the "Field ${i}" Textbox');`,
      ).join('\n')}\n});`,
  );
  return `import { pb, test } from 'playblocks';\n\n${tests.join('\n\n')}\n`;
}

async function workbench(cwd: string) {
  // A project with PlayBlocks installed, as the e2e tests make one (the built package from dist/).
  mkdirSync(join(cwd, 'tests'), { recursive: true });
  mkdirSync(join(cwd, 'data'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), '{ "type": "module" }\n');
  writeFileSync(join(cwd, 'tests', 'big.spec.ts'), bigSpec());
  writeFileSync(
    join(cwd, 'tests', 'small.spec.ts'),
    `import { pb, test } from 'playblocks';\n\ntest('a', async () => {\n  await pb('click the "Save" Button');\n  await pb('save "1" as "a"');\n});\n`,
  );
  writeFileSync(join(cwd, 'data', 'users.yaml'), 'admin:\n  name: Ada\n  role: admin\n');
  const cli = (...argv: string[]) => main(argv, { out: () => {}, cwd, env: {} });
  const A = 'workbench';
  const wb = await startWorkbench({ cwd, registry: await loadRegistry() });
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
    const t0 = performance.now();
    await page.goto(wb.url);
    await page.waitForSelector('body[data-ready]');
    rows.push({
      area: A,
      call: 'first page load to ready',
      n: 1,
      medianMs: Math.round(performance.now() - t0),
      worstMs: Math.round(performance.now() - t0),
      bytes: 0,
      tokens: 0,
      ok: true,
    });
    await measure(A, 'wb.state (nothing open)', 3, () => cli('wb.state'));
    await measure(A, 'wb.open small spec', 1, () => cli('wb.open', 'tests/small.spec.ts'));
    await measure(A, 'wb.snap (small spec)', 3, () => cli('wb.snap'));
    await measure(A, 'wb.open big spec (3 x 80 steps)', 1, () => cli('wb.open', 'tests/big.spec.ts'));
    await measure(A, 'wb.state (big spec open)', 3, () => cli('wb.state'));
    const s = await measure(A, 'wb.snap (big spec)', 3, () => cli('wb.snap'));
    const counter = String((s.items?.[0] as { counter?: number })?.counter ?? 0);
    await measure(A, 'wb.snap --since (unchanged)', 3, () => cli('wb.snap', '--since', counter));
    await measure(A, 'wb.snap --max 40', 3, () => cli('wb.snap', '--max', '40'));
    await measure(A, 'wb.snap --deep', 1, () => cli('wb.snap', '--deep'));
    await measure(A, 'wb.select #5', 3, () => cli('wb.select', '#5'));
    await measure(A, 'wb.mark block #3 --note', 3, () =>
      cli('wb.mark', 'block:#3', '--style', 'point', '--note', 'here'),
    );
    await measure(A, 'wb.unmark --all', 1, () => cli('wb.unmark', '--all'));
    await measure(A, 'spec.tree big', 3, () => cli('spec.tree', 'tests/big.spec.ts'));
    await measure(A, 'spec.tree big --depth 3', 3, () =>
      cli('spec.tree', 'tests/big.spec.ts', '--depth', '3'),
    );
    await measure(A, 'spec.scope big --line 100', 3, () =>
      cli('spec.scope', 'tests/big.spec.ts', '--line', '100'),
    );
    await measure(A, 'grammar.suggest near miss', 3, () => cli('grammar.suggest', 'press the Save buton'));
    await measure(A, 'defs.tree (top)', 3, () => cli('defs.tree'));
    await measure(A, 'defs.tree builtin/global --counts', 3, () =>
      cli('defs.tree', 'builtin/global', '--counts'),
    );
    await measure(A, 'project.search Save', 3, () => cli('project.search', 'Save'));
    await measure(A, 'test --only (one step, Workbench run)', 1, () =>
      cli(
        'test',
        '--files',
        'tests/small.spec.ts',
        '--workbench',
        '--only',
        'save "1" as "a"',
        '--stream',
        'false',
      ),
    );
    await measure(A, 'trail.state', 3, () => cli('trail.state'));
  } finally {
    await browser.close();
    await wb.stop();
  }
}

function markdown(): string {
  const head =
    '| Area | Call | n | Median ms | Worst ms | Bytes | About tokens | ok |\n| --- | --- | --- | --- | --- | --- | --- | --- |';
  return [
    head,
    ...rows.map(
      (r) =>
        `| ${r.area} | \`${r.call}\` | ${r.n} | ${r.medianMs} | ${r.worstMs} | ${r.bytes} | ${r.tokens} | ${r.ok ? 'yes' : `**no**${r.note ? `: ${r.note.slice(0, 120)}` : ''}`} |`,
    ),
  ].join('\n');
}

const server = createServer(serve);
await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
const base = join(tmpdir(), `pb-metrics-${Date.now()}`);
mkdirSync(base, { recursive: true });
const pageDir = join(base, 'page');
mkdirSync(pageDir);
const cleanups: (() => unknown)[] = [];
try {
  // The Workbench first: a page session starts the local hub, and wb.* calls would go to it.
  await workbench(freshProject({ after: (f) => cleanups.push(f) }, {}));
  await discovery(pageDir);
  await pageSession(pageDir, url);
  await task(pageDir, url);
} finally {
  for (const f of cleanups) await f();
  await main(['session', 'stop', '--all'], { out: () => {}, cwd: pageDir, env: {} }).catch(() => {});
  await main(['host', 'stop'], { out: () => {}, cwd: pageDir, env: {} }).catch(() => {});
  server.close();
}
const out = process.argv.indexOf('--json');
if (out > 0) writeFileSync(process.argv[out + 1], JSON.stringify(rows, null, 1));
console.log(markdown());
process.exit(0);
