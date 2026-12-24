import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { data, runStoreFile, saveToRun, withScope } from '../data/index.ts';
import {
  MASK,
  maskText,
  maskValue,
  maskWritten,
  registerSource,
  resolve,
  resolveDeep,
  scan,
} from './index.ts';

const values = {
  customer: { name: 'Ava', address: { city: 'Tucson' } },
  orders: [{ id: 'A1' }, { id: 'B2' }, { id: 'C3' }],
  index: 1,
  count: 3,
  token: 'tok-12345',
};
const r = (s: string, extra = {}) => resolve(s, { values, ...extra });

test('paths and indexes', () => {
  assert.equal(r('{{customer.name}}'), 'Ava');
  assert.equal(r('{{customer.address.city}}'), 'Tucson');
  assert.equal(r('{{orders[0].id}}'), 'A1');
  assert.equal(r('{{orders[-1].id}}'), 'C3');
  assert.equal(r('Hi {{customer.name}}!'), 'Hi Ava!');
  // Only a real template counts: whitespace just inside a brace, or a line break inside,
  // is plain text; spaces in the middle are fine.
  assert.equal(r('Hi {{ customer.name }}!'), 'Hi {{ customer.name }}!');
  assert.equal(r('Hi {{customer.name }}!'), 'Hi {{customer.name }}!');
  assert.equal(r('a {{\ncustomer.name}} b'), 'a {{\ncustomer.name}} b');
  assert.equal(r('{{(customer.name & "!")}}'), 'Ava!');
});

test('single reference keeps type; mixed becomes text', () => {
  assert.equal(r('{{count}}'), 3);
  assert.deepEqual(r('{{customer}}'), values.customer);
  assert.deepEqual(r('{{orders}}'), values.orders);
  assert.equal(r('n={{count}}'), 'n=3');
  assert.equal(r('c={{customer.address}}'), 'c={"city":"Tucson"}');
});

test('nested references', () => {
  assert.equal(r('{{orders[{{index}}].id}}'), 'B2');
});

test("functions: PlayBlocks' own $ functions and JSONata's; a | after a name is refused", () => {
  assert.equal(r('{{$string(customer)}}'), '{"name":"Ava","address":{"city":"Tucson"}}');
  assert.equal(r('{{$string(count)}}'), '3');
  assert.equal(r("{{$default(nickname, 'Guest')}}"), 'Guest');
  assert.equal(r('{{$default(nickname, "a|b")}}'), 'a|b');
  assert.equal(r('{{$uppercase(customer.name)}}'), 'AVA');
  assert.equal(r('{{$ifEmpty(blankOne, "none")}}', { values: { ...values, blankOne: '  ' } }), 'none');
  assert.throws(() => r('{{$nope(count)}}'), /nope/);
  assert.throws(() => r('{{count | text}}'));
});

test("nothing found is null (the pill's default); $required makes it fail", () => {
  assert.equal(r('{{custmer.name}}'), null);
  // Inside text it stays as written, to be filled later, and is noted as unfilled.
  assert.equal(r('Hello {{custmer.name}}!'), 'Hello {{custmer.name}}!');
  assert.throws(
    () => r('{{$required(custmer.name)}}'),
    (e: { code: string; message: string }) => {
      assert.equal(e.code, 'E_TEMPLATE');
      assert.match(e.message, /custmer\.name/);
      return true;
    },
  );
});

test('escapes', () => {
  assert.equal(r('\\{{customer.name}}'), '{{customer.name}}');
  assert.deepEqual(scan('a\\{{b'), [{ kind: 'text', text: 'a{{b' }]);
  // An unclosed {{ on one line is plain text, not an error.
  assert.equal(r('{{customer.name'), '{{customer.name');
  assert.equal(r('a {{b and {{customer.name}}'), 'a {{b and Ava');
  assert.deepEqual(scan('{{x'), [{ kind: 'text', text: '{{x' }]);
});

test('JSON and XML bodies', () => {
  const json = '{"name": "{{customer.name}}", "order": {{$string(orders[0])}}, "n": {{count}}}';
  assert.deepEqual(JSON.parse(r(json) as string), { name: 'Ava', order: { id: 'A1' }, n: 3 });
  const xml = '<customer id="{{orders[0].id}}"><name>{{customer.name}}</name></customer>';
  assert.equal(r(xml), '<customer id="A1"><name>Ava</name></customer>');
  assert.deepEqual(resolveDeep({ a: ['{{count}}', 'x {{index}}'], b: 1 }, { values }), {
    a: [3, 'x 1'],
    b: 1,
  });
});

