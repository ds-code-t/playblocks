import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

const PAGE = `<!doctype html><html><head><title>Diff</title></head><body>
<button id="b" onclick="this.textContent='Clicked'">Go</button>
</body></html>`;

test('snap, step, snap.diff shows the change the step made', async (t) => {
  const server = createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end(PAGE));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const cwd = tempDir(t, 'pb-snapdiff-e2e-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
    server.close();
  });
  assert.ok((await cli('session', 'start', url)).ok);
  const snap = await cli('snap');
  assert.ok(snap.ok, JSON.stringify(snap.err));
  const head = snap.items?.[0] as { file?: string };
  const key = String(head.file ?? '')
    .split(/[/\\]/)
    .pop()
    ?.replace(/\.json$/, '');
  assert.ok(key, JSON.stringify(head));
  const step = await cli('step', 'click the "Go" Button', '--timeout', '8000');
  assert.ok(step.ok, JSON.stringify(step.err));
  const receipt = (step.items ?? []).find((x) => typeof x === 'string' && x.startsWith('receipt '));
  assert.match(String(receipt), /changed=(true|false)/);
  const diff = await cli('snap.diff', '--since', key!);
  assert.ok(diff.ok, JSON.stringify(diff.err));
  const lines = (diff.items ?? []).map(String);
  assert.match(lines[0] ?? '', /changed|added|removed/);
  assert.ok(
    lines.some((l) => l.includes('Clicked') || l.includes('Go')),
    lines.join('\n'),
  );
});
