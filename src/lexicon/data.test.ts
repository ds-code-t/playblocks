// Data elements: Data Table, Data Row, Data Cell, the split defined by the whole,
// `of`, and data turning into its value where text is expected.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Adapter, dataText, defineDataSplit, Evaluator, withData } from './index.ts';
import { readCheck, readQuery, stepEngine } from '../steps/index.ts';

// The trees come from the grammar's one reading, as every step's do.
const engine = stepEngine();
const parseQuery = (src: string, _o?: unknown) => ({ query: readQuery(src, engine) });
const parseCheck = (src: string, _o?: unknown) => readCheck(src, engine);

const ORDERS = [
  { id: 'O-1', buyer: 'Ada', price: 5 },
  { id: 'O-2', buyer: 'Bo', price: 12 },
  { id: 'O-3', buyer: 'Ada', price: '' },
];
const none: Adapter<never> = {
  find: async () => [],
  state: async () => false,
  relate: async () => false,
  text: async () => '',
  same: () => false,
  query: (src, of) =>
    src === '$'
      ? (of as unknown[])
      : (of as Record<string, unknown>[])
          .map((x) => x[src.replace('**.', '')])
          .filter((x) => x !== undefined),
  value: (v) => ({ orders: ORDERS, one: { a: 1 }, names: ['Ada', 'Bo'] })[v.text as 'orders'],
};
const P = {};
const ev = () => new Evaluator(withData(none));
const check = (s: string) => {
  const c = parseCheck(s, P);
  return ev().check(c.subject, c.claim);
};
const values = async (s: string) =>
  (await ev().set(parseQuery(s, P).query)).map((x) => ('node' in x ? dataText(x.node) : x.value));

test('a Data Table is a list of maps; a Data Row one map; a Data Cell one value named by its header', async () => {
  assert.deepEqual(await values('Data Rows in {{orders}}'), ['O-1 Ada 5', 'O-2 Bo 12', 'O-3 Ada ']);
  assert.deepEqual(await values('Data Rows containing "Ada" in {{orders}}'), ['O-1 Ada 5', 'O-3 Ada ']);
  assert.deepEqual(await values('the "buyer" Data Cell of the Data Row #2 in {{orders}}'), ['Bo']);
  assert.deepEqual(await values(`Data Cells' count in {{orders}}`), [9]);
  assert.deepEqual(await values('the /BUY/i Data Cell of the Data Row #2 in {{orders}}'), ['Bo']);
  assert.equal((await check('no /buy/ Data Cell in {{orders}} exists')).pass, false);
  assert.equal((await check('every Data Row in {{orders}} contains "O-"')).pass, true);
  assert.equal((await check('the "price" Data Cell of the 3rd Data Row in {{orders}} is empty')).pass, true);
  assert.equal((await check('no Data Row in {{orders}} contains "Cy"')).pass, true);
  // One map is a table of one row.
  assert.deepEqual(await values('Data Rows in {{one}}'), ['1']);
});

test('any Thing in stored data is one of the items it holds', async () => {
  assert.deepEqual(await values('Things in {{orders}}'), ['O-1 Ada 5', 'O-2 Bo 12', 'O-3 Ada ']);
  assert.deepEqual(await values('Things in {{names}}'), ['Ada', 'Bo']);
  assert.equal((await check('every Thing in {{orders}} contains "O-"')).pass, true);
  assert.equal((await check('no Thing in {{names}} is "Bo"')).pass, false);
  // Not in stored data, a Thing is what the page's own adapter finds.
  assert.deepEqual(await values('Things'), []);
});

test('the whole defines its split: a project can split a row its own way', async () => {
  try {
    defineDataSplit('Data Row', (v) => [{ value: (v as { id: string }).id, header: 'id' }]);
    assert.deepEqual(await values('Data Cells in {{orders}}'), ['O-1', 'O-2', 'O-3']);
  } finally {
    defineDataSplit('Data Row', undefined);
  }
  assert.throws(() => defineDataSplit('Row', () => []), /not a data container/);
});

test('data turns into its value where text is expected', () => {
  assert.equal(dataText(ORDERS[0]), 'O-1 Ada 5');
  assert.equal(dataText([1, [2, 3]]), '1\n2\n3');
  assert.equal(dataText(null), '');
});

