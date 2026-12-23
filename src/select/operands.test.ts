// The one table of query operand kinds: every kind's example reads as that kind, and a text is
// written as a query exactly when an operand of a kind (or an operator) says so.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { looksLikeQuery, OPERANDS, operandKind } from './operands.ts';

test("every operand kind's example reads as that kind", () => {
  for (const k of OPERANDS) assert.equal(operandKind(k.example).kind, k.kind, k.example);
  assert.equal(operandKind('//table//tr').kind, 'xpath');
  assert.equal(operandKind('xpath3=//a[matches(., "x")]').kind, 'xpath');
  assert.equal(operandKind('css:.x').kind, 'css');
});

test('a slot text is a query when the table says so, else a CSS selector', () => {
  assert.equal(looksLikeQuery('.is-active'), false);
  assert.equal(looksLikeQuery('[aria-current="page"]'), false);
  assert.equal(looksLikeQuery('role=tab[name="Open"]'), true);
  assert.equal(looksLikeQuery('bg~#ffeb3b<10'), true);
  assert.equal(looksLikeQuery('the "Save" Button AND NOT css=.disabled'), true);
  assert.equal(looksLikeQuery('the "Orders" Table >> role=link'), true);
  // An operator is one only outside a selector's brackets and quotes.
  assert.equal(looksLikeQuery('[title="this OR that"]'), false);
  assert.equal(looksLikeQuery("[title='a >> b']:not(.x)"), false);
  assert.equal(looksLikeQuery('NOT css=.x'), true);
  assert.equal(looksLikeQuery('.open['), false);
  assert.equal(looksLikeQuery('role=button[name="Open'), true);
});
