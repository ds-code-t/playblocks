// Agent operations on Chrome: stored bodies, fingerprints, marks, a picture diff, emulation, styles,
// listeners, a trace, the accessibility query, and OCR of a screenshot. No other window is used.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

const PAGE = `<!doctype html><html><head><title>Page tools</title>
<meta name="viewport" content="width=device-width">
<style>
:root { --ink: #112233; }
body { margin: 0; background: #ffffff; color: #112233; }
button, h1, p { background: #ffffff; color: var(--ink); }
h1 { font-size: 64px; }
.old { color: red; margin: 4px; }
@media (prefers-color-scheme: dark) {
  body, button, h1, p { background: #111111; color: #eeeeee; }
}
</style></head><body>
<h1>Hello</h1>
<p id="paint" class="old" style="color: var(--ink)">Painted</p>
<button id="save" data-testid="save">Keep</button>
<button id="a">Save</button>
<button id="b">Save</button>
<script>
document.getElementById('save').addEventListener('click', function onSave() {});
document.getElementById('a').addEventListener('click', function onA() {});
</script>
</body></html>`;

function serve(portBox: { port: number }) {
  return createServer((q, r) => {
    const url = q.url ?? '/';
    const send = (code: number, type: string, body: string, extra?: Record<string, string>) => {
      r.writeHead(code, { 'content-type': type, ...extra });
      r.end(body);
    };
    if (url.startsWith('/data.json')) {
      const pad = 'word '.repeat(40);
      send(200, 'application/json', JSON.stringify({ mark: 'zephyr-body-77', pad, tail: 'far-marker-99' }), {
        authorization: 'Bearer zephyr-secret',
      });
      return;
    }
    if (url.startsWith('/hop')) {
      r.writeHead(302, { location: `http://127.0.0.1:${portBox.port}/land` });
      r.end();
      return;
    }
    if (url.startsWith('/land')) return send(200, 'text/plain', 'landed');
    if (url.startsWith('/block.js'))
      return send(200, 'text/javascript', 'const t0 = Date.now(); while (Date.now() - t0 < 300) {}');
    send(200, 'text/html', PAGE);
  });
}

function listen(server: ReturnType<typeof createServer>): Promise<number> {
  return new Promise((res) =>
    server.listen(0, '127.0.0.1', () => res((server.address() as { port: number }).port)),
  );
}

