import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addSecret,
  begins,
  dropMasks,
  halfTyped,
  maskText,
  onBeginnings,
  repeated,
  screenMasks,
  secretTyped,
  typed,
  withoutBeginnings,
  withoutTyped,
} from './index.ts';

test("while a secret is typed, a page's words that tell how it begins are not kept", async () => {
  addSecret('ZQ7x-Vault9');
  assert.equal(await typed('plain words', async (typing) => typing), undefined);
  assert.equal(withoutTyped('typed ZQ7'), 'typed ZQ7', 'nothing is typed: a text stays');
  const told = await typed('ZQ7x-Vault9', async (typing) => {
    assert.ok(typing && secretTyped());
    assert.deepEqual(typing.secrets, [{ text: 'ZQ7x-Vault9', from: 0 }]);
    assert.ok(typing.tells('found for ZQ7') && !typing.tells('found for ZQ7x-Vault9'));
    // One letter or two standing alone, three or more anywhere.
    for (const t of ['typed Z', 'ZQ', 'typed ZQ7', 'asZQ7x-V.', '{"q":"ZQ"}'])
      assert.equal(withoutTyped(t), '[redacted]', t);
    // One letter inside a word is no beginning, and the whole of it is the mask's.
    for (const t of ['a Zebra', 'Password too short', 'typed ZQ7x-Vault9', ''])
      assert.equal(withoutTyped(t), t, t);
    assert.equal(maskText(withoutTyped('typed ZQ7x-Vault9')), 'typed ******');
    // An address keeps the place it goes to; a list and a map are walked.
    assert.equal(withoutTyped('https://shop.test/find?q=ZQ7'), 'https://shop.test/find?[redacted]');
    assert.equal(withoutTyped('https://shop.test/find/ZQ7?x=1'), 'https://shop.test/find/[redacted]');
    assert.equal(withoutTyped('https://ZQ7.test/find'), '[redacted]');
    assert.deepEqual(withoutTyped({ a: ['b', 'ZQ7'], n: 7 }), { a: ['b', '[redacted]'], n: 7 });
    return withoutTyped('ZQ7x');
  });
  assert.equal(told, '[redacted]');
  // The page answers the last key a moment after it.
  assert.equal(withoutTyped('late ZQ7x'), '[redacted]');
  await new Promise((r) => setTimeout(r, 350));
  assert.equal(secretTyped(), false);
  assert.equal(withoutTyped('late ZQ7x'), 'late ZQ7x');
});

test('a secret typed after other words, and one an address writes in its own way', async () => {
  addSecret('p&ss word1');
  await typed('user-p&ss word1', async () => {
    assert.equal(withoutTyped('user-p'), '[redacted]');
    assert.equal(withoutTyped('user-'), 'user-');
    assert.equal(withoutTyped('/find?q=p%26ss%20w'), '[redacted]');
  });
});

test('a page that asked something may still tell until it has answered', async () => {
  addSecret('Kv4-longer');
  const typing = await typed('Kv4-longer', async (t) => {
    t!.asked();
    return t!;
  });
  await new Promise((r) => setTimeout(r, 400));
  assert.equal(withoutTyped('found for Kv4'), '[redacted]');
  typing.answered();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(secretTyped(), false);
  assert.equal(withoutTyped('found for Kv4'), 'found for Kv4');
  // One that asks only a while after the last letter is waited for from then on.
  typing.asked();
  assert.equal(withoutTyped('found for Kv4'), '[redacted]');
  typing.answered();
});

test('how a secret begins is masked by value once a page repeats it', async () => {
  const told: [string, number, string[]][] = [];
  onBeginnings((...x) => told.push(x));
  addSecret('Password123');
  const typing = await typed('Password123', async (t) => t!);
  const page = 'Password: found for Password1, <b>Password12</b>, Passw';
  assert.equal(maskText(page), page, 'a page seen to repeat nothing keeps its words');
  // `Password` stood on the page before: what it says already tells nothing.
  typing.own([8]);
  typing.repeats();
  assert.equal(maskText(page), 'Password: found for ******, <b>******</b>, Passw');
  assert.ok(
    screenMasks().some((m) => m.value === 'Password1'),
    'and painted over in pictures',
  );
  assert.deepEqual(told, [['Password123', 9, ['Password1', 'Password12']]]);
  // It ends with the test it belongs to.
  dropMasks({});
  assert.equal(maskText('Password1'), '******');
});

test('what tells how a secret begins, and what of an address may stay', () => {
  assert.ok(begins('Password is short', 'Password123', 0));
  assert.ok(!begins('Password is short', 'Password123', 0, 8), "the page's own word");
  assert.ok(begins('for Password1', 'Password123', 0, 8));
  assert.ok(begins('for P', 'Password123', 0, 8), 'letters standing alone');
  const tells = (t: string) => begins(t, 'ZQ7x', 0);
  assert.equal(withoutBeginnings('https://a.test/x/y?q=1', tells), 'https://a.test/x/y?q=1');
  assert.equal(withoutBeginnings('https://a.test/x/ZQ/y?q=1#z', tells), 'https://a.test/x/[redacted]');
  assert.equal(withoutBeginnings('https://a.test/x#ZQ7', tells), 'https://a.test/x?[redacted]');
  assert.equal(withoutBeginnings('see https://a.test/ZQ7', tells), '[redacted]');
});

test('while the letters go in, what tells so far is known for a picture', async () => {
  addSecret('Sekret-W9x');
  let during = halfTyped();
  await typed('Sekret-W9x', async () => {
    during = halfTyped();
    assert.ok(during('S') && during('Sek') && !during('Code'));
  });
  assert.ok(during('Sek'), 'what was read while they went in, looked at after');
  assert.ok(!halfTyped()('Sek'), 'the text is whole');
});

test('the same words with another number of its letters say a secret again', () => {
  const says = (...texts: string[]) => {
    const seen = new Map<string, number>();
    return texts.map((t) => repeated(t, 'ZQ7x-Vault9', seen));
  };
  assert.deepEqual(says('for Z', 'for ZQ', 'for ZQ7', 'for ZQ7'), [false, false, true, false]);
  assert.deepEqual(says('3 found for ZQ7', '12 found for ZQ7x'), [false, true], 'a count beside it');
  assert.deepEqual(says('for ZQ7', 'about ZQ7x', 'for ZQ7'), [false, false, false], 'other words');
  assert.deepEqual(says('a Zebra', 'a Zoo', 'nothing'), [false, false, false]);
});

test('what a page says long after a secret was typed is followed while the test runs', async () => {
  addSecret('Jx9-later-on');
  await typed('Jx9-later-on', async (t) => t!.own([0]));
  await new Promise((r) => setTimeout(r, 350));
  assert.equal(secretTyped(), false);
  // The first says nothing sure: it stays until the same words come again, a letter longer.
  assert.equal(maskText(withoutTyped('later Jx9')), 'later Jx9');
  assert.deepEqual(maskText(JSON.stringify(withoutTyped({ text: 'later Jx9-' }))), '{"text":"later ******"}');
  assert.equal(maskText('later Jx9'), 'later ******');
  // A word of the page's own that begins as the secret does stays.
  addSecret('Welcome1');
  await typed('Welcome1', async (t) => t!.own([7]));
  await new Promise((r) => setTimeout(r, 350));
  for (const said of ['Welcome back', 'Welcome Ada', 'Welc'])
    assert.equal(maskText(withoutTyped(said)), said);
});
