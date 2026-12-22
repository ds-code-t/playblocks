// Breadcrumbs, a standing view, and a state digest (human and full). Chrome only.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { hashText } from '../watch/index.ts';

const MAP = JSON.stringify({
  version: 3,
  file: 'boom.js',
  sources: ['app.ts'],
  names: [],
  mappings: 'AAAA',
});

const PAGE = `<!doctype html><title>State digest</title>
<button id="go">Go</button><button id="other">Other</button>
<p><label>Nick <input id="nick"></label> <label>Password <input type="password" id="pw"></label></p>
<script src="/boom.js"></script>
<script>
document.getElementById('go').addEventListener('click', function () { fetch('/missing').catch(function () {}); });
</script>`;

const BOOM = `throw new Error('mapped-boom');\n//# sourceMappingURL=data:application/json,${encodeURIComponent(MAP)}\n`;

test('a page error becomes a breadcrumb, a view keeps one control, and storage hashes hide the value', {
  timeout: 120_000,
}, async (t) => {
  const server = createServer((q, r) => {
    if (q.url === '/boom.js') {
      r.writeHead(200, { 'content-type': 'text/javascript' });
      r.end(BOOM);
      return;
    }
    r.writeHead(q.url === '/missing' ? 500 : 200, { 'content-type': 'text/html' });
    r.end(q.url === '/missing' ? 'no' : PAGE);
  });
  await new Promise<void>((res) => server.listen(0, '127.0.0.1', res));
  t.after(() => server.close());
  const port = (server.address() as { port: number }).port;
  const cwd = tempDir(t, 'pb-p67-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const started = await cli('session', 'start', `http://127.0.0.1:${port}/`);
  assert.ok(started.ok, JSON.stringify(started.err));
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
  });
  const secret = 's3cret-value';
  const stored = await cli(
    'eval',
    `() => { localStorage.setItem('token', ${JSON.stringify(secret)}); document.cookie = 'a=b; SameSite=None'; document.getElementById('nick').value = 'Ada'; document.getElementById('pw').value = ${JSON.stringify(secret)}; }`,
  );
  assert.ok(stored.ok, JSON.stringify(stored.err));
  const snap = await cli('snap');
  assert.ok(snap.ok, JSON.stringify(snap.err));
  // The page error is published once the source map is read, so the flag lands on whichever call is in flight.
  const first = [...(started.attention ?? []), ...(stored.attention ?? []), ...(snap.attention ?? [])];
  const codes = first.map((f) => f.reason).join(' ');
  assert.match(codes, /threw|failed|error/i, JSON.stringify(first));
  const again = await cli('snap');
  const repeated = (again.attention ?? []).some((f) => first.some((g) => g.ptr === f.ptr));
  assert.equal(repeated, false);
  const fields = await cli('snap', '--fields', 'url');
  assert.equal(fields.attention, undefined);

  const bad = await cli('view', 'set', 'mine', 'not a sentence');
  assert.equal(bad.ok, false);
  assert.match(bad.err?.cause ?? '', /may/);
  assert.ok((await cli('view', 'set', 'mine', 'click the "Go" Button')).ok, JSON.stringify(bad.err));
  const sliced = await cli('snap', '--view', 'mine');
  assert.ok(sliced.ok, JSON.stringify(sliced.err));
  const lines = (sliced.items ?? []).filter((x) => typeof x === 'string') as string[];
  assert.ok(lines.some((l) => l.includes('Go')));
  assert.equal(
    lines.some((l) => l.includes('Other')),
    false,
  );

  // Human mode (the default, and a human-mode surface): only what a person sees.
  let human0: Record<string, unknown> | undefined;
  for (const human of [
    await cli('state', 'digest'),
    await cli('state', 'digest', '--surface', 'agent-human'),
  ]) {
    assert.ok(human.ok, JSON.stringify(human.err));
    const seen = human.items?.[0] as Record<string, { name: string }[]>;
    assert.deepEqual(Object.keys(seen).sort(), ['fields', 'page']);
    assert.deepEqual(
      seen.page.map((r) => r.name),
      ['url', 'title', 'text'],
    );
    assert.equal(JSON.stringify(seen).includes('token'), false, 'storage is not what a person sees');
    assert.deepEqual(
      seen.fields.map((r) => r.name),
      ['textbox "Nick"', 'textbox "Password"'],
    );
    // A secret field's value is never captured: neither it nor its hash is in the reply.
    const text = JSON.stringify(seen);
    assert.equal(text.includes(secret) || text.includes(hashText(secret)), false, text);
    human0 ??= seen;
  }
  const digest = await cli('state', 'digest', '--mode', 'full');
  assert.ok(digest.ok, JSON.stringify(digest.err));
  const body = JSON.stringify(digest.items);
  assert.equal(body.includes(secret), false);
  assert.match(body, /token/);
  // Human mode is a subset of full mode: the same page and fields, and storage besides.
  const full = digest.items?.[0] as Record<string, unknown>;
  assert.deepEqual({ page: full.page, fields: full.fields }, human0);
  const diff = await cli('state', 'diff', '--mode', 'full');
  assert.ok(diff.ok, JSON.stringify(diff.err));
  assert.match(JSON.stringify(diff.items), /local:token/);
  // state.clear removes it, names what it removed, and returns no value.
  const cleared = await cli('state', 'clear');
  assert.ok(cleared.ok, JSON.stringify(cleared.err));
  assert.match(JSON.stringify(cleared.items), /local:token/);
  assert.equal(JSON.stringify(cleared.items).includes(secret), false);
  assert.equal(JSON.stringify(cleared.items).includes('page:'), false, 'clear names storage only');
  const after = await cli('state', 'digest', '--mode', 'full');
  assert.equal(JSON.stringify(after.items).includes('token'), false);

  const seen = await cli('watch', '--kinds', 'error', '--wait', '2000');
  const rows = (seen.items?.[0] as { rows?: { stack?: string[] }[] } | undefined)?.rows ?? [];
  const stack = rows.map((r) => (r.stack ?? []).join(' ')).join('\n');
  assert.match(stack, /app\.ts/, stack.slice(0, 400));

  const net = await cli('act', 'click', 'the "Go" Button');
  assert.ok(net.ok, JSON.stringify(net.err));
  const finished = await cli('watch', '--kinds', 'net', '--wait', '3000');
  const nrows = (finished.items?.[0] as { rows?: Record<string, unknown>[] } | undefined)?.rows ?? [];
  const done = nrows.find((r) => r.sub === 'finished');
  assert.ok(done, JSON.stringify(nrows.slice(0, 4)));
  const extra = JSON.stringify({
    dns: done.dns,
    conn: done.conn,
    tls: done.tls,
    ttfb: done.ttfb,
    dl: done.dl,
    protocol: done.protocol,
    via: done.via,
    initiator: done.initiator,
  });
  assert.ok(extra.length < 150, extra);
  await cli('session', 'stop');
});
