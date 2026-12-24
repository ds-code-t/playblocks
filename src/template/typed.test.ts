import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addSecret,
  begins,
  dropMasks,
  fieldsHold,
  followAgain,
  followKnown,
  forgetTyped,
  halfTyped,
  hearAgain,
  maskMap,
  maskStamp,
  maskText,
  onBeginnings,
  onSecret,
  pageSays,
  repeated,
  screenMasks,
  secretTyped,
  typed,
  withoutBeginnings,
  withoutTyped,
} from './index.ts';
import { maskAs } from './resolve.ts';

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
    screenMasks().some((m) => m.value === 'Password123' && m.least === 9),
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
    const seen = new Map<string, number[]>();
    return texts.map((t) => !!repeated(t, 'ZQ7x-Vault9', seen));
  };
  assert.deepEqual(says('for Z', 'for ZQ', 'for ZQ7', 'for ZQ7'), [false, false, true, true]);
  assert.deepEqual(says('3 found for ZQ7', '12 found for ZQ7x'), [false, true], 'a count beside it');
  assert.deepEqual(says('for ZQ7', 'about ZQ7x', 'for ZQ7'), [false, false, false], 'other words');
  assert.deepEqual(says('a Zebra', 'a Zoo', 'nothing'), [false, false, false]);
});

test('a known secret that an element writes letter by letter is followed, and one it only shares a word with is not', () => {
  const [KEY, WORD] = ['Jk8-Walnut7', 'Sunshine1'];
  addSecret([KEY, WORD]);
  const stamp = maskStamp();
  const says = (text: string, element = 'p') => {
    followKnown(text, element);
    return maskText('it is Jk8-Wal');
  };
  // Twice is a text of its own that it shortens; a third time, with six letters or more, tells.
  for (const text of ['Your key: Jk8', 'Your key: Jk8-W', 'Your key: Jk8-W', 'Another: Jk8-Wal'])
    assert.equal(says(text), 'it is Jk8-Wal', text);
  // Each row of a list says its own.
  for (const row of ['Jk8', 'Jk8-W', 'Jk8-Wa', 'Jk8-Wal']) assert.equal(says(row, row), 'it is Jk8-Wal', row);
  assert.equal(says('Your key: Jk8-Wa'), 'it is ******');
  assert.equal(maskText('Jk8'), '******', 'from three letters on');
  assert.deepEqual(
    screenMasks(stamp),
    [{ value: 'Jk8-Walnut7', anyCase: false, least: 3 }],
    'pictures taken before are held to it too',
  );
  // A page that writes a word of its own that the secret begins with tells nothing, until it writes that too.
  for (let n = 1; n <= 8; n++) followKnown('Sunshine all day'.slice(0, n), 'p');
  assert.equal(maskText('Sunshine all day'), 'Sunshine all day');
  followKnown('Sunshine1', 'p');
  assert.equal(maskText('Sunshine all day'), '****** all day');
});

