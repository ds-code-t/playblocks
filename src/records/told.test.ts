import assert from 'node:assert/strict';
import { test } from 'node:test';
import { oneSpaced, WORD } from '../template/index.ts';
import { maskedJson, maskedRecord } from './masked.ts';
import { beginningsOf, hashSecret, RUN_KEY, sumOf, ToldSecrets } from './told.ts';

/** Secrets as a worker tells of them, each word of one of several too: none of their letters. */
const told = (...values: string[]): ToldSecrets => {
  const t = new ToldSecrets();
  const words = values.flatMap((v) => (/\s/.test(v) ? (v.match(WORD) ?? []) : []));
  const spaced = values.filter((v) => /\s/.test(v)).map(oneSpaced);
  t.add({
    hashes: [...values, ...words, ...spaced].map(hashSecret),
    sums: values.map(sumOf),
    spaced: spaced.map(sumOf),
    beginnings: values.flatMap(beginningsOf),
  });
  return t;
};

test('a secret told by its hash is found wherever it stands in a text, the longest first', (t) => {
  const had = process.env[RUN_KEY];
  process.env[RUN_KEY] = 'a key of this test';
  t.after(() => {
    if (had === undefined) delete process.env[RUN_KEY];
    else process.env[RUN_KEY] = had;
  });
  const secrets = told('Kv7-abc-qZ', 'Kv7-abc', 'two words', 'é€😀x');
  const said = (text: string) => secrets.replaceIn(text, '*');
  for (const [text, want] of [
    ['Your code is Kv7-abc-qZ.', 'Your code is *.'],
    ['ID-Kv7-abc, pre_Kv7-abc_x €Kv7-abc% “Kv7-abc-qZ”', 'ID-*, pre_*_x €*% “*”'],
    ['Kv7-abcKv7-abc', '**'],
    ['Kv7-abc', '*'],
    ['of two words!', 'of *!'],
    ['é€😀x.', '*.'],
    ['Kv7-ab kv7-abc', 'Kv7-ab kv7-abc'],
    ['', ''],
  ])
    assert.equal(said(text), want);
  assert.ok(secrets.has('Kv7-abc') && !secrets.has('Kv7'));
  // Two hundred of them over a page of the runner's own cost a fraction of a second.
  const many = told(...Array.from({ length: 200 }, (_, i) => `${i}`.padEnd(5 + i, 'xyz')));
  const page = 'the page of a failure, line by line '.repeat(3000);
  const t0 = performance.now();
  assert.equal(many.replaceIn(`${page}7xyzxyzxyzxy.`, '*').slice(-7), 'line *.');
  assert.ok(performance.now() - t0 < 1500, `${performance.now() - t0} ms`);
  // Another run's key tells nothing of them.
  process.env[RUN_KEY] = 'another';
  assert.equal(said('Kv7-abc'), 'Kv7-abc');
});

test('a text is masked by what is told of secrets: whole, in an address, by a word of one, and as Playwright cut it', () => {
  const secrets = told('Kv7-abc-qZ', 'p&s 1', 'https://a.test/kestrel', '4929 zebra 5528');
  for (const [text, want] of [
    ['CodeKv7-abc-qZ!', 'Code******!'],
    ['/find?q=Kv7%2Dabc%2DqZ&page=2', '/find?q=******&page=2'],
    ['{"a":"50% off","b":"p%26s%201"}', '{"a":"50% off","b":"******"}'],
    ['50%25 of it', '50%25 of it'],
    [`<p>${'word '.repeat(8)}Kv7-abc-q…</p>`, `<p>${'word '.repeat(8)}******…</p>`],
    // Of a beginning, as many letters are asked for as a few hashes tell.
    [`<p>${'word '.repeat(8)}Kv7-xbc-q…</p>`, `<p>${'word '.repeat(8)}Kv7-xbc-q…</p>`],
    // The words of one that was cut between two of them, and beside a line break written as two signs.
    ['it is "word zebra… 4929…"', 'it is "word ******… ******…"'],
    ['"then\\n4929 zebra 5528\\nword"', '"then\\n******\\nword"'],
    ['"then\\nzebra… or 5528\\nword"', '"then\\n******… or ******\\nword"'],
    // One that the page breaks over lines, as Playwright writes that, as it is, and in quotes.
    ['<p>then 4929\u21b5\u21c6zebra\u21b5  5528 end</p>', '<p>then ****** end</p>'],
    ['then 4929\n   zebra 5528\nend', 'then ******\nend'],
    ['"4929\\n zebra\\t5528"', '"******"'],
    // In a text with colours, as a check of the runner's own compares two: they go where one parts its letters.
    ['\u001b[32m+ 4929 zebra 5528\u001b[39m', '\u001b[32m+ ******\u001b[39m'],
    ['\u001b[32mze\u001b[7mbra\u001b[27m\u001b[39m', '******'],
    // Without its number in front, in a locator that Playwright suggests.
    ["1) <p>…</p> aka getByText('zebra 5528')", "1) <p>…</p> aka getByText('******')"],
    ['Kv7-abc-q…', 'Kv7-abc-q…'],
  ])
    assert.equal(secrets.maskIn(text), want);
  assert.equal(new ToldSecrets().maskIn('50%25'), '50%25');
  assert.deepEqual(beginningsOf('Kv7'), [], 'a value of three letters has no beginning to tell');
  assert.equal(beginningsOf('a value of twenty-odd letters').length, 4);
});

