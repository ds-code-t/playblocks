import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagnose, redactText, setWatchMasker, Watch } from './index.ts';
import { masker } from './masker.ts';

test('rows are numbered, carry the step they are of, and read by cursor, kind, level, text and fields', async () => {
  const w = new Watch({ ring: 10 });
  const buy = { title: 'click the "Buy" Button', ref: 1 };
  w.begins(buy.title);
  w.push({ kind: 'console', sub: 'log', level: 'info', text: 'ready' }, buy);
  w.push({ kind: 'console', sub: 'error', level: 'error', text: 'boom' });
  w.push({ kind: 'net', sub: 'request', id: 1, method: 'GET', url: 'https://x/api/orders' });
  w.push({ kind: 'net', sub: 'response', id: 1, status: 500, level: 'error', ms: 12 });
  assert.equal(w.read({ kinds: ['console'] }).rows.length, 2);
  assert.equal(w.read({ level: 'error' }).rows.length, 2);
  assert.equal(w.read({ match: 're:orders' }).rows[0].sub, 'request');
  const { rows, next } = w.read({ since: 2, limit: 1, fields: ['seq', 'sub'] });
  assert.deepEqual(rows, [{ seq: 5, sub: 'response' }]);
  assert.equal(next, 5);
  assert.equal(w.read({}).rows[1].step, 'click the "Buy" Button');
  assert.equal(w.read({}).rows[2].step, undefined);
  // A long poll returns as soon as a matching row arrives.
  setTimeout(() => w.push({ kind: 'input', sub: 'click', target: 'button "OK"', person: true }), 30);
  const t0 = Date.now();
  const got = await w.wait({ since: 5, human: true }, 2000);
  assert.equal(got.rows[0].sub, 'click');
  assert.ok(Date.now() - t0 < 1000);
  // The ring keeps the newest rows.
  for (let i = 0; i < 20; i++) w.push({ kind: 'dom', sub: 'mutation', added: i });
  assert.equal(w.rows.length, 10);
});

test('secrets are redacted before a row is kept', () => {
  const hit = new Set<string>();
  const t = redactText('Authorization: Bearer abc.def password=hunter2 token: "xyz" ok', hit);
  assert.doesNotMatch(t, /abc\.def|hunter2|xyz/);
  assert.ok(hit.has('password'));
});

test('a secret is masked in every field of a row, one of a new name too, but for what PlayBlocks names a row by', (t) => {
  const none = masker;
  setWatchMasker({ ...none, mask: (text) => text.replaceAll('Zq7x', '******').replaceAll('net', '***') });
  t.after(() => setWatchMasker(none));
  const w = new Watch();
  const row = w.push({
    kind: 'net',
    sub: 'finished',
    ms: 12,
    initiator: 'https://shop.test/moved?q=Zq7x:1',
    stack: ['(anonymous) https://shop.test/moved?q=Zq7x:1'],
    'a new one': { of: ['Zq7x'] },
  });
  assert.equal(row?.kind, 'net');
  assert.equal(row?.initiator, 'https://shop.test/moved?q=******:1');
  assert.deepEqual(row?.['a new one'], { of: ['******'] });
  assert.doesNotMatch(JSON.stringify(w.rows), /Zq7x/);
  // What is known to be one only later.
  setWatchMasker({ ...none, mask: (text) => text.replaceAll('moved', '******') });
  w.maskAgain();
  assert.doesNotMatch(JSON.stringify(w.rows), /moved/);
});

test('diagnose summarises errors, failed requests, console problems and the last input', () => {
  const w = new Watch();
  const stack = ['pay (app.js:10:3)'];
  w.push(
    { kind: 'error', sub: 'exception', level: 'error', text: 'TypeError: x is undefined', stack },
    { title: 'submit the order', ref: 1 },
  );
  w.push({ kind: 'net', sub: 'request', id: 7, method: 'POST', url: '/api/pay' });
  w.push({ kind: 'net', sub: 'response', id: 7, status: 502, ms: 40 });
  w.push({ kind: 'console', sub: 'warning', level: 'warn', text: 'slow' });
  w.push({ kind: 'input', sub: 'click', target: 'button "Pay"', person: true });
  const d = diagnose(w.rows, { title: 'checkout', message: 'Timed out' });
  assert.match(d, /failure: checkout/);
  assert.match(d, /TypeError: x is undefined @ pay \(app\.js:10:3\) \[submit the order\]/);
  assert.match(d, /POST \/api\/pay -> 502 \(40 ms\)/);
  assert.match(d, /warn slow/);
  assert.match(d, /click button "Pay"/);
});

test("the agent's own input is left out of a read unless asked for", () => {
  const w = new Watch();
  w.push({ kind: 'input', sub: 'click', target: 'button "OK"', by: 'agent' });
  w.push({ kind: 'input', sub: 'click', target: 'button "Pay"', person: true });
  w.push({ kind: 'console', text: 'hi' });
  assert.deepEqual(
    w.read().rows.map((r) => r.target ?? r.text),
    ['button "Pay"', 'hi'],
  );
  assert.equal(w.read({ agent: true }).rows.length, 3);
});

test('what each kind of row says is followed as what one element says, before it is masked, and once more later', (t) => {
  const none = masker;
  const heard: [string, string][] = [];
  setWatchMasker({
    ...none,
    mask: (text) => text.replaceAll('Zq7', '******'),
    follow: (...said) => void heard.push(said),
  });
  t.after(() => setWatchMasker(none));
  const w = new Watch();
  w.push({ kind: 'console', sub: 'log', level: 'info', text: 'Typing Zq7' });
  w.push({ kind: 'net', sub: 'request', id: 1, method: 'GET', url: 'https://shop.test/?q=Z' });
  assert.deepEqual(heard, [
    ['Typing Zq7', 'console text'],
    ['https://shop.test/?q=Z', 'net url'],
  ]);
  w.hearAgain();
  assert.deepEqual(heard.slice(2), [
    ['Typing ******', 'console text'],
    ['https://shop.test/?q=Z', 'net url'],
  ]);
});