test('source prefixes: env, config, file, secret, custom', (t) => {
  process.env.PB_TEST_ENV = 'from-env';
  assert.equal(r('{{env:PB_TEST_ENV}}'), 'from-env');
  assert.equal(r('{{config:use.baseURL}}', { config: { use: { baseURL: 'http://x' } } }), 'http://x');
  const dir = tempDir(t, 'pb-t-');
  writeFileSync(join(dir, 'user.json'), '{"user":{"name":"Bo"}}');
  writeFileSync(join(dir, 'note.txt'), 'plain');
  assert.equal(r('{{file:user.json#user.name}}', { cwd: dir }), 'Bo');
  assert.equal(r('{{file:note.txt}}', { cwd: dir }), 'plain');
  process.env.PLAYBLOCKS_SECRET_API_KEY = 'sk-secret-999';
  assert.equal(r('{{secret:apiKey}}'), 'sk-secret-999');
  registerSource(
    'greek',
    { about: 'Greek letters by their first letter.', example: '{{greek: a}}' },
    (k) => ({ a: 'alpha' })[k],
  );
  assert.equal(r('{{greek:a}}'), 'alpha');
});

test('masked output', () => {
  process.env.PLAYBLOCKS_SECRET_PASSWORD = 'hunter22';
  assert.equal(r('{{secret:password}}', { display: true }), MASK);
  assert.equal(r('pw={{secret:password}}', { display: true }), `pw=${MASK}`);
  assert.equal(r('pw={{secret:password}}'), 'pw=hunter22');
  assert.equal(maskText('login with hunter22 ok'), `login with ${MASK} ok`);
  assert.equal(r('t={{$mask(token)}}', { display: true }), `t=${MASK}`);
  assert.equal(maskText('Bearer tok-12345'), `Bearer ${MASK}`);
});

test('data scopes are the default lookup', () => {
  withScope('test', 't', () => {
    data.set('user', { name: 'Cy' });
    assert.equal(resolve('{{user.name}}'), 'Cy');
  });
});

test('a short secret warns once', async () => {
  const { addSecret } = await import('./resolve.ts');
  const seen: string[] = [];
  const on = (w: Error & { code?: string }) => {
    if (w.code === 'PLAYBLOCKS_SHORT_SECRET') seen.push(w.message);
  };
  process.on('warning', on);
  addSecret('ab');
  addSecret('cd');
  await new Promise((r) => setImmediate(r));
  process.off('warning', on);
  assert.equal(seen.length, 1);
  assert.doesNotMatch(seen[0], /ab|cd/);
});

test("the mask map: fixed ids, walked down, a test's own values leave with it, short values by setting", async () => {
  const { addSecret, dropMasks, maskMap, maskText, useMaskShort } = await import('./resolve.ts');
  const owner = {};
  addSecret({ cards: ['4111-0000-1111', { pin: 'zq9v' }] }, { owner });
  const ids = maskMap().map((m) => m.id);
  addSecret('4111-0000-1111', { owner });
  assert.deepEqual(
    maskMap().map((m) => m.id),
    ids,
    'a value keeps its id',
  );
  assert.equal(maskText('card 4111-0000-1111, pin zq9v'), 'card ******, pin ******');
  dropMasks(owner);
  assert.equal(maskText('card 4111-0000-1111'), 'card 4111-0000-1111');
  // Kept for the run: no owner.
  addSecret('run-wide-token');
  dropMasks(owner);
  assert.equal(maskText('run-wide-token'), '******');
  // Short values: only with the setting.
  addSecret('7q');
  assert.equal(maskText('code 7q'), 'code 7q');
  useMaskShort(() => true);
  try {
    assert.equal(maskText('code 7q'), 'code ******');
  } finally {
    useMaskShort(() => false);
  }
});

