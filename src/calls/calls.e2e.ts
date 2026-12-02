import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { startServer } from './testserver.ts';

test('calls are captured in run records, masked and trimmed', async (t) => {
  const { url, server } = await startServer();
  try {
    const dir = freshProject(t, {
      'package.json': '{ "type": "module" }\n',
      'calls/createCustomer.call.json': JSON.stringify({
        method: 'POST',
        endpoint: '{{env:SHOP_URL}}/customers',
        headers: { authorization: 'Bearer {{secret:apiToken}}' },
        body: { name: '{{name}}' },
        expect: { status: 201 },
      }),
      'api.spec.ts': `import { test, expect, call, data } from 'playblocks';
test('api', async ({ request }) => {
  const r = await call('createCustomer', { name: 'Ava' });
  expect(data.get('createCustomer.body.name')).toBe('Ava');
  const big = await call({ name: 'big', endpoint: process.env.SHOP_URL + '/big' }, {}, { request });
  expect(String(big.body).length).toBe(20000);
});`,
    });
    const s = await runTests(
      dir,
      {},
      { ...process.env, SHOP_URL: url, PLAYBLOCKS_SECRET_API_TOKEN: 'tok-secret-777' },
    );
    assert.equal(s.passed, 1);
    const results = join(dir, 'playblocks-results');
    const launch = readdirSync(results)[0];
    const recDir = readdirSync(join(results, launch)).find((d) => d.startsWith('api-'))!;
    const raw = readFileSync(join(results, launch, recDir, 'record.json'), 'utf8');
    assert.ok(!raw.includes('tok-secret-777'));
    const rec = JSON.parse(raw);
    const calls = rec.events.filter((e: { type: string }) => e.type === 'call');
    assert.equal(calls.length, 2);
    assert.equal(calls[0].request.headers.authorization, '******');
    assert.equal(calls[0].response.headers['set-cookie'], '******');
    assert.equal(calls[0].response.status, 201);
    assert.equal(calls[0].step, 'call createCustomer');
    assert.match(calls[1].response.body, /…\(trimmed, 20000 chars\)$/);
    assert.ok(rec.steps.some((st: { title: string }) => st.title === 'call createCustomer'));
  } finally {
    server.close();
  }
});