test('a text is masked in a time that goes by its length, one of one long word too', () => {
  const secrets = told('Kv7-abc-qZ', 'hunter2');
  const mask = (text: string) => secrets.maskIn(text);
  const N = 300_000;
  const words: Record<string, string> = {
    'a reply with no spaces': JSON.stringify(
      Array.from({ length: N / 40 }, (_, i) => ({ id: i, name: 'Ada', at: `x/y${i}` })),
    ),
    'a token': 'eyJhbGciOiJIUzI1NiIs'.repeat(N / 20),
    'a path': 'a/b.c-d/'.repeat(N / 8),
    'an address': '%C3%A9'.repeat(N / 6),
    'a stray sign': 'a%b'.repeat(N / 3),
    'a sign in front of a token': `50% ${'eyJhbGciOiJIUzI1NiIs'.repeat(N / 20)}`,
    'texts cut short': '…</p>'.repeat(N / 5),
    'tags cut short': '<b>More…>'.repeat(N / 3),
    dots: '.'.repeat(N),
  };
  for (const [what, word] of Object.entries(words)) {
    const t0 = performance.now();
    assert.equal(maskedRecord({ msg: `${word} hunter2` }, mask).msg, `${word} ******`, what);
    assert.ok(performance.now() - t0 < 3000, `${what}: ${performance.now() - t0} ms`);
  }
});

test('a secret beside a written line break is none of the pointers of PlayBlocks, and those stay beside one', () => {
  const secrets = told('4929 zebra 5528', '608');
  const said = (text: string) => maskedRecord({ text }, (t) => secrets.maskIn(t)).text;
  assert.equal(said('"then\\n4929 zebra 5528\\nword"'), '"then\\n******\\nword"');
  assert.equal(said('"in\\r4929 zebra 5528"'), '"in\\r******"');
  assert.equal(said('"at\\nn6081 and\\tr6085/e608 608"'), '"at\\nn6081 and\\tr6085/e608 ******"');
});

const mask = (text: string) => text.replaceAll('608', '******');

test('a record loses a secret of a few digits in its words, and keeps what it names things by', () => {
  const kept = {
    id: '20261222-060833-608f/pay-608abcde-r0',
    startedAt: '2026-12-22T06:08:33.608Z',
    at: 1797608608608,
    test: { id: '608bd6d76cc5c86926d1-52985d7ae17dc2e42608' },
    steps: [{ id: 't.spec.ts:608:a608cc1b1c0b', hash: 'a608cc1b1c0b' }],
    events: [
      { type: 'frame', frame: '608add9beaa1', acted: 'n608', name: 'covered by f608n12 at [608,1,2,3]' },
      { type: 'shot', img: 'f3be7b0b5608' },
      { ref: ['frame:608add9beaa1', 'img:f3be7b0b5608'], more: ['log.get r6085/e608 --around 3'] },
      { at: ['at f608n12/a.spec.ts:608:12 and (n608.ts:7)'] },
    ],
    attachments: [{ file: '../shots/f3be7b0b5608.png' }, { file: 'attachments/2-watch-608bd.ndjson' }],
  };
  assert.deepEqual(maskedRecord(kept, mask), kept);
  assert.deepEqual(
    maskedRecord({ msg: 'pin 608, order n6081', d: ['608'], entity: { id: '608' }, by: { n: 608 } }, mask),
    { msg: 'pin ******, order n6081', d: ['******'], entity: { id: '******' }, by: { n: 608 } },
  );
  // The names in a value are the test's, and a record's own are what it is read by, whatever a secret is.
  const steps = (text: string) => text.replaceAll('steps', '******').replaceAll('608', '******');
  assert.deepEqual(
    maskedRecord(
      {
        steps: [{ title: 'steps', value: { steps: 1, a: [{ 608: 2 }] } }],
        attrs: { by: { steps: { 'of steps': 3 } } },
        counts: { 'pin 608': 4, 'pin ******': 5, 'at 20261222-060833-608f': 6 },
      },
      steps,
    ),
    {
      steps: [{ title: '******', value: { '******': 1, a: [{ '******': 2 }] } }],
      attrs: { by: { '******': { 'of ******': 3 } } },
      counts: { 'pin ******': 4, 'pin ****** 2': 5, 'at 20261222-060833-608f': 6 },
    },
  );
  // A secret that is written like a pointer is a secret.
  const like = (text: string) => text.replaceAll('n1234567', '******').replaceAll('608add9beaa1', '******');
  assert.deepEqual(maskedRecord({ msg: 'of n1234567, frame:608add9beaa1' }, like), {
    msg: 'of ******, frame:******',
  });
});

test('a JSON file is masked text by text, and stays JSON written as it was', () => {
  const html = '<b data-pb-id=\\"n608\\" data-pb-box=\\"608,1,2,3\\">pin 608</b>';
  const json = `{\n  "dom": 608, "id" : "608", "frame": "608add9beaa1",\n  "big": 12345678901234567890,\n  "html": "${html}", "608": ["a\\n608"]\n}`;
  const want = `{\n  "dom": 608, "id" : "******", "frame": "608add9beaa1",\n  "big": 12345678901234567890,\n  "html": "${html.replace('pin 608', 'pin ******')}", "******": ["a\\n******"]\n}`;
  assert.equal(maskedJson(json, mask), want);
  assert.equal(
    maskedJson(json, (text) => text),
    json,
  );
});