test('of a map kept secret a name that is a key or a number itself is a secret, one of a field is none', async () => {
  const { addSecret, dropMasks, maskMap, maskText, maskValue } = await import('./resolve.ts');
  const owner = {};
  const had = maskMap().length;
  addSecret(
    {
      4929187655283071: 'qjzx1',
      'ada@shop.test': { 'Kv7-abc': 'qjzx2' },
      ...Object.fromEntries(
        ['name', 'zipCode', 'first name', 'x-api-key', '_id', 'line2', 'day 12', '404'].map((n) => [
          n,
          'qjzx3',
        ]),
      ),
    },
    { owner },
  );
  assert.equal(maskMap().length - had, 6);
  assert.equal(maskText('of 4929187655283071, ada@shop.test and Kv7-abc'), 'of ******, ****** and ******');
  assert.deepEqual(maskValue({ 'Kv7-abc': 1, name: 'x', line2: 'at 404' }), {
    '******': 1,
    name: 'x',
    line2: 'at 404',
  });
  dropMasks(owner);
  assert.equal(maskText('of Kv7-abc'), 'of Kv7-abc');
});

test('a secret of several lines is one without its line breaks too, as a field of one line holds it', async () => {
  const { addSecret, dropMasks, maskText } = await import('./resolve.ts');
  const owner = {};
  addSecret('Vqltz 9\r\nxumbr\nend', { owner });
  assert.equal(maskText('in Vqltz 9xumbrend, <b>Vqltz 9 xumbr end</b>'), 'in ******, <b>******</b>');
  dropMasks(owner);
  assert.equal(maskText('in Vqltz 9xumbrend'), 'in Vqltz 9xumbrend');
});

test('unfilled templates are noted from the parse, never from braces inside a value', async () => {
  const { takeHoles, resolveDeep } = await import('./index.ts');
  r('Hi {{name}}, from {{city}}', { values: { city: 'Rome' } });
  assert.deepEqual(takeHoles(), ['{{name}}']);
  // A value that holds braces (JSON, Angular, Handlebars) is not a template: nothing noted.
  assert.equal(r('Body: {{payload}}', { values: { payload: '{"tpl":"{{x}}"}' } }), 'Body: {"tpl":"{{x}}"}');
  assert.deepEqual(takeHoles(), []);
  // A deep resolve gathers them from the whole value.
  resolveDeep({ a: 'x {{one}}', b: ['{{two}} y', '{{three}}'] }, { values: { three: 3 } });
  assert.deepEqual(takeHoles(), ['{{one}}', '{{two}}']);
  // One reference that is the whole text gives null, and is noted too: a name in the run as any other.
  for (const ref of ['{{name}}', '{{run: name}}', '{{step,test: name}}']) {
    assert.equal(r(ref), null);
    assert.deepEqual(takeHoles(), [ref]);
  }
  // A null, and an empty text, are values.
  r('{{none}}', { values: { none: null } });
  assert.deepEqual(takeHoles(), []);
  r('{{$default(name, "Guest")}}');
  assert.deepEqual(takeHoles(), []);
  // Filled later: the saved text resolves again.
  assert.equal(r(r('Hi {{name}}') as string, { values: { name: 'Ada' } }), 'Hi Ada');
});

test('a stored value that is one reference finding nothing is unfilled itself', async () => {
  const { takeHoles } = await import('./index.ts');
  await withScope('test', 'stored', () => {
    data.set('ada', { greeting: '{{nobody}}', city: 'Rome' });
    assert.equal(resolve('{{ada.greeting}}'), null);
    assert.deepEqual(takeHoles(), ['{{ada.greeting}}']);
    assert.equal(resolve('Hi {{ada.greeting}} of {{ada.city}}'), 'Hi {{ada.greeting}} of Rome');
    assert.deepEqual(takeHoles(), ['{{ada.greeting}}']);
    assert.equal(resolve('{{$default(ada.greeting, "Hello")}}'), 'Hello');
    assert.deepEqual(takeHoles(), []);
    data.set('nobody', 'Hey');
    assert.equal(resolve('{{ada.greeting}}'), 'Hey');
  });
});

