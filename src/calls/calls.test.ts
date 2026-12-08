import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { data, withScope } from '../data/index.ts';
import { bindSql, call, closeDatabases, defineCall, parseXml, resolveRequest } from './index.ts';
import { startServer } from './testserver.ts';

let url = '';
let close: () => void;
before(async () => {
  const s = await startServer();
  url = s.url;
  close = () => s.server.close();
});
after(() => close());

test('xml reader', () => {
  const v = parseXml(
    '<a:Root xmlns:a="u" id="7"><b>x &amp; y</b><c>1</c><c>2</c><d><![CDATA[<raw>]]></d><e/></a:Root>',
  );
  assert.deepEqual(v, { Root: { '@id': '7', b: 'x & y', c: ['1', '2'], d: '<raw>', e: '' } });
});

test('REST: templates, query, cookies, results saved into the scope', async () => {
  await withScope('test', 't', async () => {
    data.set('who', '1');
    const r = await call({
      name: 'getCustomer',
      endpoint: `${url}/customers/{{who}}`,
      query: { q: '{{who}}' },
      cookies: { k: 'v' },
    });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { id: '1', name: 'Ava', q: '1', cookie: 'k=v' });
    assert.equal(data.get('getCustomer.body.name'), 'Ava');
  });
});

test('REST: 4xx and 5xx are results; expect.status turns them into failures', async () => {
  const missing = await call({ name: 'x', endpoint: `${url}/customers/99` });
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.body, { error: 'no such customer' });
  defineCall({ name: 'mustExist', endpoint: `${url}/customers/{{id}}`, expect: { status: 200 } });
  await assert.rejects(call('mustExist', { id: '99' }), /expected status 200, got 404/);
  const refused = await call({ name: 'down', endpoint: 'http://127.0.0.1:1/' });
  assert.equal(refused.status, 0);
  assert.ok(refused.error);
});

test('REST: POST JSON body with a secret header', async () => {
  process.env.PLAYBLOCKS_SECRET_API_TOKEN = 'tok-secret-777';
  defineCall({
    name: 'createCustomer',
    method: 'POST',
    endpoint: `${url}/customers`,
    headers: { authorization: 'Bearer {{secret:apiToken}}' },
    body: { name: '{{name}}', tags: '{{tags}}' },
    defaults: { tags: ['new'] },
    expect: { status: 201 },
  });
  const r = await call('createCustomer', { name: 'Bo' });
  assert.equal((r.body as { name: string }).name, 'Bo');
  assert.deepEqual((r.body as { tags: string[] }).tags, ['new']);
});

test('SOAP: envelope, action, parsed body, faults as results', async () => {
  const r = await call(
    {
      name: 'soapGet',
      endpoint: `${url}/soap`,
      action: 'urn:shop/GetCustomer',
      body: '<GetCustomer><id>{{id}}</id></GetCustomer>',
    },
    { id: '1' },
  );
  assert.equal(r.status, 200);
  const c = (r.body as any).GetCustomerResponse.customer;
  assert.deepEqual(c, { '@id': '1', name: 'Ava', tag: ['a', 'b'] });
  const f = await call({
    name: 'soapBad',
    endpoint: `${url}/soap`,
    action: 'urn:shop/Nope',
    body: '<Nope/>',
  });
  assert.equal(f.status, 500);
  assert.equal(f.error, 'Unknown action');
});

