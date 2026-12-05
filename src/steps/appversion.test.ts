import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { noteAppVersion } from './appversion.ts';

test("an app's version is read where its definition says, once per test", async (t) => {
  const srv = createServer((_q, r) => r.end(JSON.stringify({ build: { version: 'v3.2.0-rc1' } })));
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  t.after(() => srv.close());
  const url = `http://127.0.0.1:${(srv.address() as { port: number }).port}/`;
  const t1 = {};
  assert.equal(await noteAppVersion('A', { version: '1.0' }, undefined, t1), '1.0');
  assert.equal(await noteAppVersion('A', { version: '1.0' }, undefined, t1), undefined, 'once per test');
  assert.equal(await noteAppVersion('a', { version: '1.0' }, undefined, {}), '1.0');
  assert.equal(
    await noteAppVersion(
      'B',
      { url, version: { url: '/v', path: 'build.version', pattern: 'v(\\d+\\.\\d+\\.\\d+)' } },
      undefined,
      t1,
    ),
    '3.2.0',
  );
  const page = {
    locator: (sel: string) => ({
      first: () => ({
        getAttribute: async () => (sel.includes('app-version') ? '9.9' : null),
        textContent: async () => ' Build 77 ',
      }),
    }),
  } as never;
  assert.equal(await noteAppVersion('C', { version: { meta: 'app-version' } }, page, t1), '9.9');
  assert.equal(await noteAppVersion('D', { version: { text: '#build', pattern: '(\\d+)' } }, page, t1), '77');
  assert.equal(await noteAppVersion('E', { version: { meta: 'none' } }, page, t1), undefined);
  assert.equal(await noteAppVersion('F', {}, page, t1), undefined);
});