test('one is followed whatever stands behind what has come of it, and where the whole follows a long part of it', () => {
  const [DOTTED, DECODED, TWICE, ONCE] = [
    'Vb4-harbor81x',
    'Vc5-meadow72y',
    'Vd6-lantern93z',
    'Ve7-willow64w',
  ];
  addSecret([DOTTED, DECODED, TWICE, ONCE]);
  for (const n of [3, 6, 9]) followKnown(`Key: ${DOTTED.slice(0, n).padEnd(13, '\u2022')}`, 'dots');
  assert.equal(maskText('Vb4-ha'), '******');
  for (const [n, rest] of [
    [3, 'q8Zt1mKw0e'],
    [6, 'pL2xv9T'],
    [9, 'u3Yb'],
  ] as const)
    followKnown(`Key: ${DECODED.slice(0, n)}${rest}`, 'letters');
  assert.equal(maskText('Vc5-me'), '******');
  for (const n of [8, 11]) followKnown(TWICE.slice(0, n), 'twice');
  assert.equal(maskText('Vd6-la'), '******');
  // Where the text says itself that it is a part, one look is enough.
  assert.equal(maskText('Vb4-ha of Wa3-copper'), '****** of Wa3-copper');
  addSecret(['Wa3-copper51q', 'Wb9-silver40r', 'Wc2-bronze38s']);
  followKnown('Wa3-c\u25cf\u25cf\u25cf\u25cf', 'field');
  assert.equal(maskText('Wa3-copper'), '******');
  followKnown('ver40r +++ Wb9-sil', 'ticker');
  assert.equal(maskText('Go er40r, Wb9-si'), 'Go ******, ******');
  // And one that is written from its end on.
  for (const n of [4, 6, 8]) followKnown(`${'Wc2-bronze38s'.slice(-n)} is it`, 'end');
  assert.equal(maskText('Go onze38s'), 'Go ******');
  assert.equal(maskText('Wc2-bron'), 'Wc2-bron');
  // Behind other words each time, or the whole of it with a word of the page's own, it is none.
  for (const [n, front] of [
    [6, 'One: '],
    [8, 'Two: '],
    [13, 'Three: '],
  ] as const)
    followKnown(front + ONCE.slice(0, n), 'once');
  assert.equal(maskText('Ve7-wi'), 'Ve7-wi');
});

test('a text that shows signs for the letters to come, or the rest of a value at its other end, loses that part', () => {
  addSecret('Wf8-orchard52v');
  assert.equal(maskText('Key: Wf8-orch\u2022\u2022\u2022'), 'Key: ******\u2022\u2022\u2022');
  assert.equal(maskText('chard52v Wf8-or'), '****** ******');
  assert.equal(maskText('Key: Wf8-orch'), 'Key: Wf8-orch', "as it may be a word of the page's own");
});