test('bodies, fingerprints, marks and a picture diff stay small', { timeout: 180_000 }, async (t) => {
  const portBox = { port: 0 };
  const server = serve(portBox);
  portBox.port = await listen(server);
  t.after(() => server.close());
  const cwd = tempDir(t, 'pb-p68a-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const started = await cli('session', 'start', `http://127.0.0.1:${portBox.port}/`);
  assert.ok(started.ok, JSON.stringify(started.err));
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
  });
  const fetched = await cli(
    'eval',
    `() => Promise.all([fetch('/data.json', { headers: { Authorization: 'Bearer zephyr-secret' } }).then((r) => r.text()), fetch('/hop').then((r) => r.text())])`,
  );
  assert.ok(fetched.ok, JSON.stringify(fetched.err));
  const watched = await cli('watch', '--kinds', 'net', '--limit', '40');
  assert.ok(watched.ok, JSON.stringify(watched.err));
  const rows =
    (watched.items?.[0] as { rows?: { sub?: string; id?: number; url?: string; redirects?: string[] }[] })
      ?.rows ?? [];
  const dataId = rows.filter((r) => String(r.url ?? '').includes('/data.json')).at(-1)?.id;
  const finished = rows.find((r) => r.sub === 'finished' && r.id === dataId);
  assert.ok(finished, JSON.stringify(rows.slice(-6)));
  const got = await cli('net.get', String(dataId));
  assert.equal(got.op, 'net.get');
  assert.ok(got.ok, JSON.stringify(got.err));
  const body = JSON.stringify(got.items);
  assert.match(body, /body:[0-9a-f]{12}/);
  assert.equal(body.includes('zephyr-secret'), false, body.slice(0, 500));
  assert.equal(body.includes('zephyr-body-77'), false);
  assert.match(body, /timing|protocol|initiator|bytes/);
  const hopId = rows
    .filter((r) => String(r.url ?? '').includes('/hop') || String(r.url ?? '').includes('/land'))
    .at(-1)?.id;
  if (hopId !== undefined) {
    const hop = await cli('net.get', String(hopId));
    assert.ok(hop.ok, JSON.stringify(hop.err));
    const hopText = JSON.stringify(hop.items);
    assert.match(hopText, /redirects|protocol|timing/);
  }
  const found = await cli('net.search', 'zephyr-body-77');
  assert.equal(found.op, 'net.search');
  assert.ok(found.ok, JSON.stringify(found.err));
  const hits = JSON.stringify(found.items);
  // The search folds punctuation, so the stored "zephyr-body-77" is reported as words.
  assert.match(hits, /zephyr body 77/);
  assert.match(hits, /body:[0-9a-f]{12}/);
  assert.equal(hits.includes('far-marker-99'), false, hits.slice(0, 400));

  const snap = await cli('snap');
  assert.ok(snap.ok, JSON.stringify(snap.err));
  const lines = (snap.items ?? []).filter((x): x is string => typeof x === 'string');
  const save = lines.filter((l) => /button "Save"/.test(l));
  const fps = save.map((l) => /fp:([0-9a-f]{12})/.exec(l)?.[1]).filter((x): x is string => !!x);
  const counts = new Map<string, number>();
  for (const fp of fps) counts.set(fp, (counts.get(fp) ?? 0) + 1);
  const collide = [...counts.entries()].find(([, n]) => n > 1)?.[0];
  const unique = lines
    .filter((l) => /button "Keep"/.test(l))
    .map((l) => /fp:([0-9a-f]{12})/.exec(l)?.[1])
    .find((x): x is string => !!x);
  assert.ok(collide, lines.filter((l) => l.includes('button')).join('\n'));
  assert.ok(unique, lines.join('\n').slice(0, 800));
  const again = await cli('snap', '--since', 's1-1');
  assert.ok(again.ok, JSON.stringify(again.err));
  const againText = (again.items ?? []).filter((x) => typeof x === 'string').join('\n');
  assert.match(againText, /no changes/);
  const same = await cli('find', `fp:${unique}`);
  assert.equal(same.items?.length, 1);
  const many = await cli('find', `fp:${collide}`);
  assert.ok((many.items?.length ?? 0) >= 2, JSON.stringify(many.items));
  const bad = await cli('act', 'click', `fp:${collide}`);
  assert.equal(bad.ok, false);
  assert.equal(bad.err?.code, 'E_INPUT');
  assert.match(bad.err?.cause ?? '', /may/);
  const renamed = await cli(
    'eval',
    `() => { document.querySelector('[data-testid=save]').textContent = 'Saved'; }`,
  );
  assert.ok(renamed.ok, JSON.stringify(renamed.err));
  const after = await cli('snap');
  const afterText = (after.items ?? []).filter((x) => typeof x === 'string').join('\n');
  assert.equal(afterText.includes(`fp:${unique}`), false);

  // Nothing to compare yet: no picture named and no screenshot taken in this session.
  const nothing = await cli('screenshot.diff');
  assert.equal(nothing.ok, false);
  assert.equal(nothing.err?.code, 'E_INPUT');
  const nowNow = await cli('screenshot.diff', 'now', 'now');
  assert.equal(nowNow.err?.code, 'E_INPUT');
  const marked = await cli('screenshot', '--marks');
  assert.ok(marked.ok, JSON.stringify(marked.err));
  const markItem = marked.items?.[0] as { marks?: { n: number; ref: string }[] } | undefined;
  const marks = markItem?.marks ?? [];
  assert.equal(marks.length, 3, JSON.stringify(marks));
  assert.deepEqual(
    marks.map((m) => m.n),
    [1, 2, 3],
  );
  const plain = await cli('screenshot', 'plain.png');
  assert.ok(plain.ok, JSON.stringify(plain.err));
  const shotItem = plain.items?.[0] as { file?: string } | undefined;
  const file = shotItem?.file ?? '';
  assert.ok(file);
  // With no picture named, the default compares the screen now with the last plain screenshot.
  const unchanged = await cli('screenshot.diff');
  assert.ok(unchanged.ok, JSON.stringify(unchanged.err));
  assert.deepEqual(unchanged.items?.[0], { changed: 0, kind: 'same' });
  const diff = await cli('screenshot.diff', file, 'now');
  assert.equal(diff.op, 'screenshot.diff');
  assert.ok(diff.ok, JSON.stringify(diff.err));
  const d0 = diff.items?.[0] as { kind?: string; changed?: number };
  assert.ok(d0.kind === 'same' || d0.kind === 'shift' || d0.kind === 'new');
  assert.equal(typeof d0.changed, 'number');
  assert.equal(JSON.stringify(diff.items).includes('data:image'), false);
  // A marked screenshot keeps its unmarked screen as the last one: the marks are never a change.
  assert.ok((await cli('screenshot', '--marks')).ok);
  const afterMarks = await cli('screenshot.diff');
  assert.ok(afterMarks.ok, JSON.stringify(afterMarks.err));
  assert.deepEqual(afterMarks.items?.[0], { changed: 0, kind: 'same' });
  // The page changes: the default sees it, exactly as naming the last plain screenshot does.
  assert.ok((await cli('screenshot', 'before-change.png')).ok);
  assert.ok(
    (
      await cli(
        'eval',
        `() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:300px;height:200px;background:#c00'; document.body.append(d); }`,
      )
    ).ok,
  );
  const changed = await cli('screenshot.diff');
  assert.ok(changed.ok, JSON.stringify(changed.err));
  const c0 = changed.items?.[0] as { changed: number; kind: string };
  assert.ok(c0.changed > 0 && c0.kind !== 'same', JSON.stringify(c0));
  const named = await cli('screenshot.diff', 'before-change.png', 'now');
  assert.deepEqual(changed.items, named.items);

  // Reading words from a picture needs the Windows OCR engine; where it is absent the op says so.
  const words = await cli('shots.text', file);
  assert.equal(words.op, 'shots.text');
  const absent = words.err?.code === 'E_UNSUPPORTED' && words.err.msg;
  await t.test('the words on the picture are read', { skip: absent || false }, () => {
    assert.ok(words.ok, JSON.stringify(words.err));
    assert.match(JSON.stringify(words.items), /Hello/i);
  });
});

