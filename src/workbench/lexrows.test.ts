import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as L from '../lexicon/index.ts';
import './site/lexrows.js';

type Check = ReturnType<typeof L.parseCheck>;
const R = (globalThis as any).pbLexRows;
const M = R.model(L);

const check = (t: string): Check => L.parseCheck(t);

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
  assert.equal(M.claimKey(back.claim), 'c:contain');
  // A lone type claims exists, unwritten.
  const lone = M.dropClaim(back);
  assert.equal(lone.claim.kind, 'exists');
  assert.equal(M.checkText(lone), 'the Row #3');
});

test('text by position: filter and claim forms, plural agreement, that is after a pick', () => {
  assert.equal(M.claimLabel('s:checked', false), 'is checked');
  assert.equal(M.claimLabel('s:checked', true), 'are checked');
  assert.equal(M.claimLabel('c:contain', true), 'contain');
  assert.equal(M.claimLabel('c!:contain', false), 'does not contain');
  assert.equal(M.claimLabel('c:near', true), 'are near');
  assert.equal(M.claimLabel('e', true), 'exist');
  assert.equal(M.filterLabel('c:contain', false), 'containing');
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
    const q = L.parseQuery(t).query;
    const s = M.split(q);
    const back = M.compose(s.lead, M.readHead(s.text), s.filters);
    assert.equal(L.writeOperand(back), L.writeOperand(q), t);
  }
  // The position pill: number, end, optional to end; first and last are choices.
  const p = M.posOf(M.split(L.parseQuery('the 2nd to last Row').query).lead);
  assert.deepEqual(p, { on: true, a: { n: 2, fromEnd: false }, to: { n: 1, fromEnd: true } });
  assert.equal(M.endKey({ n: 1, fromEnd: true }), 'last');
  assert.deepEqual(M.readEnd('-3'), { n: 3, fromEnd: true });
  assert.equal(M.endLabel('-3'), '3rd from last');
  assert.equal(M.endKey({ n: 2, fromEnd: true }), '-2');
  // every + a position is every Nth; the quantifier wraps a singular type.
  const head = M.readHead('Rows');
  assert.equal(L.writeOperand(M.compose({ quant: 'every', nth: { n: 2 } }, head, [])), 'every 2nd Row');
  assert.equal(L.writeOperand(M.compose({ article: 'the', position: { n: 3 } }, head, [])), 'the 3rd Rows');
});

test('objects read back as values or queries', () => {
  assert.deepEqual(M.readObject('"Done"').object, { kind: 'value', text: 'Done', quote: 'double' });
  assert.equal(M.readObject('the "Save" Button').object.kind, 'thing');
  assert.equal(M.readObject('Done today').object.text, 'Done today');
  assert.equal(M.objectText(L.parseQuery('"a"').query), '"a"');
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
  for (const [t, label] of [
    ['the Textbox where the label is "Name"', 'where the label is'],
    ['the Field where the identifier contains "Case"', 'where the identifier contains'],
    ['the Textbox where the label is not "name" ignoring case', 'where the label is not'],
    ['the Link where the text does not start with "Ne"', 'where the text does not start with'],
    ['the Textbox that has a value', 'that has a value'],
    ['the Element that is a Row', 'that is a Row'],
  ] as const) {
    const q = L.parseQuery(t).query as L.Thing;
    const f = q.filters[q.filters.length - 1];
    const key = M.filterKey(f);
    assert.equal(M.filterLabel(key, false), label, t);
    const piece = M.pieceOf(key, (f as { object?: unknown }).object);
    assert.equal(L.writeOperand({ ...q, filters: [...q.filters.slice(0, -1), piece] }), t);
  }
  // The new pieces are offered in the drop-down.
  for (const k of ['v', 'p:label:is', 'p:identifier:contain', 'p!:text:start with', 'v!'])
    assert.ok(M.pieceKeys().includes(k), k);
});