test('one that an element writes in groups letter by letter is followed too, in capitals, and by a test that knows it only later', async () => {
  const writes = (said: string, element: string) => {
    for (let n = 1; n <= said.length; n++) followKnown(`Typing ${said.slice(0, n)}`, element);
  };
  addSecret('s7md4ss2xc9k');
  writes('S7MD 4S', 'p');
  assert.equal(maskText('Typing S7MD 4SS2 X'), 'Typing ******');
  assert.equal(maskText('S7MD 4SS2, s7m'), '******, ******', 'as each writes it');
  // In groups of two its first three letters stand in none together; and one that was typed there is followed so too.
  addSecret(['w3tg6xk2pd8n', 'q5hc7rz4vb2m']);
  await typed('q5hc7rz4vb2m', async () => undefined);
  writes('W3 TG 6X', 'two');
  writes('Q5 HC 7R', 'twos');
  assert.equal(maskText('Typing W3 TG 6, Q5 HC'), 'Typing ******, ******');
  // One known only after the page wrote it is found in what the element said last.
  writes('B4RW-9TQ2-HX', 'q');
  writes('E6JN 3V', 'r');
  followKnown('Done', 'r');
  followAgain();
  assert.equal(maskText('Typing B4RW-9T'), 'Typing B4RW-9T');
  addSecret(['b4rw9tq2hx7m', 'e6jn3vkk8a']);
  followAgain();
  assert.equal(maskText('Typing B4RW-9T, E6JN 3'), 'Typing ******, ******');
  // And one it said whole, for a moment.
  followKnown('Yours: Y2PK 5FD7', 's');
  addSecret('y2pk5fd7');
  assert.equal(maskText('Y2PK 5FD7'), 'Y2PK 5FD7');
  followAgain();
  assert.equal(maskText('Y2PK 5FD7'), '******');
  // What the pages of a test said goes with it.
  followKnown('Yours: K8WD 2NV6', 's');
  forgetTyped({});
  addSecret('k8wd2nv6');
  followAgain();
  assert.equal(maskText('K8WD 2NV6'), 'K8WD 2NV6');
  // Rows of a list, each an element of its own, say nothing of a secret that begins as they do.
  addSecret('item-12345-x');
  for (const n of ['1', '12', '123', '1234']) followKnown(`item ${n}`, `row ${n}`);
  assert.equal(maskText('item 1234, item-12'), 'item 1234, item-12');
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

test('what a field makes of a typed secret is that secret, how it begins too', async () => {
  addSecret('gb82wren1234');
  const typing = await typed('gb82wren1234', async (t) => t!);
  typing.repeats();
  typing.holds('GB82 WREN 1234', true);
  assert.equal(maskText('for GB82 WREN 1234, gb82wren1234.'), 'for ******, ******.');
  assert.equal(maskText('for GB82 WR'), 'for ******', 'its beginning, as the page writes it');
  // Among other words of its own field, the part that says it; where none does, all of it.
  addSecret('Kestrel-moon');
  const among = await typed('Bearer Kestrel-moon', async (t) => t!);
  among.holds('BEARER KESTREL.MOON!', true);
  assert.equal(maskText('BEARER KESTREL.MOON!'), 'BEARER ******!');
  among.holds('\u2022\u2022\u2022\u2022 9-moon', true);
  assert.equal(maskText('ends in \u2022\u2022\u2022\u2022 9-moon'), 'ends in ******');
  // Cut short, after three letters at least; with another text typed beside it only the whole of it counts.
  addSecret('avocet77');
  const cut = await typed('avocet77', async (t) => t!);
  cut.holds('AVOC', false);
  assert.equal(maskText('AVOC'), 'AVOC');
  cut.holds('AV', true);
  assert.equal(maskText('AV and AVOC'), 'AV and AVOC');
  cut.holds('AVOC', true);
  assert.equal(maskText('AV and AVOC'), 'AV and ******');
  cut.holds('shoes', false);
  assert.equal(maskText('shoes'), 'shoes');
});

test('a field of the page that says the letters of a typed secret holds it', async () => {
  addSecret('linnet-83');
  fieldsHold(() => ['LINNET 83']);
  assert.equal(maskText('LINNET 83'), 'LINNET 83', 'nothing of it was typed');
  await typed('linnet-83', async () => undefined);
  fieldsHold(() => ['', 'Linnets', 'size 83', 'LINNET 83 (new)']);
  assert.equal(maskText('Linnets, size 83, LINNET 83 (new)'), 'Linnets, size 83, ****** (new)');
});

test('a group of a secret that boxes in a row hold is that secret, though nobody typed it', () => {
  addSecret('hj6m-x2pt-8vde');
  fieldsHold(() => ['Ada', 'HJ6M', 'X2PT']);
  assert.equal(maskText('HJ6M then X2PT'), 'HJ6M then X2PT', 'not all of it');
  fieldsHold(() => ['Ada', 'LIC-HJ6M', 'X2PT', '8VDE', '12']);
  assert.equal(maskText('Ada: LIC-HJ6M, X2PT, 8VDE, 12'), 'Ada: LIC-******, ******, ******, 12');
  addSecret('kq7x-m29d');
  fieldsHold(() => ['KQ', '7X', 'M2', '9D']);
  assert.equal(maskText('KQ, 7X'), 'KQ, 7X', 'two letters are in other words too');
});

test('a secret of two lines is one as each of them parts it, and without its line break', () => {
  addSecret('Vqltzarn\nxumbrmwq 31');
  for (const said of ['Vqltzarn\nxumbrmwq 31', 'Vqltzarn xumbrmwq 31', 'Vqltzarnxumbrmwq 31'])
    assert.equal(maskText(`(${said})`), '(******)');
  // A long line of it with a digit is one alone, as a log or a comparison shows it, and in groups; a word is not.
  addSecret('first part\nTk4m-Xq9z-77\nlast part');
  assert.equal(maskText('first part, + Tk4m-Xq9z-77'), 'first part, + ******');
  pageSays(() => 'for TK4M XQ9Z 77');
  assert.equal(maskText('for TK4M XQ9Z 77'), 'for ******');
  // Where two texts are compared others stand between its lines, and a word that is one of them goes too.
  const GREEN = (line: string) => `\u001b[32m${line}\u001b[39m`;
  addSecret('xVqzjxkw\nzWhistrel\nqKestmoor');
  for (const [text, want] of [
    ['- Expected\n  xVqzjxkw\n+ other\n- zWhistrel', '- Expected\n  ******\n+ other\n- ******'],
    [
      `${GREEN('- first part')}\n+ and\n${GREEN('- Tk4m-Xq9z-77')}`,
      `${GREEN('- ******')}\n+ and\n${GREEN('- ******')}`,
    ],
    [
      '+   "a": "xVqzjxkw\n- y\n  qKestmoor",\n+     "zWhistrel",',
      '+   "a": "******\n- y\n  ******",\n+     "******",',
    ],
    [
      `- x\u001b[7mVqzjxkw\u001b[27m\n- a\n${GREEN('+ qKestmoor')}`,
      `- ******\u001b[27m\n- a\n${GREEN('+ ******')}`,
    ],
    // One of them alone, a line that says more, and a page that is no comparison.
    ['- xVqzjxkw\n+ last', '- xVqzjxkw\n+ last'],
    ['- the xVqzjxkw\n+ zWhistrel too', '- the xVqzjxkw\n+ zWhistrel too'],
    ['  xVqzjxkw\n  and\n  zWhistrel', '  xVqzjxkw\n  and\n  zWhistrel'],
  ])
    assert.equal(maskText(text), want);
});

test('a long secret that a page says again in groups is it in an address too, as that writes a space', async () => {
  addSecret('tr4vq9zk2mw7');
  await typed('tr4vq9zk2mw7', async () => undefined);
  const link = '<a href="#TR4V%20Q9ZK%202MW7">to it</a>, 50% off';
  assert.equal(maskText(link), link);
  pageSays(() => link);
  assert.equal(maskText(link), '<a href="#******">to it</a>, 50% off');
  // A sign in it that is none of an address leaves the rest as it is.
  pageSays(() => '%E9 100% TR4V.Q9ZK.2MW7');
  assert.equal(maskText('for TR4V.Q9ZK.2MW7'), 'for ******');
});

test('a long secret that nobody typed is it in any text of a page, in capitals and in groups, and a short one is not', () => {
  addSecret('gx4n-t8wc-5rbz');
  addSecret('ab12-cd');
  pageSays(() => 'Yours: GX4N T8WC-5RBZ and AB12 CD');
  assert.equal(maskText('Yours: GX4N T8WC-5RBZ and AB12 CD'), 'Yours: ****** and AB12 CD');
});

test('what stands in a row on a page with a group of a long secret in each is that group, a letter or a word alone is not', async () => {
  addSecret('wd7kq3xp9rb2');
  await typed('wd7kq3xp9rb2', async () => undefined);
  const said = 'WD7K, Q3XP and 9RB2 or WD7KQ';
  pageSays(
    () => '',
    () => [['WD7K', 'then', 'Q3XP', '9RB2'], ['WD7K', 'Q3XP'], ['Open']],
  );
  assert.equal(maskText(said), said, 'not all of it, or with a word between');
  pageSays(
    () => '',
    () => [['Open', ' WD7K ', 'Q3XP', '', '9RB2', 'Drop']],
  );
  assert.equal(maskText(said), '******, ****** and ****** or ******Q');
  // One or two letters are in other words too.
  addSecret('hn5vjt8gys4e');
  await typed('hn5vjt8gys4e', async () => undefined);
  pageSays(
    () => '',
    () => [['HN', '5VJT8GYS', '4E']],
  );
  assert.equal(maskText('HN, 5VJT8GYS and 4E'), 'HN, ****** and 4E');
  assert.ok(maskMap().every(({ length }) => length > 2));
  // Of a text that holds a group beside words of its own the group alone is masked.
  addSecret('mz4ptk6wrc8d');
  await typed('mz4ptk6wrc8d', async () => undefined);
  pageSays(
    () => '',
    () => [['cut MZ4P', 'TK6W', 'RC8D']],
  );
  assert.equal(maskText('cut MZ4P'), 'cut ******');
  assert.equal(maskText('Open or Drop'), 'Open or Drop');
});

test('a page may write how a secret begins in another case', () => {
  assert.ok(begins('for ZQ7', 'zq7x-vault', 0) && begins('typed zq', 'ZQ7x-Vault', 0));
  assert.ok(begins('KEY KESTREL-MOON', 'kestrel-moon', 0), 'the whole of it in capitals no mask knows yet');
  assert.ok(!begins('for kestrel-moon', 'kestrel-moon', 0), 'the whole of it as it is, which the mask finds');
  const seen = new Map<string, number[]>();
  assert.deepEqual(
    ['for K', 'for KE', 'for KES'].map((t) => repeated(t, 'kestrel', seen)),
    [undefined, undefined, [1, 2, 3]],
  );
});

test('a text typed in plain that is kept secret after is heard again: how it begins is masked where a page repeated it', async () => {
  const type = async (text: string) => {
    await typed(text, async () => {});
    return Date.now();
  };
  const shown = (at: number, words: string, ...letters: string[]): [number, unknown][] =>
    letters.map((said) => [at, { text: `${words} ${said}` }]);
  let asked = 0;
  const hear = (...said: [number, unknown][][]) =>
    hearAgain(() => {
      asked++;
      return said.flat();
    });
  const before = Date.now() - 1000;
  const at = await type('Rx4-plain-tx');
  hear(shown(at, 'You typed', 'Rx4', 'Rx4-', 'Rx4-p'));
  assert.equal(asked, 0, 'nothing is heard again while none of it is a secret');
  addSecret('Rx4-plain-tx');
  assert.equal(maskText('Rx4-pl'), 'Rx4-pl');
  hear(shown(at, 'You typed', 'Rx4', 'Rx4-', 'Rx4-p'));
  assert.equal(maskText('Rx4-pl, Rx4, Rx'), '******, ******, Rx');
  hear(shown(at, 'You typed', 'Rx4'));
  assert.equal(asked, 1, 'once for each');
  // One that no page repeated: its words are the page's own.
  const harbour = (await type('Harbour-77')) + 1000;
  addSecret('Harbour-77');
  hear(shown(harbour, 'in', 'Harbour'), shown(harbour, 'by the', 'Harbour-side'));
  assert.equal(maskText('Harbour'), 'Harbour');
  // Nor one that stood there once the letters were in: a page read while they went in may show how far they were.
  const during = await type('Meadow-3151');
  addSecret('Meadow-3151');
  hear(shown(during + 1000, 'a', 'Meadow-3'));
  assert.equal(maskText('Meadow-3'), 'Meadow-3');
  const read = await type('Meadow-4262');
  addSecret('Meadow-4262');
  hear(shown(read, 'a', 'Meadow-4'));
  assert.equal(maskText('Meadow-4'), '******');
  // Of one that begins as a word the page had before it was typed, that word stays.
  const then = await type('Lantern123');
  addSecret('Lantern123');
  hear(shown(before, 'your', 'Lantern', 'Lantern123'), shown(then, 'for', 'Lante', 'Lantern1', 'Lantern12'));
  assert.equal(maskText('Lantern, Lantern1'), 'Lantern, ******');
});

test('a piece of a secret that a page shows is told as one, and what an earlier mask left of a secret is a secret', () => {
  const told: [string[], boolean][] = [];
  onSecret((values, part) => told.push([values, part]));
  addSecret('Tm8-orbit-55');
  maskAs('Tm8-orbit-55', 'TM8 ORBIT 55');
  maskAs('Tm8-orbit-55', 'Tm8-or');
  assert.deepEqual(told, [
    [['Tm8-orbit-55'], false],
    [['TM8 ORBIT 55'], false],
    [['Tm8-or'], true],
  ]);
  // What was kept of this one until now lost how the other begins.
  const kept = maskText('it is Tm8-orion-99');
  assert.equal(kept, 'it is ******ion-99');
  addSecret('Tm8-orion-99');
  assert.equal(maskText(kept), 'it is ******');
  assert.deepEqual(told.at(-1), [['Tm8-orion-99', '******ion-99'], false]);
});