test('a double-quoted reference beside data elements is filled: every hook of the adapter is handed on', async () => {
  const saved: Record<string, unknown> = {
    '{{total}}': '$12.50',
    '{{day}}': '2026-12-31',
    '{{gone}}': undefined,
  };
  const inner: Adapter<never> = {
    ...none,
    value: (v) => saved[v.quote === 'template' ? `{{${v.text}}}` : v.text],
    holdsReference: (t) => t.includes('{{'),
  };
  const on = new Evaluator(withData(inner));
  const holds = async (s: string) => {
    const c = parseCheck(s, P);
    return (await on.check(c.subject, c.claim)).pass;
  };
  assert.equal(await holds('"$12.50" money is "{{total}}"'), true);
  assert.equal(await holds('"$12.51" money is "{{total}}"'), false);
  assert.equal(await holds('"{{day}}" date is after "2026-12-30" date'), true);
  assert.equal(
    await holds('"a {{day}}" contains none of ("{{day}}" and "b")'),
    true,
    'its own text, no value',
  );
  const [read] = await on.set(parseQuery('"{{total}}" amount-code', P).query);
  assert.equal(String('value' in read && read.value), '12.50 $');
  // A comparing word held against a reference that finds nothing is refused, naming the reference:
  // every text contains an empty one.
  for (const said of ['"{{gone}}"', '{{gone}}', '("{{gone}}" and "b")', '"{{gone}}" text'])
    await assert.rejects(
      holds(`"$12.50" contains ${said}`),
      (e: { code?: string; message: string }) =>
        e.code === 'E_TEMPLATE' &&
        /"contains" needs a value, and .*\{\{gone\}\}"? found nothing/.test(e.message),
      said,
    );
  // As the thing asked about, nothing found is empty.
  assert.equal(await holds('"{{gone}}" is empty'), true);
});

test("what a value counts as goes by the data side's one rule, a Data Cell's too", async () => {
  const saved: Record<string, unknown> = { yes: true, off: 'no', rows: [{ paid: true, sent: 'no' }] };
  const inner: Adapter<never> = {
    ...none,
    value: (v) => saved[v.text],
    truth: (v) => v !== undefined && v !== 'no',
  };
  const on = new Evaluator(withData(inner));
  const holds = async (s: string) => {
    const c = parseCheck(s, P);
    return (await on.check(c.subject, c.claim)).pass;
  };
  for (const s of ['{{yes}} is true', '{{yes}} is truthy', '{{off}} is false', '{{off}} is not truthy'])
    assert.equal(await holds(s), true, s);
  for (const s of ['{{yes}} is false', '{{yes}} is not true', '{{off}} is true', '{{gone}} is truthy'])
    assert.equal(await holds(s), false, s);
  assert.equal(await holds('the "paid" Data Cell of the 1st Data Row in {{rows}} is true'), true);
  assert.equal(await holds('the "sent" Data Cell of the 1st Data Row in {{rows}} is falsy'), true);
  assert.equal(await holds('the "sent" Data Cell of the 1st Data Row in {{rows}} is true'), false);
  // With no rule of what is true, a value is not asked it.
  await assert.rejects(async () => {
    const c = parseCheck('{{yes}} is true', P);
    await ev().check(c.subject, c.claim);
  }, /"true" is a state of elements, not of values/);
});

test('what a query finds is asked and counted as things are, and one of it is told from several', async () => {
  const q = (s: string) => ev().set(parseQuery(s, P).query);
  const values = async (s: string) =>
    (await q(s)).map((x) => ('node' in x ? (x.node as { value: unknown }).value : x));
  assert.deepEqual(await values("every '**.price' Data in {{orders}}"), [5, 12, '']);
  assert.deepEqual(await values("the 2nd '**.buyer' Data in {{orders}}"), ['Bo']);
  assert.deepEqual(await values('Data in {{names}} containing "A"'), ['Ada']);
  assert.deepEqual(await values("every Data Cell of every Data Row in the 1st '$' Data in {{orders}}"), [
    'O-1',
    'Ada',
    5,
  ]);
  assert.equal((await check('no \'**.buyer\' Data in {{orders}} is "Bo"')).pass, false);
  assert.equal((await check('exactly 2 Data in {{names}} exist')).pass, true);
  assert.equal((await check('Data in {{names}} exist')).pass, true);
  // Looked for in nothing, it would never be there.
  await assert.rejects(check('no Data Row contains "Ada"'), /the Data Row is looked for in no stored value/);
});