test('emulation, styles, listeners, a trace and the accessibility query', { timeout: 180_000 }, async (t) => {
  const portBox = { port: 0 };
  const server = serve(portBox);
  portBox.port = await listen(server);
  t.after(() => server.close());
  const cwd = tempDir(t, 'pb-p68b-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  assert.ok((await cli('session', 'start', `http://127.0.0.1:${portBox.port}/`)).ok);
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
  });
  const base = await cli('snap');
  assert.ok(base.ok, JSON.stringify(base.err));
  const dark = await cli('emulate', '--color-scheme', 'dark');
  assert.equal(dark.op, 'emulate');
  assert.ok(dark.ok, JSON.stringify(dark.err));
  assert.match(JSON.stringify(dark.items), /colorScheme/);
  const coloured = await cli('snap.diff', '--since', 's1-1');
  assert.ok(coloured.ok, JSON.stringify(coloured.err));
  assert.match(JSON.stringify(coloured.items), /~ colour/);
  const reset = await cli('emulate', '--reset');
  assert.ok(reset.ok, JSON.stringify(reset.err));
  const restored = await cli('snap.diff', '--since', 's1-1');
  assert.ok(restored.ok, JSON.stringify(restored.err));
  assert.equal(
    JSON.stringify(restored.items).includes('~ colour'),
    false,
    JSON.stringify(restored.items).slice(0, 500),
  );

  const sized = await cli('emulate', '--viewport', '390x844x2,mobile,touch');
  assert.ok(sized.ok, JSON.stringify(sized.err));
  const width = await cli('eval', '() => window.innerWidth');
  const widthItem = width.items?.[0] as { value?: number } | undefined;
  assert.equal(widthItem?.value, 390);

  const fast = await cli(
    'eval',
    `() => { const t = performance.now(); return fetch('/land').then(() => Math.round(performance.now() - t)); }`,
  );
  assert.ok(fast.ok, JSON.stringify(fast.err));
  const slowOn = await cli('emulate', '--network', 'slow-4g');
  assert.ok(slowOn.ok, JSON.stringify(slowOn.err));
  const slow = await cli(
    'eval',
    `() => { const t = performance.now(); return fetch('/land?x=1').then(() => Math.round(performance.now() - t)); }`,
  );
  assert.ok(slow.ok, JSON.stringify(slow.err));
  const fastItem = fast.items?.[0] as { value?: number } | undefined;
  const slowItem = slow.items?.[0] as { value?: number } | undefined;
  const fastMs = fastItem?.value ?? 0;
  const slowMs = slowItem?.value ?? 0;
  assert.ok(slowMs >= Math.max(100, fastMs * 3), `slow ${slowMs} fast ${fastMs}`);
  assert.ok((await cli('emulate', '--network', 'online')).ok);

  const snap = await cli('snap');
  const lines = (snap.items ?? []).filter((x): x is string => typeof x === 'string');
  const paint = lines.find((l) => l.includes('Painted'));
  const keep = lines.find((l) => l.includes('button "Keep"'));
  assert.ok(paint && keep, lines.join('\n').slice(0, 600));
  const styled = await cli('styles', paint.split(' ')[0]!);
  assert.equal(styled.op, 'styles');
  assert.ok(styled.ok, JSON.stringify(styled.err));
  const styleText = JSON.stringify(styled.items);
  assert.match(styleText, /wins/);
  assert.match(styleText, /overridden/);
  assert.match(styleText, /--ink|112233|#112233/i);
  assert.ok(styleText.length < 2048, String(styleText.length));
  const heard = await cli('listeners', keep.split(' ')[0]!);
  assert.equal(heard.op, 'listeners');
  assert.ok(heard.ok, JSON.stringify(heard.err));
  const heardText = JSON.stringify(heard.items);
  assert.match(heardText, /click/);
  assert.match(heardText, /line \d+/);

  assert.ok((await cli('perf.trace', 'start')).ok);
  const ran = await cli(
    'eval',
    `() => new Promise((res, rej) => { const s = document.createElement('script'); s.src = '/block.js'; s.onload = () => res('ran'); s.onerror = () => rej(new Error('script')); document.body.appendChild(s); })`,
  );
  assert.ok(ran.ok, JSON.stringify(ran.err));
  const stopped = await cli('perf.trace', 'stop');
  assert.equal(stopped.op, 'perf.trace');
  assert.ok(stopped.ok, JSON.stringify(stopped.err));
  const traceItem = stopped.items?.[0] as { file?: string } | undefined;
  const traceFile = traceItem?.file;
  assert.ok(traceFile && existsSync(join(cwd, traceFile)), traceFile);
  const insights = await cli('perf.insights');
  assert.equal(insights.op, 'perf.insights');
  assert.ok(insights.ok, JSON.stringify(insights.err));
  const insight = insights.items?.[0] as { lines?: string[]; bytes?: number };
  assert.ok((insight.lines?.length ?? 0) <= 5);
  assert.ok((insight.bytes ?? 0) < 2048);
  assert.match(insight.lines?.join('\n') ?? '', /block\.js/);

  const ax = await cli('ax.query', '--role', 'button', '--name', 'Keep');
  assert.equal(ax.op, 'ax.query');
  assert.ok(ax.ok, JSON.stringify(ax.err));
  assert.match(JSON.stringify(ax.items), /button/);
  const full = await cli('ax.query', '--full');
  assert.ok(full.ok, JSON.stringify(full.err));
  const tree = full.items?.[0] as { file?: string; nodes?: number };
  assert.equal(typeof tree.nodes, 'number');
  assert.ok(tree.nodes! > 0);
  assert.ok(tree.file && existsSync(join(cwd, tree.file)));
  assert.equal(Array.isArray(tree.nodes), false);
});
