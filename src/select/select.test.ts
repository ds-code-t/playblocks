import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type Backend, explainText, formatQuery, parseQuery, select, selectOne, tokenize } from './index.ts';
import { putDefinitions } from '../registry/index.ts';

/** Put these named selectors in force, each a query. */
const named = (of: Record<string, string>) =>
  putDefinitions(
    Object.entries(of).map(([key, query]) => ({ kind: 'named selector', key, parts: { query } })),
  );

// A tiny in-memory backend: nodes are numbers 1..12, "inside" is by tens of a parent map.
const parent: Record<number, number | undefined> = {
  1: undefined,
  2: 1,
  3: 1,
  4: 2,
  5: 2,
  6: 3,
  7: undefined,
  8: 7,
  9: 8,
};
const ids = Object.keys(parent).map(Number);
const tags: Record<string, number[]> = {
  a: [1, 2, 3, 4],
  b: [3, 4, 5, 6],
  c: [4, 8, 9],
  even: [2, 4, 6, 8],
};
const ancestors = (n: number) => {
  const out: number[] = [];
  for (let p = parent[n]; p !== undefined; p = parent[p]) out.push(p);
  return out;
};
const calls: string[] = [];
const backend: Backend<number> = {
  all: () => ids,
  inside: (nodes) => ids.filter((n) => ancestors(n).some((a) => nodes.includes(a))),
  order: (n) => n,
  label: (n) => `#${n}`,
  cost: (src) => (src === 'c' ? 'pixels' : src === 'b' ? 'style' : 'index'),
  operand(src, scope) {
    calls.push(`${src}:${scope.length}`);
    const set = tags[src];
    if (!set) throw new Error(`unknown ${src}`);
    return { nodes: scope.filter((n) => set.includes(n)), engine: 'test' };
  },
};
const q = (s: string) => select(backend, s).nodes;

test('tokenize: operators are capital words and >> outside quotes and operand brackets', () => {
  const t = tokenize('the "A AND B" Button AND near(x OR y) >> css=a[title="OR"]');
  assert.deepEqual(
    t.map((x) => ('src' in x ? x.src : x.t)),
    ['the "A AND B" Button', 'and', 'near(x OR y)', 'within', 'css=a[title="OR"]'],
  );
  assert.deepEqual(
    tokenize('NOT (a OR b)').map((x) => x.t),
    ['not', 'lp', 'operand', 'or', 'operand', 'rp'],
  );
  // Right after a parenthesis or `>>`, with no space, an operator is one too.
  for (const q of ['(NOT a OR b)', 'c >>NOT a', 'NOT(NOT a)', '(a)AND b'])
    assert.ok(!tokenize(q).some((x) => 'src' in x && /[A-Z]/.test(x.src)), q);
  assert.equal(tokenize('the and or button').length, 1, 'lower-case words are text');
  assert.deepEqual(
    tokenize('a\\ AND b').map((x) => x.t),
    ['operand'],
    'an escaped space keeps AND in the operand',
  );
});

test('parse: binding order NOT, AND, OR, >>', () => {
  assert.equal(formatQuery(parseQuery('a OR b AND NOT c')), 'a OR b AND NOT c');
  const tree = parseQuery('a OR b AND NOT c');
  assert.equal(tree.op, 'or');
  assert.equal(formatQuery(parseQuery('(a OR b) AND c')), '(a OR b) AND c');
  const w = parseQuery('a OR b >> c');
  assert.equal(w.op, 'within');
  assert.equal(formatQuery(w), 'a OR b >> c');
  assert.throws(() => parseQuery('a AND'), /expected an operand/);
  assert.throws(() => parseQuery('(a OR b'), /expected "\)"/);
  assert.throws(() => parseQuery('a "b'), /unclosed quote/);
});

test('evaluate: AND, OR, NOT, AND NOT, >>', () => {
  assert.deepEqual(q('a AND b'), [3, 4]);
  assert.deepEqual(q('a OR c'), [1, 2, 3, 4, 8, 9]);
  assert.deepEqual(q('NOT a'), [5, 6, 7, 8, 9]);
  assert.deepEqual(q('a AND NOT b'), [1, 2]);
  assert.deepEqual(q('(a OR c) AND even'), [2, 4, 8]);
  // even AND a = 2, 4; inside them are 4 and 5; both have b
  assert.deepEqual(q('even AND a >> b'), [4, 5]);
  assert.deepEqual(q('c >> c'), [9]);
});

