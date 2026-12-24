import assert from 'node:assert/strict';
import { test } from 'node:test';
import { maskedJson, maskedRecord } from './masked.ts';
import { beginningsOf, lettersToldOf, RUN_KEY, toldOf, ToldSecrets, wordsOf } from './told.ts';

/** Secrets as a worker tells of them, each word of one too: none of their letters. */
const told = (...values: string[]): ToldSecrets => {
  const t = new ToldSecrets();
  t.add({
    ...toldOf(values, values.flatMap(wordsOf)),
    beginnings: values.flatMap(beginningsOf),
    letters: lettersToldOf(values),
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
  const secrets = told('Kv7-abc-qZ', 'Kv7-abc', 'two words', 'é€😀x', 'correct horse\nbattery');
  const said = (text: string) => secrets.replaceIn(text, '*');
  for (const [text, want] of [
    ['Your code is Kv7-abc-qZ.', 'Your code is *.'],
    ['ID-Kv7-abc, pre_Kv7-abc_x €Kv7-abc% “Kv7-abc-qZ”', 'ID-*, pre_*_x €*% “*”'],
    ['Kv7-abcKv7-abc', '**'],
    ['Kv7-abc', '*'],
    ['of two words!', 'of *!'],
    ['of twowords!', 'of *!'],
    ['correct horsebattery, correcthorsebattery', '*, *'],
    ['a correct  horsebattery !', 'a * !'],
    ['?q=correct%20horse+battery&page=2 correct&nbsp;horse&nbsp;battery;', '?q=*&page=2 *;'],
    ['correcthorse', 'correcthorse'],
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
  // One told later, and one of two letters, are found too.
  secrets.add(toldOf(['Kv9-abc']));
  assert.equal(said('Kv9-abc, Kv7-abc'), '*, *');
  secrets.add({ hashes: toldOf(['zz']).hashes, sums: toldOf(['zz']).sums });
  assert.equal(said('a zz of Kv7-abc'), 'a * of *');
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
    [
      '\u001b[31m+ pre4929 zebra\u001b[39m\n\u001b[31m+ 5528end\u001b[39m\n\u001b[32m- x\u001b[39m',
      '+ pre******end\n- x',
    ],
    // Without its number in front, in a locator that Playwright suggests.
    ["1) <p>…</p> aka getByText('zebra 5528')", "1) <p>…</p> aka getByText('******')"],
    ['Kv7-abc-q…', 'Kv7-abc-q…'],
  ])
    assert.equal(secrets.maskIn(text), want);
  assert.equal(new ToldSecrets().maskIn('50%25'), '50%25');
  assert.deepEqual(beginningsOf('Kv7'), [], 'a value of three letters has no beginning to tell');
  assert.equal(beginningsOf('a value of twenty-odd letters').length, 4);
});

test('a text is masked by what is told of secrets however a file writes one, and what stands round it stays as it is', () => {
  const secrets = told(
    '4929 zebra 5528',
    'Fjord&Vex',
    "Mjol'rit",
    'Grz"olfin',
    'dom\\kestrel',
    'at%41\\x9',
    '&lt;',
  );
  const attr = (s: string) => s.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  const json = JSON.stringify({ a: 'Grz"olfin' });
  for (const [text, want] of [
    // A form's address, its words by themselves too, and one that Playwright cut.
    ['/find?q=4929+zebra+5528&n=a+b%2Fc', '/find?q=******&n=a+b%2Fc'],
    ['/in?to=%2Ffind%3Fq%3D4929%2Bzebra%2B5528%26n', '/in?to=%2Ffind%3Fq%3D******%26n'],
    ['/find?q=for+zebra+1 /find?q=for%20zebra%201', '/find?q=for+******+1 /find?q=for%20******%201'],
    [
      `waiting for request "https://a.test/${'x'.repeat(20)}?q=4929+zeb\u2026"`,
      `waiting for request "https://a.test/${'x'.repeat(20)}?q=******\u2026"`,
    ],
    // Markup, a locator in quotes, JSON in JSON and in an attribute.
    ['<b title="Fjord&amp;Vex &amp; Co">Fjord&#38;Vex</b>', '<b title="****** &amp; Co">******</b>'],
    ["getByText('to Mjol\\'rit').nth(1)", "getByText('to ******').nth(1)"],
    [`- text: ${JSON.stringify(json)}`, '- text: "{\\"a\\":\\"******\\"}"'],
    [`<i data-props="${attr(json)}">`, `<i data-props="${attr('{"a":"******"}')}">`],
    [encodeURIComponent(json), '%7B%22a%22%3A%22******%22%7D'],
    // What one goes on as past a written sign, by itself.
    // YAML in quotes, and white space that markup names.
    ["- text: 'to Mjol''rit now'", "- text: 'to ****** now'"],
    ['<b>4929&nbsp;zebra&nbsp;5528</b>', '<b>******</b>'],
    ["getByText('Mjol\\'x')", "getByText('******\\'x')"],
    ['"C:\\\\dom\\\\kestrel\\\\at%41\\\\x9"', '"C:\\\\******\\\\******"'],
    ['x &lt; y < z', 'x ****** y < z'],
  ])
    assert.equal(secrets.maskIn(text), want);
});

test('how a secret begins is masked where Playwright cut a text inside it, however that writes it', () => {
  const secrets = told(
    'Fjordkelp & Vexquill99 zorbat',
    'CORP\\Wyzgrel66',
    '\u9752\u3044\u9ce5\u306e\u79d8\u5bc6',
  );
  const pad = 'word '.repeat(6);
  assert.equal(secrets.maskIn(`<p>${pad}Fjordkelp &amp; Vexq\u2026</p>`), `<p>${pad}******\u2026</p>`);
  assert.equal(secrets.maskIn('at https://shop.test/CORP/Wyzgrel66/x'), 'at https://shop.test/******/x');
  assert.equal(
    secrets.maskIn('button "\u79c1\u305f\u3061\u9752\u3044\u9ce5\u306e\u2026"'),
    'button "\u79c1\u305f\u3061******\u2026"',
  );
});

test('a text is masked in a time that goes by its length, one of one long word too', () => {
  const secrets = told('Kv7-abc-qZ', 'hunter2', 'two words & more');
  const mask = (text: string) => secrets.maskIn(text);
  const N = 300_000;
  const words: Record<string, string> = {
    'a reply with no spaces': JSON.stringify(
      Array.from({ length: N / 40 }, (_, i) => ({ id: i, name: 'Ada', at: `x/y${i}` })),
    ),
    'a token': 'eyJhbGciOiJIUzI1NiIs'.repeat(N / 20),
    'a path': 'a/b.c-d/'.repeat(N / 8),
    'an address': '%C3%A9'.repeat(N / 6),
    "a form's address": 'a+b%2520'.repeat(N / 8),
    markup: '&amp;quot;'.repeat(N / 10),
    'quotes in quotes': '\\\\\\"'.repeat(N / 4),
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
  // Each part of a record that holds a value of the test's has names of the test's.
  for (const part of 'value before after original record attrs params query headers body rows'.split(' '))
    assert.deepEqual(maskedRecord({ [part]: [{ steps: 1 }], kept: { steps: 1 } }, steps), {
      [part]: [{ '******': 1 }],
      kept: { steps: 1 },
    });
  // Its own words that it is told apart by stay as its names do; those of a value do not.
  const words = (text: string) => text.replace(/\b(?:passed|save)\b/g, '******');
  assert.deepEqual(
    maskedRecord(
      {
        status: 'passed',
        events: [{ type: 'save', key: 'save', value: { status: 'passed', type: 'save' } }],
      },
      words,
    ),
    {
      status: 'passed',
      events: [{ type: 'save', key: '******', value: { status: '******', type: '******' } }],
    },
  );
  // What an app calls as PlayBlocks calls a hash is a secret where it is one as a whole.
  const hash = '0a1b2c3d4e5f6071';
  const known = (text: string) => text.replaceAll(hash, '******').replaceAll('608', '******');
  assert.deepEqual(maskedRecord({ body: { sig: hash, hash: '608add9beaa1' } }, known), {
    body: { sig: '******', hash: '608add9beaa1' },
  });
  assert.equal(
    maskedJson(`{"sig":"${hash}","img":"608add9beaa1"}`, known),
    '{"sig":"******","img":"608add9beaa1"}',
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

test('a name in JSON is none of what stands under the name before it', () => {
  assert.equal(
    maskedJson('{"frame":"608add9beaa1","608add9beaa1":1}', mask),
    '{"frame":"608add9beaa1","******add9beaa1":1}',
  );
});

test('a text of many millions of signs is masked as a short one is', () => {
  // The engine has room for some ten million places it may go back to: no pattern may keep one for each sign.
  const known = (text: string) => text.replaceAll('Zqfhxk-7731', '******');
  for (const signs of ['A', '\\"']) {
    const film = signs.repeat(20_000_000 / signs.length);
    const json = (key: string) => JSON.stringify({ film, key, n: 1 });
    assert.ok(maskedJson(json('Zqfhxk-7731'), known) === json('******'), `signs like ${signs}`);
  }
  const white = ' '.repeat(20_000_000);
  assert.ok(told('Zqfhxk-7731', 'two words').maskIn(`${white}Zqfhxk-7731`) === `${white}******`);
});

test('a number that is a secret as a whole is masked where it is long, and JSON that no reader takes as a text is', () => {
  const secrets = told('4929187655283071', '608', '20261223');
  const known = (text: string) => secrets.maskIn(text);
  assert.deepEqual(
    maskedRecord(
      { order: { card: 4929187655283071, of: [-20261223], n: 608 }, at: 49291876552830710 },
      known,
    ),
    { order: { card: '******', of: ['******'], n: 608 }, at: 49291876552830710 },
  );
  assert.equal(
    maskedJson(
      '{ "card": 4929187655283071, "n":608,"x":[20261223, 20261223.5, 120261223,2026122300] }',
      known,
    ),
    '{ "card": "******", "n":608,"x":["******", 20261223.5, 120261223,2026122300] }',
  );
  assert.equal(maskedJson('4929187655283071', known), '"******"');
  // As Java and Python write one.
  assert.equal(
    maskedJson('[-4929187655283071.00, 4929187655283071.05]', known),
    '["******", 4929187655283071.05]',
  );
  assert.equal(maskedJson("{ card: '4929187655283071', n: 608 }", known), "{ card: '******', n: ****** }");
  assert.equal(maskedJson('\ufeff{"n":608}', known), '\ufeff{"n":608}');
});

test('fields in a row that hold a secret together are known by its letters and digits, whatever signs part them', () => {
  const secrets = told('TR4V-8KQ2', '739146', 'a-b');
  assert.deepEqual(secrets.acrossFields(['x', 'tr4v', '', '8K Q2', 'end']), [1, 2, 3]);
  assert.deepEqual(secrets.acrossFields(['7', '3', '9', '1', '4', '6', '6']), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(secrets.acrossFields(['LIC-TR4V', '8KQ2']), [0, 1]);
  // In one alone it is found by itself, and a part of a word, or of fewer than four letters, is found by chance.
  assert.deepEqual(secrets.acrossFields(['TR4V-8KQ2', 'x']), []);
  assert.deepEqual(secrets.acrossFields(['xTR4V', '8KQ2', 'a', 'b']), []);
  assert.deepEqual(new ToldSecrets().acrossFields(['739', '146']), []);
});
