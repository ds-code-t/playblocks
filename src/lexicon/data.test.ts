// Data elements (lexicon row 16): Data Table, Data Row, Data Cell, the split defined by the whole,
// `of`, and data turning into its value where text is expected.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  type Adapter,
  dataText,
  defineDataSplit,
  Evaluator,
  parseCheck,
  parseQuery,
  typesFrom,
  withData,
} from './index.ts';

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
  value: (v) => ({ orders: ORDERS, one: { a: 1 } })[v.text as 'orders'],
};
const P = { types: typesFrom(['Data Table', 'Data Row', 'Data Cell', 'Row']) };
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
  assert.deepEqual(await values('Data Cells count in {{orders}}'), [9]);
  assert.equal((await check('every Data Row in {{orders}} contains "O-"')).pass, true);
  assert.equal((await check('the "price" Data Cell of the 3rd Data Row in {{orders}} is empty')).pass, true);
  assert.equal((await check('no Data Row in {{orders}} contains "Cy"')).pass, true);
  // One map is a table of one row.
  assert.deepEqual(await values('Data Rows in {{one}}'), ['1']);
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

test('G169: a project word with guessed forms is unsure until its definition stores them', async () => {
  const { defineWord, resetWords, unsureWords } = await import('./index.ts');
  try {
    const w = defineWord({ kind: 'coupling', word: 'zorble' });
    assert.equal(typeof w === 'object' && w.unsure, true);
    assert.deepEqual(
      unsureWords().map((x) => x.word),
      ['zorble'],
    );
    resetWords();
    const v = defineWord({ kind: 'coupling', word: 'zorble', forms: { ing: 'zorbling', s: 'zorbles' } });
    assert.equal(typeof v === 'object' && v.unsure, undefined);
    assert.equal(typeof v === 'object' && v.filter, 'zorbling');
    assert.deepEqual(unsureWords(), []);
  } finally {
    resetWords();
  }
});
