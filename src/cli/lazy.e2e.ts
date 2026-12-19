// The built package: with a host already running in the folder, `ops` (and `help`) is answered by
// that host, not by loading every operation module here; with none running, no host is started.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { createHost, hostFile, writeHost } from '../agent/index.ts';
import { defineOp, Registry } from '../registry/index.ts';

const DIST = join(import.meta.dirname, '..', '..', 'dist', 'cli', 'main.js');

test('the built CLI forwards ops to the host already running, and starts none for it', async (t) => {
  assert.ok(existsSync(join(DIST, '..', 'ops-manifest.json')), 'npm run build first');
  const { main } = (await import(pathToFileURL(DIST).href)) as typeof import('./main.ts');
  // Nothing running: ops is answered here from the registry, and no host is started.
  const idle = tempDir(t, 'pb-lazy-idle-');
  const local = await main(['ops'], { out: () => {}, cwd: idle, env: {} });
  assert.ok(local.ok, JSON.stringify(local.err));
  assert.ok(
    (local.items as { group?: string }[]).some((g) => g.group === 'page'),
    'the index of groups',
  );
  assert.equal(existsSync(hostFile(idle)), false, 'no host was started for ops');
  // A host running here: its own answer comes back (this host's ops says who answered).
  const cwd = tempDir(t, 'pb-lazy-host-');
  const ops = defineOp({
    name: 'ops',
    group: 'tools',
    summary: 'the host index',
    tags: { input: ['human'], view: ['human'], on: ['cli'], effect: 'read' },
    params: { prefix: { type: 'string', pos: 0 } },
    run: (i: { prefix?: string }) => ({ answeredBy: 'host', ...(i.prefix ? { prefix: i.prefix } : {}) }),
  });
  const { server, token } = createHost(new Registry().add(ops), { cwd });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  t.after(
    () =>
      new Promise<void>((r) => {
        server.closeAllConnections();
        server.close(() => r());
      }),
  );
  const port = (server.address() as { port: number }).port;
  writeHost(cwd, { port, token, pid: process.pid, cwd });
  const env = await main(['ops'], { out: () => {}, cwd, env: {} });
  assert.ok(env.ok, JSON.stringify(env.err));
  assert.deepEqual(env.items, [{ answeredBy: 'host' }]);
  const help = await main(['help', 'step'], { out: () => {}, cwd, env: {} });
  assert.ok(help.ok, JSON.stringify(help.err));
  assert.deepEqual(help.items, [{ answeredBy: 'host', prefix: 'step' }]);
});
