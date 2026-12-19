// From source, a running host serves the operation list, so the CLI forwards without loading one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { createHost, writeHost } from '../agent/index.ts';
import { defineOp, Registry } from '../registry/index.ts';
import { main } from './main.ts';

test('the CLI forwards through the schema a running host serves', async (t) => {
  const cwd = tempDir(t, 'pb-lazy-');
  const op = defineOp({
    name: 'session.ping',
    group: 'sessions',
    summary: 'pong',
    tags: { input: ['control'], view: ['full'], on: ['cli'], effect: 'read' },
    host: 'session',
    run: () => ({ pong: true }),
  });
  const { server, token } = createHost(new Registry().add(op), { cwd });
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
  const env = await main(['session', 'ping'], { out: () => {}, cwd, env: {} });
  assert.equal(env.ok, true, JSON.stringify(env.err));
  const item = env.items?.[0] as { pong?: boolean } | undefined;
  assert.equal(item?.pong, true);
});
