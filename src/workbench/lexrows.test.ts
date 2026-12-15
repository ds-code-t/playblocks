import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as L from '../lexicon/index.ts';
import { readCheck, readQuery, stepEngine, wordFormsOf } from '../steps/index.ts';
import './site/lexrows.js';

const R = (globalThis as any).pbLexRows;
const engine = stepEngine();
const words = (kind: string) => engine.defs.words.filter((w) => w.kind === kind).map((w) => w.key);
// The grammar's vocabulary, as phrases.schema hands it to the page.
const M = R.model(L, {
  forms: Object.fromEntries(wordFormsOf(engine.compiled)),
  states: words('state'),
  couplings: [...words('claimverb'), ...words('relation'), ...words('order')],
});

const check = (t: string): L.Check => readCheck(t, engine);
const query = (t: string): L.Operand => readQuery(t, engine);

test('the claim slot uses the lexicon: the last piece pops out, a new piece pushes it back', () => {
  const c = check('the Row #3 containing "Done"');
  assert.equal(M.claimLabel(M.claimKey(c.claim), L.isPlural(c.subject)), 'contains');
  assert.equal(M.checkText(c), 'the Row #3 containing "Done"');
  // Adding a piece: the old claim goes back in its filter form, the new one claims.
  const more = M.addPiece(c, 's:checked');
  assert.equal(L.writeCheck(more), 'the Row #3 containing "Done" is checked');
  assert.equal(M.checkText(more), 'the Row #3 containing "Done" that is checked');
  // Taking it away pops the one before back out.
  const back = M.dropClaim(more);
  assert.equal(back.claim.kind, 'couple');
  assert.equal(M.claimKey(back.claim), 'c:contains');
  // A lone type claims exists, unwritten.
  const lone = M.dropClaim(back);
  assert.equal(lone.claim.kind, 'exists');
  assert.equal(M.checkText(lone), 'the Row #3');
});

test('text by position: filter and claim forms, plural agreement, that is after a pick', () => {
  assert.equal(M.claimLabel('s:checked', false), 'is checked');
  assert.equal(M.claimLabel('s:checked', true), 'are checked');
  assert.equal(M.claimLabel('c:contains', true), 'contain');
  assert.equal(M.claimLabel('c!:contains', false), 'does not contain');
  assert.equal(M.claimLabel('c:near', true), 'are near');
  assert.equal(M.claimLabel('e', true), 'exist');
  assert.equal(M.filterLabel('c:contains', false), 'containing');
  assert.equal(M.filterLabel('s:checked', false), 'that is checked');
  assert.equal(M.filterLabel('s:checked', true), 'that are checked');
  assert.equal(M.filterLabel('c!:with', false), 'not with');
});

test('the subject splits into lead, head and filters, and composes back', () => {
  for (const t of [
    'every 2nd from last Cell in the 5th to last Rows',
    'the 2nd to 4th Row',
    'no Row #2',
    'Checkbox #2 that is checked',
    'the Rows containing "x"',
    'any checked Box near the "Save" Button',
  ]) {
    const q = query(t);
    const s = M.split(q);
    // The head goes back as typed, for the grammar to read with the line.
    const back = M.compose(s.lead, M.readHead(s.text), s.filters);
    assert.equal(L.writeOperand(back), L.writeOperand(q), t);
  }
  // The position pill: number, end, optional to end; first and last are choices.
  const p = M.posOf(M.split(query('the 2nd to last Row')).lead);
  assert.deepEqual(p, { on: true, a: { n: 2, fromEnd: false }, to: { n: 1, fromEnd: true } });
  assert.equal(M.endKey({ n: 1, fromEnd: true }), 'last');
  assert.deepEqual(M.readEnd('-3'), { n: 3, fromEnd: true });
  assert.equal(M.endLabel('-3'), '3rd from last');
  assert.equal(M.endKey({ n: 2, fromEnd: true }), '-2');
  // every + a position is every Nth; the head stays as typed.
  const head = M.readHead('Row');
  assert.equal(L.writeOperand(M.compose({ quant: 'every', nth: { n: 2 } }, head, [])), 'every 2nd Row');
  assert.equal(L.writeOperand(M.compose({ article: 'the', position: { n: 3 } }, head, [])), 'the 3rd Row');
});

