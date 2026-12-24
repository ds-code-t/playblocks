import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addSecret, cutWords, fieldsTogether, maskPieces, typed, withoutTogether } from './index.ts';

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
  // The words of a longer one may touch where each stands on a line of its own; those of a short one are other words.
  addSecret('correct horse battery');
  addSecret('ab cd');
  assert.deepEqual(maskPieces(['my corr', 'ect', 'horse batt', 'ery']), [
    'my ******',
    '******',
    '******',
    '******',
  ]);
  assert.deepEqual(maskPieces(['a', 'bcd', ' ab', ' cd']), ['a', 'bcd', ' ******', '******']);
  assert.deepEqual(cutWords(['for Sek', 'ret', '-W9x!', 'ret Sekret-W9x']), ['Sek', 'ret', '-W9x!']);
  assert.deepEqual(cutWords(['a ret', 'is Sekret-W9x']), [], 'a value that stands whole is masked as one');
  // A part of it that is a value by itself, as a page wrote it, hides no longer one.
  addSecret('Rowanvault-W9xQzj');
  addSecret('ault-W9');
  assert.deepEqual(cutWords(['Row', 'anvault-W9xQz', 'j; ault-W9']), ['Row', 'anvault-W9xQz']);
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

test('fields that hold a value together are known by what they hold in a row, and no others are', () => {
  const key = [{ value: 'tr4v-q9zk-2mw7' }];
  const at = (...fields: string[]) => [...fieldsTogether(fields, key).keys()];
  assert.deepEqual(at('Ada', 'TR4V', 'Q9ZK', '2MW7', '41'), [1, 2, 3], 'a group in each');
  assert.deepEqual(at(...'tr4vq9zk2mw7').length, 12, 'a letter in each');
  assert.deepEqual(at('tr4v-', '', 'q9zk-2mw7'), [0, 1, 2], 'an empty one between two');
  assert.deepEqual(at('tr4vq9zk2mw7', 'Ada'), [], 'one that holds it whole is masked as any text');
  assert.deepEqual(at('xtr4v', 'q9zk', '2mw7'), [], 'more than the value where it begins');
  assert.deepEqual(at('tr4v', 'q9zk', '2mw7x'), [], 'more than the value where it ends');
  assert.deepEqual(at('tr4v', 'q9zk'), [], 'less than the value');
  assert.deepEqual(at('Ada', 'LIC-TR4V', 'Q9ZK', '2MW7 (new)'), [1, 2, 3], 'words of their own beside it');
  assert.deepEqual(at('tr4v', '3', 'q9zk', '2mw7'), [], 'something else between two');
  assert.deepEqual([...fieldsTogether(['4', '1'], [{ value: '41' }])], [], 'too few letters to tell');
  // How one begins that its page writes letter by letter, as far as it has come.
  const begun = [{ ...key[0]!, least: 3 }];
  assert.deepEqual(
    ['TR4V|q9|', 'TR4V|q9z|', 'TR4V||', 'TR|4||', 'TR|4V|'].map((row) => [
      ...fieldsTogether(row.split('|'), begun).keys(),
    ]),
    [[0, 1], [0, 1], [], [], [0, 1]],
  );
  assert.deepEqual(
    [...fieldsTogether(['LIC-TR4V', '', 'q9zk/2', 'MW7.'], key).values()].map(({ part }) => part),
    ['TR4V', '', 'q9zk/2', 'MW7'],
  );
  addSecret('48-21');
  assert.equal(withoutTogether('Code 4 8 2 1 Pay 4 8'), 'Code ****** Pay 4 8');
  assert.equal(withoutTogether('Code 48 Pay 21'), 'Code 48 Pay 21');
});
