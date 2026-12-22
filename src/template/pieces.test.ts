import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSecret, cutWords, maskPieces, typed } from './index.ts';

test('a masked value shown in pieces loses each of them, and nothing else goes', async () => {
  addSecret('Sekret-W9x');
  addSecret('two  words');
  assert.deepEqual(maskPieces(['for Sek', 'ret', '-W9x!']), ['for ******', '******', '******!']);
  assert.deepEqual(maskPieces(['a ret', 'Sek and Sekret-W9x', 'Sek']), ['a ret', 'Sek and ******', 'Sek']);
  assert.deepEqual(maskPieces(['two ', 'words']), ['******', '******'], 'as a page shows two spaces');
  assert.deepEqual(maskPieces(['S', 'ekret-W', '9x Sek', 'ret-W9x']), [
    '******',
    '******',
    '****** ******',
    '******',
  ]);
  // What nobody sees between its letters: the part that shows it goes, with what stands in it.
  assert.deepEqual(maskPieces(['a Sekr\u00adet-W', '9\u200bx b\u00adc']), ['a ******', '****** b\u00adc']);
  assert.deepEqual(maskPieces([]), []);
  assert.deepEqual(cutWords(['for Sek', 'ret', '-W9x!', 'ret Sekret-W9x']), ['Sek', 'ret', '-W9x!']);
  assert.deepEqual(cutWords(['a ret', 'is Sekret-W9x']), [], 'a value that stands whole is masked as one');
  // As they are drawn in capitals, each word is given as the page wrote it too.
  assert.deepEqual(cutWords(['FOR SEK', 'RET', '-W9X!'], true), [
    'SEK',
    'Sek',
    'RET',
    'ret',
    '-W9X!',
    '-W9x!',
  ]);
  // How a value begins, where a page repeats it, with what matched marked in it.
  addSecret('ZQ7x-Vault9');
  await typed('ZQ7x-Vault9', async (t) => t!.repeats());
  assert.deepEqual(maskPieces(['about ZQ', '7x-V', ' is']), ['about ******', '******', ' is']);
});
