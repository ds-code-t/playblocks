import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { dashboardMount } from './mount.ts';

test("a run's trace opens from the dashboard when the hub serves it; only a trace in the project", async (t) => {
  const dir = tempDir(t, 'pb-mount-');
  const results = join(dir, 'results');
  mkdirSync(join(results, 'L1', 'r1'), { recursive: true });
  mkdirSync(join(dir, 'test-results', 'x'), { recursive: true });
  writeFileSync(join(dir, 'test-results', 'x', 'trace.zip'), 'zip');
  const opened: string[] = [];
  const m = dashboardMount({
    resultsDir: results,
    outDir: join(dir, 'out'),
    publish: () => {},
    openTrace: (f) => opened.push(f),
  });
  const srv = createServer(async (req, res) => {
    if (!(await m.handle(req, res, new URL(req.url!, 'http://x')))) res.writeHead(405).end();
  });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => {
    m.close();
    srv.close();
  });
  const port = (srv.address() as { port: number }).port;
  const post = (body: unknown) =>
    fetch(`http://127.0.0.1:${port}/dashboard/open-trace`, { method: 'POST', body: JSON.stringify(body) });
  assert.equal((await post({ run: 'L1/r1', trace: '../../../test-results/x/trace.zip' })).status, 200);
  assert.deepEqual(opened, [join(dir, 'test-results', 'x', 'trace.zip')]);
  assert.equal((await post({ run: 'L1/r1', trace: '../../../../etc/passwd' })).status, 404);
  assert.equal((await post({ run: 'L1/r1', trace: 'nope.zip' })).status, 404);
  assert.equal(opened.length, 1);
});