test('database: SQL templates become bound parameters', async (t) => {
  t.after(closeDatabases); // before the folder's removal: Windows cannot delete an open database file
  const file = join(tempDir(t, 'pb-db-'), 'shop.db');
  const db = { protocol: 'sqlite', endpoint: file };
  await call({
    ...db,
    name: 'create',
    sql: 'CREATE TABLE users (id INTEGER PRIMARY KEY, name TEXT, active INTEGER)',
  });
  const evil = "Robert'); DROP TABLE users;--";
  const ins = await call(
    { ...db, name: 'insert', sql: 'INSERT INTO users (name, active) VALUES ({{name}}, {{active}})' },
    { name: evil, active: true },
  );
  assert.equal(ins.rowCount, 1);
  const sel = await call(
    { ...db, name: 'select', sql: 'SELECT name, active FROM users WHERE name = {{name}}' },
    { name: evil },
  );
  assert.deepEqual(sel.rows, [{ name: evil, active: 1 }]);
  assert.deepEqual(bindSql('SELECT {{a}}, {{b.c}}', { values: { a: 1, b: { c: 'x' } } }), {
    sql: 'SELECT ?, ?',
    params: [1, 'x'],
  });
  const bad = await call({ ...db, name: 'bad', sql: 'SELECT * FROM nope' });
  assert.match(bad.error ?? '', /no such table/);
  await assert.rejects(
    call({ ...db, name: 'w', sql: 'DELETE FROM users' }, {}, { readOnly: true }),
    /refused in read-only/,
  );
});

test('CLI: calls list and call with a declarative definition', async (t) => {
  const cwd = tempDir(t, 'pb-calls-');
  mkdirSync(join(cwd, 'calls'));
  writeFileSync(
    join(cwd, 'calls', 'getCustomer.call.json'),
    JSON.stringify({
      endpoint: `${url}/customers/{{id}}`,
      description: 'one customer',
      defaults: { id: '1' },
    }),
  );
  const out: string[] = [];
  const io = { out: (l: string) => out.push(l), cwd, env: {} };
  const list = await main(['calls', 'list'], io);
  assert.deepEqual(
    (list.items as { name: string }[]).filter((d) => d.name === 'getCustomer'),
    [
      {
        name: 'getCustomer',
        protocol: 'http',
        effect: 'read',
        endpoint: `${url}/customers/{{id}}`,
        description: 'one customer',
      },
    ],
  );
  const r = await main(['call', 'getCustomer', '--params', '{"id":"1"}', '--read-only'], io);
  assert.equal((r.items![0] as { status: number }).status, 200);
});

test('an XML body escapes each inserted value', () => {
  const r = resolveRequest(
    { endpoint: 'http://x', body: '<a n="{{q}}">{{name}}</a>' },
    { values: { name: 'A & <B>', q: '"hi"' } },
  );
  assert.equal(r.body, '<a n="&quot;hi&quot;">A &amp; &lt;B&gt;</a>');
  const j = resolveRequest({ endpoint: 'http://x', body: '{{name}}' }, { values: { name: 'A & <B>' } });
  assert.equal(j.body, 'A & <B>');
});

test('a request with unfilled templates is flagged by default, fails on error, sent as written on off (batch 14, G158)', async () => {
  const { flagsNow, clearLooseFlags } = await import('../records/index.ts');
  clearLooseFlags();
  const req = { endpoint: 'http://x/{{id}}', body: { note: 'for {{who}}' } };
  const warned = resolveRequest(req, { values: {} });
  assert.equal((warned as { endpoint: string }).endpoint, 'http://x/{{id}}');
  const f = flagsNow().find((x) => x.condition === 'unfilled');
  assert.match(String(f?.detail), /the value sent still held \{\{id\}\}, \{\{who\}\}/);
  assert.throws(
    () => resolveRequest(req, { values: {} }, 'error'),
    /unfilled templates: \{\{id\}\}, \{\{who\}\}/,
  );
  clearLooseFlags();
  const ok = resolveRequest({ endpoint: 'http://x/{{id}}' }, { values: {} }, 'off');
  assert.equal((ok as { endpoint: string }).endpoint, 'http://x/{{id}}');
  assert.equal(
    resolveRequest({ endpoint: 'http://x/{{id}}' }, { values: {} }, 'allow').endpoint,
    'http://x/{{id}}',
  );
  assert.equal(flagsNow().length, 0);
  // Braces that arrive inside a value are sent as they are.
  const j = resolveRequest({ endpoint: 'http://x', body: '{{tpl}}' }, { values: { tpl: 'Hi {{name}}' } });
  assert.equal((j as { body: string }).body, 'Hi {{name}}');
});