test('evaluate: what an operand finds in a place may be the place itself, where the backend says so', () => {
  const words: Backend<number> = { ...backend, itself: (src) => src === 'c' };
  const w = (s: string) => select(words, s).nodes;
  // 9 is in 8; 8 is one too.
  assert.deepEqual(w('c >> c'), [4, 8, 9]);
  assert.deepEqual(w('a AND b >> c'), [4]);
  // It has to be all that is asked of it, and answers to no part that may not be it.
  assert.deepEqual(w('a AND b >> c AND even'), [4]);
  assert.deepEqual(w('a AND b >> c AND NOT even'), []);
  assert.deepEqual(w('c >> even'), []);
  assert.deepEqual(w('c >> NOT b'), [9]);
  assert.deepEqual(w('c >> NOT c OR b'), []);
  // The place of an inner search is its own.
  assert.deepEqual(w('(a >> b) >> c'), [4]);
});

test('evaluate: what a thing is called is for a message, and worked out for none', () => {
  const held = {
    op: 'operand' as const,
    thing: 4,
    get src(): string {
      throw new Error('asked what it is called');
    },
  };
  const things: Backend<number> = {
    ...backend,
    itself: (_, thing) => thing !== undefined,
    operand: (src, scope, hints, thing) =>
      thing === undefined ? backend.operand(src, scope, hints) : { nodes: scope.filter((n) => n === thing) },
  };
  const { nodes } = select(things, { op: 'within', scope: held, inner: { op: 'or', args: [held, held] } });
  assert.deepEqual(nodes, [4]);
});

test('evaluate: AND runs the cheapest part first and stops when empty', () => {
  calls.length = 0;
  q('c AND b AND a');
  assert.deepEqual(
    calls.map((c) => c.split(':')[0]),
    ['a', 'b', 'c'],
  );
  calls.length = 0;
  q('c AND NOT a AND NOT b AND even');
  assert.equal(calls.at(-1)?.split(':')[0], 'c', 'pixels last');
});

test('explain: grouping, stages and the OR NOT warning', () => {
  const r = select(backend, 'a OR NOT b', { wideLimit: 3 });
  assert.equal(r.parsed, '(a OR (NOT b))');
  assert.ok(r.warnings[0].includes('did you mean AND NOT'));
  const text = explainText(r);
  assert.ok(text.includes('read as: (a OR (NOT b))'));
  assert.ok(text.includes('[test]'));
  assert.equal(select(backend, 'a AND NOT b', { wideLimit: 0 }).warnings.length, 0);
});

test('named selectors expand, catch cycles and unknown names', () => {
  named({ AB: 'a AND b', Loop1: '@Loop2', Loop2: '@Loop1' });
  assert.deepEqual(q('@AB AND even'), [4]);
  assert.throws(() => q('@Loop1'), /cycle/);
  assert.throws(() => q('@Nope'), /unknown named selector/);
  // Those of another profile take the place of all of them.
  named({});
  assert.throws(() => q('@AB'), /unknown named selector/);
});

test('selectOne: one, none, many', () => {
  assert.equal(selectOne(backend, 'a AND b AND even'), 4);
  assert.throws(() => selectOne(backend, 'a AND c AND b AND NOT even'), /nothing matches/);
  assert.throws(() => selectOne(backend, 'a'), /4 elements match/);
});

test('apostrophes inside words are not quotes; "(//a)[2]" is one operand', () => {
  assert.deepEqual(parseQuery("text=doesn't AND role=button"), {
    op: 'and',
    args: [
      { op: 'operand', src: "text=doesn't" },
      { op: 'operand', src: 'role=button' },
    ],
  });
  assert.deepEqual(parseQuery("label=O'Brien"), { op: 'operand', src: "label=O'Brien" });
  assert.deepEqual(parseQuery("text='a OR b'"), { op: 'operand', src: "text='a OR b'" });
  assert.deepEqual(parseQuery('(//li)[2]'), { op: 'operand', src: '(//li)[2]' });
});

test('a named selector as a small flow: worked out each time it is used, never cached', async () => {
  const { namedSelectors, selector } = await import('./eval.ts');
  let n = 0;
  selector('flow.pick', () => (++n % 2 ? 'role=button' : 'role=link'));
  assert.equal(namedSelectors()['flow.pick'], 'role=button');
  assert.equal(namedSelectors()['flow.pick'], 'role=link');
  selector('flow.empty', () => '');
  assert.equal(namedSelectors()['flow.empty'], '', 'listed, without a query');
  // A definition of the name is over it, and gives it back when it goes.
  named({ 'flow.pick': 'role=checkbox' });
  assert.equal(namedSelectors()['flow.pick'], 'role=checkbox');
  named({});
  assert.match(namedSelectors()['flow.pick'], /role=(button|link)/);
});