test('what a line masks where it writes it is a secret before the line runs', () => {
  maskWritten(
    'enter {{$mask("wr1tten-a")}} and "[~mask: wr1tten-b~]" and {{$mask(token)}} {{$mask(48151623)}}',
  );
  assert.equal(maskText('wr1tten-a, wr1tten-b, token'), `${MASK}, ${MASK}, token`);
  // A value a test holds is masked when it is a number too; any other number stays one.
  assert.deepEqual(maskValue({ pin: 48151623, pins: [48151623, 4815], id: '48151623' }), {
    pin: MASK,
    pins: [MASK, 4815],
    id: MASK,
  });
  // A number is the same one however its text writes it.
  maskWritten('{{$mask("5920.50")}}');
  assert.deepEqual(maskValue([5920.5, 5920]), [MASK, 5920]);
  // One that could be two numbers, and one of more digits than a number holds, are secrets as any other.
  maskWritten('{{$mask("8,417")}}');
  maskWritten('{{$mask("4000001234567899019")}}');
  const [card] = JSON.parse('[4000001234567899019]') as number[];
  assert.deepEqual(maskValue([card, '4000001234567899019', '8,417', 12]), [MASK, MASK, MASK, 12]);
  // What JSON has no way of writing is told in words, and what is a secret in it is masked.
  const odd = [/a+/gi, new Date(0), new Map([['wr1tten-a', 48151623]]), new Set(['x']), 10n, 48151623n];
  assert.deepEqual(maskValue([...odd, Number.NaN, new Uint8Array(3), new TypeError('no wr1tten-a')]), [
    '/a+/gi',
    '1970-01-01T00:00:00.000Z',
    `Map(1) { '${MASK}' => '${MASK}' }`,
    "Set(1) { 'x' }",
    '10n',
    MASK,
    'NaN',
    'Uint8Array (3 bytes)',
    `TypeError: no ${MASK}`,
  ]);
  // The names in a value are the test's too, and two that are secrets stay two.
  assert.deepEqual(maskValue({ 'wr1tten-a': 1, by: [{ 'of wr1tten-b': 2, 'wr1tten-b': 3, 48151623: 4 }] }), {
    [MASK]: 1,
    by: [{ [`of ${MASK}`]: 2, [MASK]: 4, [`${MASK} 2`]: 3 }],
  });
  // What says itself how JSON has it, as each object of Playwright's does, is told so, and not by all it holds.
  class Live {
    all: unknown[] = [this, 'wr1tten-a'];
    toJSON() {
      return { type: 'Page', of: 'wr1tten-a' };
    }
  }
  const page = new Live();
  assert.deepEqual(maskValue({ page, frame: { page } }), {
    page: { type: 'Page', of: MASK },
    frame: { page: { type: 'Page', of: MASK } },
  });
  // What holds itself is told once, and what stands in two places in both.
  const row = { name: 'Ada' };
  const ring: Record<string, unknown> = { rows: [row, row] };
  ring.me = ring;
  assert.deepEqual(maskValue(ring), { rows: [row, row], me: '[Circular]' });
});

test('a live object is handed on as it is, and nothing looks through what it holds', () => {
  let reads = 0;
  class Live {
    a: unknown;
    b: unknown;
    constructor(next: unknown) {
      this.a = this.b = next;
    }
  }
  let at: unknown = {
    get end() {
      return ++reads;
    },
  };
  for (let k = 0; k < 18; k++) at = new Live(at);
  assert.equal(resolve('{{x}}', { values: { x: at } }), at);
  assert.equal(reads, 0);
});

test('a secret that is a name in a value kept for the run is one there too, once the test that knew it is over', async (t) => {
  const { addSecret, dropMasks } = await import('./resolve.ts');
  const had = process.env.PLAYBLOCKS_RESULTS_DIR;
  process.env.PLAYBLOCKS_RESULTS_DIR = tempDir(t, 'pb-run-');
  t.after(() => {
    if (had === undefined) delete process.env.PLAYBLOCKS_RESULTS_DIR;
    else process.env.PLAYBLOCKS_RESULTS_DIR = had;
  });
  const owner = {};
  addSecret('Kestrel-41', { owner });
  const totals = { by: [{ 'Kestrel-41': 1 }] };
  data.run.set('totals', totals);
  saveToRun('totals', totals);
  // Another worker is told of it with the value, and this one keeps it.
  assert.deepEqual(JSON.parse(readFileSync(runStoreFile(), 'utf8')).secrets, ['Kestrel-41']);
  dropMasks(owner);
  assert.equal(maskText('of Kestrel-41'), `of ${MASK}`);
});