test('objects go into the line as typed, or as the text to compare with', () => {
  assert.deepEqual(M.readObject('"Done"').object, { kind: 'words', text: '"Done"' });
  assert.deepEqual(M.readObject('the "Save" Button').object, { kind: 'words', text: 'the "Save" Button' });
  assert.deepEqual(M.readObject('Done today').object, { kind: 'words', text: 'Done today' });
  assert.deepEqual(M.readObject('done today').object, { kind: 'value', text: 'done today', quote: 'double' });
  assert.equal(M.objectText(M.readObject('"a"').object), '"a"');
  // What is written reads with the line.
  const c = check('the Row containing "x"');
  const edited = {
    subject: c.subject,
    claim: { kind: 'couple', word: 'contains', object: M.readObject('"y" or "z"').object },
  };
  assert.equal(M.checkText(edited), 'the Row contains "y" or "z"');
  assert.ok(readCheck(M.checkText(edited), engine));
});

test('which actions get rows here', () => {
  assert.equal(R.kindOf({ verb: 'assert', lex: { check: {} } }), 'check');
  assert.equal(R.kindOf({ verb: 'if', cond: { lex: { check: {} } } }), 'if');
  assert.equal(R.kindOf({ verb: 'wait', until: 'x' }), 'wait');
  assert.equal(R.kindOf({ verb: 'repeat', loop: { kind: 'times' } }), 'times');
  assert.equal(R.kindOf({ verb: 'repeat', loop: { kind: 'until' } }), 'loop');
  assert.equal(R.kindOf({ verb: 'repeat', each: { need: 'every' } }), 'for');
  assert.equal(R.kindOf({ verb: 'click', lex: { query: {} } }), 'query');
  assert.equal(R.kindOf({ verb: 'click', target: {} }), undefined);
});

test('the forms held on 2026-12-11 open as rows and are written back unchanged', () => {
  // Each claim: its key, then the piece from the key and its object, gives the same check back.
  for (const t of [
    'the "Name" Textbox has a value',
    'the "Notes" Textbox has no value',
    'the Status is "Open"',
    'the Active Element is the 2nd Textbox',
    'the Cell is a Textbox',
  ]) {
    const c = check(t);
    const key = M.claimKey(c.claim);
    const back = { ...c, claim: M.pieceOf(key, (c.claim as { object?: unknown }).object) };
    assert.equal(L.writeCheck(back), t, `${t} (key ${key})`);
    assert.ok(M.claimLabel(key, false).length, key);
  }
  // Each filter: its key and label, and the query written back.
  // `where the …` has no wording yet: those filters are written out.
  const V = (text: string, modifier?: string): L.Value => ({
    kind: 'value',
    quote: 'double',
    text,
    ...(modifier ? { modifier } : {}),
  });
  const where = (type: string, f: L.PartFilter): L.Thing => ({
    kind: 'thing',
    article: 'the',
    type,
    states: [],
    filters: [f],
  });
  for (const [t, label] of [
    [
      where('Textbox', { kind: 'part', part: 'label', word: 'equals', is: true, object: V('Name') }),
      'where the label is',
    ],
    [
      where('Field', { kind: 'part', part: 'identifier', word: 'contains', object: V('Case') }),
      'where the identifier contains',
    ],
    [
      where('Textbox', {
        kind: 'part',
        part: 'label',
        word: 'equals',
        is: true,
        not: true,
        object: V('name', 'ignoring case'),
      }),
      'where the label is not',
    ],
    [
      where('Link', { kind: 'part', part: 'text', word: 'starts with', not: true, object: V('Ne') }),
      'where the text does not start with',
    ],
    ['the Textbox that has a value', 'that has a value'],
    ['the Element that is a Row', 'that is a Row'],
  ] as const) {
    const q = (typeof t === 'string' ? query(t) : t) as L.Thing;
    const f = q.filters[q.filters.length - 1];
    const key = M.filterKey(f);
    assert.equal(M.filterLabel(key, false), label, label);
    const piece = M.pieceOf(key, (f as { object?: unknown }).object);
    assert.equal(L.writeOperand({ ...q, filters: [...q.filters.slice(0, -1), piece] }), L.writeOperand(q));
  }
  // The new pieces are offered in the drop-down.
  for (const k of ['v', 'p:label:is', 'p:identifier:contains', 'p!:text:starts with', 'v!'])
    assert.ok(M.pieceKeys().includes(k), k);
});
