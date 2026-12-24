// A trace as Playwright writes it, small: rows, a page kept as a tree whose unchanged parts are named by
// where an earlier page has them, requests, files and pictures. It is without the secrets once it was
// masked, opens as before, and is masked again when more is told.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { MASK } from '../template/index.ts';
import { beginningsOf, lettersToldOf, toldOf, ToldSecrets, wordsOf } from './told.ts';
import { howFar, maskTrace, type TraceMasks } from './tracemask.ts';
import { openZip, zip } from './zip.ts';

const PAGE = `page@${'a'.repeat(32)}`;
const FRAME = `frame@${'b'.repeat(32)}`;
const GREY = Buffer.from('grey');
const sha1 = (of: string | Buffer) => createHash('sha1').update(of).digest('hex');

function masksOf(values: string[], more: Partial<TraceMasks> = {}): TraceMasks {
  const told = new ToldSecrets();
  told.add({
    ...toldOf(values, values.flatMap(wordsOf)),
    beginnings: values.flatMap(beginningsOf),
    letters: lettersToldOf(values),
  });
  return {
    words: (text) => told.maskIn(text),
    values: (text) => told.replaceIn(text, MASK),
    stretches: (text) => told.stretchesIn(text),
    begins: (text) => told.begins(text),
    together: (fields) => told.acrossFields(fields),
    attached: (text) => told.maskIn(text),
    now: new Map(),
    seen: [],
    watched: new Set(),
    told: false,
    grey: GREY,
    clean: new Set(),
    ...more,
  };
}

/** The rows of a page as it was at each moment, a picture taken 60 ms after each. */
const pages = (...html: unknown[]) =>
  html.flatMap((h, i) => [
    {
      type: 'frame-snapshot',
      snapshot: {
        callId: `call@${i}`,
        phase: 'after',
        pageId: PAGE,
        frameId: FRAME,
        html: h,
        timestamp: i * 100,
      },
    },
    { type: 'screencast-frame', pageId: PAGE, file: `screencast/${i}.jpeg`, timestamp: i * 100 + 60 },
  ]);
const begins = (origin: string) => ({ type: 'context-options', origin, wallTime: 1e6, monotonicTime: 0 });
const input = (value: string, more = {}) => ['INPUT', { __playwright_value_: value, id: 'f', ...more }];

/** When PlayBlocks saw a secret, by the trace's clock (it began at 1,000,000), and how long that may have been. */
const seenAt = (at: number, from = at, until = at) => ({
  at: 1e6 + at,
  from: 1e6 + from,
  until: 1e6 + until,
});

/** Write a trace of these rows and files, mask it, and read it back. */
function masked(
  t: TestContext,
  rows: object[],
  files: Record<string, string | Buffer>,
  masks: TraceMasks,
  file = join(tempDir(t, 'pb-trace-'), 'trace.zip'),
) {
  const lines = (all: object[]) => Buffer.from(all.map((r) => JSON.stringify(r)).join('\n'));
  const pictures = rows.flatMap((r) =>
    'file' in r ? [{ name: String(r.file), data: Buffer.from('seen') }] : [],
  );
  const others = Object.entries(files).map(([name, data]) => ({ name, data: Buffer.from(data) }));
  writeFileSync(
    file,
    zip([{ name: '0-trace.trace', data: lines([begins('library'), ...rows]) }, ...pictures, ...others]),
  );
  assert.notEqual(maskTrace(file, masks), undefined);
  return { file, ...readBack(file) };
}
function readBack(file: string) {
  const now = new Map(openZip(readFileSync(file))!.files.map((f) => [f.name, f.data().toString()]));
  const said = now.get('0-trace.trace')!.split('\n').slice(1);
  return {
    now,
    rows: said.map((l) => JSON.parse(l)),
    html: said
      .map((l) => JSON.parse(l).snapshot)
      .filter(Boolean)
      .map((snapshot) => JSON.stringify(snapshot.html)),
    /** Which pictures are left. */
    left: [...now].flatMap(([name, data]) => (data === 'seen' ? [Number(/\d+/.exec(name)![0])] : [])),
  };
}

test('the rows of a trace lose the secrets, and what Playwright finds its things by stays', (t) => {
  const masks = masksOf(['Kv7-abc-qZ', '5551234567', 'click']);
  const { rows, now } = masked(
    t,
    [
      {
        type: 'before',
        callId: 'click@1',
        class: 'Frame',
        method: 'click',
        pageId: PAGE,
        title: 'Fill "Kv7-abc-qZ"',
        params: { value: 'Kv7-abc-qZ', n: 5551234567, timeout: 200, map: { 'Kv7-abc-qZ': 1 } },
        stack: [{ file: '/click/a.ts', line: 1 }],
      },
      { type: 'log', callId: 'click@1', time: 5551234567, message: '  fill("Kv7-abc-qZ")' },
      {
        type: 'after',
        callId: 'click@1',
        endTime: 4,
        error: { message: 'no Kv7-abc-qZ', stack: 'Error: no Kv7-abc-qZ' },
        result: { value: { o: [{ k: 'Kv7-abc-qZ', v: { n: 5551234567 } }] } },
      },
      {
        type: 'console',
        text: 'saw Kv7-abc-qZ',
        args: [{ preview: '5551234567', value: 5551234567 }],
        location: { url: 'http://a.test/?k=Kv7%2Dabc%2DqZ', lineNumber: 7 },
      },
      { type: 'stdout', timestamp: 1, base64: Buffer.from('raw Kv7-abc-qZ caf\u00e9').toString('base64') },
    ],
    {
      '0-trace.network': `${JSON.stringify({ type: 'resource-snapshot', snapshot: { request: { method: 'click', url: '/api?token=Kv7-abc-qZ', headers: [{ name: 'authorization', value: `Basic ${Buffer.from('me:Kv7-abc-qZ').toString('base64')}` }], postData: { _file: 'resources/a.json' } } } })}\n`,
      '0-trace.stacks': '{"files":["click"]}',
      'resources/a.html': '<b class="click">Kv7-abc-qZ</b>',
      'resources/ws.jsonl': '{"type":"send","data":"{\\"k\\":\\"Kv7-abc-qZ\\"}"}\n',
      'resources/cut.jsonl': '{"type":"send","data":"a"}\n{"type":"receive","data":"Kv7-abc-qZ',
      'resources/latin.txt': Buffer.from('caf\u00e9 Kv7-abc-qZ', 'latin1'),
      'resources/two.txt': Buffer.from('\ufeffKv7-abc-qZ', 'utf16le'),
      'resources/p.png': Buffer.from([
        137,
        80,
        78,
        71,
        13,
        10,
        26,
        10,
        0,
        0,
        0,
        13,
        ...Buffer.from('Kv7-abc-qZ'),
      ]),
    },
    masks,
  );
  assert.deepEqual(rows[0], {
    type: 'before',
    callId: 'click@1',
    class: 'Frame',
    method: 'click',
    pageId: PAGE,
    title: `Fill "${MASK}"`,
    params: { value: MASK, n: MASK, timeout: 200, map: { [MASK]: 1 } },
    stack: [{ file: '/click/a.ts', line: 1 }],
  });
  assert.deepEqual(rows[1], {
    type: 'log',
    callId: 'click@1',
    time: 5551234567,
    message: `  fill("${MASK}")`,
  });
  assert.deepEqual(rows[2].error, { message: `no ${MASK}`, stack: `Error: no ${MASK}` });
  assert.deepEqual(rows[2].result, { value: { o: [{ k: MASK, v: { n: MASK } }] } });
  assert.deepEqual(rows[3].args, [{ preview: MASK, value: MASK }]);
  assert.deepEqual(rows[3].location, { url: `http://a.test/?k=${MASK}`, lineNumber: 7 });
  assert.equal(Buffer.from(rows[4].base64, 'base64').toString(), `raw ${MASK} caf\u00e9`);
  const { request } = JSON.parse(now.get('0-trace.network')!).snapshot;
  assert.deepEqual(request, {
    method: 'click',
    url: `/api?token=${MASK}`,
    headers: [{ name: 'authorization', value: `Basic ${MASK}` }],
    postData: { _file: 'resources/a.json' },
  });
  assert.equal(now.get('0-trace.stacks'), '{"files":["click"]}');
  assert.equal(now.get('resources/ws.jsonl'), `{"type":"send","data":"{\\"k\\":\\"${MASK}\\"}"}\n`);
  assert.equal(
    now.get('resources/cut.jsonl'),
    `{"type":"send","data":"a"}\n{"type":"receive","data":"${MASK}`,
  );
  for (const name of ['a.html', 'latin.txt', 'two.txt'])
    assert.doesNotMatch(now.get(`resources/${name}`)!.replaceAll('\0', ''), /Kv7/, name);
  assert.match(now.get('resources/p.png')!, /Kv7-abc-qZ/, 'a picture is no text');
});

test('a text of a page is masked where it stands, in pieces too, and each later page that names it is without it', (t) => {
  const { html, left } = masked(
    t,
    pages(
      ['HTML', {}, ['BODY', {}, ['P', { class: 'x' }, 'hello']]],
      // Which texts and elements an earlier page has is told by their number there, an element after what is in it.
      [
        'HTML',
        {},
        ['BODY', {}, [[1, 1]], ['P', {}, 'my Kv7-', ['B', {}, 'abc'], ['I', {}, ['U', {}, '-qZ!']]]],
      ],
      ['HTML', {}, ['BODY', {}, [[1, 6]], ['P', { 'data-k': 'Kv7-abc-qZ' }, 'more']]],
      [[1, 3]],
      ['HTML', {}, ['BODY', {}, [[4, 1]], ['P', { 'data-k': 'Kv7-abc-qZ' }, 'more']]],
      [[1, 3]],
      [[2, 3]],
    ),
    {},
    masksOf(['Kv7-abc-qZ']),
  );
  assert.equal(
    html[1],
    `["HTML",{},["BODY",{},[[1,1]],["P",{},"my ${MASK}",["B",{},"${MASK}"],["I",{},["U",{},"${MASK}!"]]]]]`,
  );
  assert.equal(html[2], `["HTML",{},["BODY",{},[[1,6]],["P",{"data-k":"${MASK}"},"more"]]]`);
  // It stood in sight on the second page, and on each that names that part of it: not on the last three.
  assert.deepEqual(left, [4, 5, 6]);
  // A style that writes the attribute into the page shows it.
  const drawn = masked(
    t,
    pages(['P', {}, 'x'], ['P', { 'data-k': 'Kv7-abc-qZ' }], ['P', {}, 'x'], ['P', {}, 'x']),
    { 'resources/a.css': 'p::before { content: attr(data-k) }' },
    masksOf(['Kv7-abc-qZ']),
  );
  assert.deepEqual(drawn.left, [2, 3]);
});

test('a field loses what it was typed so far, its letters in another order, and its part of a code', (t) => {
  const pin = { type: 'password' };
  const { html, now, left } = masked(
    t,
    pages(
      input('', pin),
      input('Kv7-a', pin),
      input('Kv7-abc-qZ', { ...pin, value: 'Kv7-abc-qZ' }),
      input('555', { id: 'phone' }),
      input('(555) 213-54', { id: 'phone', value: '(555) 213-54' }),
      input('(555) 123-4567', { id: 'phone' }),
      input('321', { id: 'amount' }),
      input('Kv7-ab', { id: 'typing', ...pin }),
      ['DIV', {}, input('7'), input('39'), input('146'), input('2', { id: 'many' })],
    ),
    { 'resources/a.txt': 'tel (555) 213-54' },
    masksOf(['Kv7-abc-qZ', '(555) 123-4567', '73-91-46']),
  );
  const values = html.map((h) => [...h.matchAll(/_value_":"([^"]*)"/g)].map((m) => m[1]).join());
  assert.deepEqual(values, ['', MASK, MASK, MASK, MASK, MASK, '321', MASK, `${MASK},${MASK},${MASK},2`]);
  assert.doesNotMatch(html.join(), /213|Kv7/);
  assert.equal(now.get('resources/a.txt'), `tel ${MASK}`);
  assert.deepEqual(left, [0, 1, 6], 'a password shows as dots');
});

test('a picture is grey from the page before one that shows a secret to the page after, and where one went in unseen', (t) => {
  const clean = ['P', {}, 'x'];
  const typed = (callId: string, startTime: number, title: string) => [
    { type: 'before', callId, startTime, class: 'Test', method: 'test.step', title, params: {} },
    { type: 'after', callId, endTime: startTime + 5 },
  ];
  const all = () => pages(clean, clean, ['P', {}, 'Kv7-abc-qZ'], clean, clean, clean, clean, clean, clean);
  const masks = masksOf(['Kv7-abc-qZ', 'two words']);
  assert.deepEqual(masked(t, all(), {}, masks).left, [0, 3, 4, 5, 6, 7, 8]);
  // A code that sent itself: no page after the step holds it.
  const unseen = masked(
    t,
    [...all(), ...typed('s', 505, 'enter "Kv7-abc-qZ" into the "Code" Textbox')],
    {},
    masks,
  );
  assert.deepEqual(unseen.left, [0, 3, 4, 6, 7, 8]);
  // PlayBlocks saw one between two calls.
  const seen = masked(t, all(), {}, masksOf(['Kv7-abc-qZ'], { seen: [seenAt(640)] }));
  assert.deepEqual(seen.left, [0, 3, 4, 5, 7, 8]);
  // A step round others is as long as they are, and a word of a secret is a word of the page's.
  const around = masked(
    t,
    [
      ...pages(clean, clean, ['P', {}, 'some words']),
      ...typed('s', 5, 'as Kv7-abc-qZ'),
      { type: 'before', callId: 'in', parentId: 's', startTime: 6, method: 'test.step', title: 'x' },
    ],
    {},
    masks,
  );
  assert.deepEqual(around.left, [0, 1, 2]);
  assert.match(around.html[2], /some \*{6}/);
  // A password is in the page after the step, where it shows as dots; and so it is once it was masked.
  const step = typed('s', 5, 'enter "Kv7-abc-qZ" into the "Password" Textbox');
  const dots = masked(
    t,
    [...pages(clean, ['DIV', {}, input('Kv7-abc-qZ', { type: 'password' })], clean), ...step],
    {},
    masks,
  );
  assert.deepEqual(dots.left, [0, 1, 2]);
  assert.notEqual(maskTrace(dots.file, masks), undefined);
  assert.deepEqual(readBack(dots.file).left, [0, 1, 2]);
  const inText = masked(
    t,
    [...pages(clean, ['P', { 'data-k': 'Kv7-abc-qZ' }, 'x'], clean), ...step],
    {},
    masks,
  );
  assert.notEqual(maskTrace(inText.file, masks), undefined);
  assert.deepEqual(readBack(inText.file).left, [0, 1, 2]);
  // Masked again as the run ends, for what a later test told, a trace loses no other picture.
  assert.notEqual(maskTrace(unseen.file, masks), undefined);
  assert.deepEqual(readBack(unseen.file).left, [0, 3, 4, 6, 7, 8]);
});

test('a file that a run changed is changed in its trace, and the code of an installed package is not looked through', (t) => {
  const was = Buffer.from('Kv7-abc-qZ as it was');
  const paths = ['/p/node_modules/x/a.js', '/p/t.spec.ts'];
  const { now } = masked(
    t,
    [
      {
        type: 'before',
        callId: 'a',
        startTime: 1,
        class: 'Test',
        method: 'hook',
        title: 'x',
        stack: paths.map((file) => ({ file, line: 1 })),
      },
      {
        type: 'after',
        callId: 'a',
        endTime: 2,
        attachments: [{ name: 'n', contentType: 'text/plain', file: `attachments/${sha1(was)}` }],
      },
    ],
    {
      [`attachments/${sha1(was)}`]: was,
      [`src/${sha1(paths[0])}.js`]: 'let abc = "Kv7-abc-qZ"',
      [`src/${sha1(paths[1])}.ts`]: 'let Kv7 = "Kv7-abc-qZ"',
    },
    masksOf(['Kv7-abc-qZ'], { now: new Map([[sha1(was), Buffer.from('as it is')]]) }),
  );
  assert.equal(now.get(`attachments/${sha1(was)}`), 'as it is');
  assert.equal(now.get(`src/${sha1(paths[0])}.js`), 'let abc = "Kv7-abc-qZ"');
  assert.equal(now.get(`src/${sha1(paths[1])}.ts`), `let Kv7 = "${MASK}"`);
});

test('a zip that is no trace, and a trace with no secret in it, stay as they are, and what is no zip is said to be none', (t) => {
  const file = join(tempDir(t, 'pb-trace-'), 'a.zip');
  const rows = { name: 'trace.trace', data: Buffer.from(`${JSON.stringify(begins('library'))}\n`) };
  for (const [bytes, read] of [
    [zip([{ name: 'a.txt', data: Buffer.from('Kv7-abc-qZ') }]), false],
    [zip([rows, { name: 'resources/a.txt', data: Buffer.from('plain') }]), false],
    [Buffer.from('no zip'), undefined],
  ] as const) {
    writeFileSync(file, bytes);
    assert.equal(maskTrace(file, masksOf(['Kv7-abc-qZ'])), read);
    assert.deepEqual(readFileSync(file), bytes);
  }
});

/** One more picture of a page, drawn at a time of its own. */
const picture = (at: number, more = {}) => ({
  type: 'screencast-frame',
  pageId: PAGE,
  file: `screencast/${at}.jpeg`,
  timestamp: at,
  ...more,
});

test('a page that let a secret go is drawn a little later, and Chrome says when it drew a picture', (t) => {
  const hot = ['P', {}, 'Kv7-abc-qZ'];
  const { left } = masked(
    t,
    [
      ...pages('a', hot, 'b', 'c'),
      picture(222),
      picture(249),
      picture(251),
      // Sent a while after it was drawn.
      picture(301, { frameSwapWallTime: 1e6 + 240 }),
      { ...picture(140), type: 'screenshot' },
      // Another page's own.
      { ...picture(141), pageId: `page@${'c'.repeat(32)}` },
    ],
    {},
    masksOf(['Kv7-abc-qZ'], { watched: new Set([`page@${'c'.repeat(32)}`]) }),
  );
  assert.deepEqual(
    left.sort((a, b) => a - b),
    [2, 3, 141, 251],
  );
});

test('what stands beside each other on a page with a part of a secret in each loses it, a sign or a group', (t) => {
  const signs = (tag: string, all: string, between = '') =>
    [...all].flatMap((c, i) => [...(i && between ? [between] : []), [tag, {}, c]]);
  const { html, left } = masked(
    t,
    pages(
      ['DIV', {}, ...signs('DIV', '739146')],
      ['DIV', {}, ['TABLE', {}, ['TR', {}, ['TD', {}, 'Ada'], ...signs('TD', '739146'), ['TD', {}, '8']]]],
      ['P', {}, 'Code ', ['B', {}, ...signs('SPAN', '739146', '\n ')], ' of 2'],
      [
        'UL',
        {},
        ['LI', {}, ['DIV', {}, 'LIC-Kv7a']],
        ['LI', {}, ['STYLE', {}, 'x{}'], ['P', {}, 'bcqZ']],
        ['LI', {}, '3'],
      ],
      // Something else between two, less than the whole, and two that each say more.
      ['UL', {}, ['LI', {}, '739'], ['LI', {}, '2'], ['LI', {}, '146']],
      ['UL', {}, ...signs('LI', '73914')],
      ['UL', {}, ['LI', {}, ['P', {}, 'a'], ['P', {}, '739']], ['LI', {}, '146']],
      ['UL', {}, ['LI', {}, `${'a '.repeat(31)}739`], ['LI', {}, '146']],
    ),
    {},
    masksOf(['739146', 'Kv7abcqZ']),
  );
  const texts = html.map((h) =>
    [...h.matchAll(/(?<=[,[])"((?:[^"\\]|\\.)*)"(?=[\],])/g)]
      .map((m) => m[1])
      .filter((x) => !/^[A-Z]+$/.test(x)),
  );
  assert.deepEqual(texts[0], Array(6).fill(MASK));
  assert.deepEqual(texts[1], ['Ada', ...Array(6).fill(MASK), '8']);
  assert.deepEqual(
    texts[2].filter((x) => x !== '\\n '),
    ['Code ', ...Array(6).fill(MASK), ' of 2'],
  );
  assert.deepEqual(texts[3], [MASK, 'x{}', MASK, '3']);
  assert.doesNotMatch(html.slice(4).join(), /\*/);
  assert.deepEqual(left, [4, 5, 6, 7]);
});

test('a text of a page says a card its own way, and a line of any length is looked through for a value in pieces', (t) => {
  const rows = Array.from({ length: 2000 }, (_, i) => ['SPAN', {}, `row ${i} of it `]);
  const { html } = masked(
    t,
    pages(
      ['P', { title: 'KV7 1234 ABQZ' }, 'Card 4168 2350 ', ['B', {}, '6383 6792'], '.'],
      ['PRE', {}, ...rows, ['I', {}, 'aKv7-12'], ['I', {}, '34-abqZb']],
      input('4168 2350 6383 6792'),
    ),
    {},
    masksOf(['4168235063836792', 'Kv7-1234-abqZ']),
  );
  assert.equal(html[0], `["P",{"title":"${MASK}"},"Card ${MASK}",["B",{},"${MASK}"],"."]`);
  assert.ok(html[1].endsWith(`["I",{},"a${MASK}"],["I",{},"${MASK}b"]]`), html[1].slice(-80));
  assert.match(html[2], /_value_":"\*{6}"/);
});

/** Calls of Playwright's own, one each 100 ms from 55 on, with what the log says of each. */
const typing = (...calls: [method: string, given: Record<string, string>][]) =>
  calls.flatMap(([method, params], i) => {
    const callId = `t@${i}`;
    const said = JSON.stringify(Object.values(params).at(-1));
    return [
      { type: 'before', callId, startTime: 55 + i * 100, class: 'Frame', method, pageId: PAGE, params },
      { type: 'log', callId, message: `  ${method}(${said})` },
      { type: 'after', callId, endTime: 95 + i * 100 },
    ];
  });

test('what a field holds is how far a secret was typed by then, and its last part may stand there for longer', () => {
  const typed = [{ from: 100, end: 200, parts: ['7', '39', '146'] }];
  for (const [at, held, want] of [
    [90, '7', false],
    [100, '7', true],
    [150, '39', true],
    [150, '7 39', true],
    [240, '73', true],
    [150, '14', false],
    [150, ' - ', false],
    [900, '146', true],
    [900, '7', false],
  ] as const)
    assert.equal(howFar(typed, at, held), want, `${held} at ${at}`);
});

test('a secret that a test types in parts goes from its calls, and from the fields and the pictures meanwhile', (t) => {
  const masks = masksOf(['739146', 'Kv7-abc-qZ']);
  const boxes = (...held: string[]) => [
    'DIV',
    {},
    ...held.map((v, i) => input(v, { id: `b${i}` })),
    input('8', { id: 'many' }),
  ];
  const code = [...'739146'];
  // A page after each call, the last of which sent the code.
  const seen = [0, 1, 2, 3, 4, 5].map((n) => boxes(...code.map((c, i) => (i < n ? c : ''))));
  const own = code.map((c, i) => ({
    type: 'before',
    callId: `o@${i}`,
    startTime: 55 + i * 100,
    class: 'Test',
    method: 'pw:api',
    title: `Fill "${c}"`,
    params: {},
  }));
  const filled = masked(
    t,
    [
      ...pages(input('7', { id: 'of its own' }), ...seen.slice(1), boxes('', '', '', '', '', ''), 'b', 'c'),
      ...typing(
        ...code.map((value): [string, Record<string, string>] => ['fill', { selector: '.b', value }]),
      ),
    ],
    {
      '1-trace.trace': [begins('testRunner'), ...own, { ...own[0], callId: 'x', title: 'Fill "12"' }]
        .map((r) => JSON.stringify(r))
        .join('\n'),
    },
    masks,
  );
  const calls = filled.rows.filter((r) => r.callId?.startsWith('t@'));
  assert.deepEqual(calls[0].params, { selector: '.b', value: MASK });
  assert.ok(calls.filter((r) => r.type === 'log').every((r) => r.message === `  fill("${MASK}")`));
  assert.deepEqual(
    filled.now
      .get('1-trace.trace')!
      .split('\n')
      .slice(1)
      .map((l) => JSON.parse(l).title),
    [...Array(6).fill(`Fill "${MASK}"`), 'Fill "12"'],
  );
  assert.match(filled.html[0], /_value_":"7"/, 'a field before any of it was typed');
  assert.doesNotMatch(filled.html.slice(1).join(), /_value_":"[^"*8]+"/);
  assert.deepEqual(filled.left, [6, 7, 8], 'the page after the last call has none');

  // A key at a time into one field, with others between: a key that is a name is no letter.
  const keys: [string, Record<string, string>][] = [...'Kv7-abc-qZ'].map((key) => [
    'keyboardPress',
    { key: key === 'K' ? 'Shift+K' : key },
  ]);
  keys.splice(4, 0, ['keyboardPress', { key: 'Shift' }]);
  const pressed = masked(
    t,
    [...pages('a', input('K'), input('Kv'), 'b'), ...typing(...keys, ['fill', { value: 'Kv' }])],
    {},
    masks,
  );
  const given = pressed.rows.flatMap((r) => (r.params ? [Object.values(r.params)[0]] : []));
  assert.deepEqual(given, [MASK, MASK, MASK, '-', 'Shift', MASK, MASK, MASK, '-', MASK, MASK, 'Kv']);
  assert.doesNotMatch(pressed.html.join(), /"Kv?"/);

  // Four groups, and the same letters where they are no secret.
  const groups = masked(
    t,
    [
      ...pages('a', 'Kv7-abc-qZ'),
      ...typing(
        ['type', { text: 'Kv7' }],
        ['type', { text: 'abcqZ' }],
        ['fill', { value: '7' }],
        ['fill', { value: '39' }],
      ),
    ],
    {},
    masks,
  );
  assert.deepEqual(
    groups.rows.flatMap((r) => (r.params ? [Object.values(r.params)[0]] : [])),
    [MASK, MASK, '7', '39'],
  );
});

test('a secret that only PlayBlocks saw is in the pictures between the pages it saw without it, and one that nobody saw in any', (t) => {
  const plain = () => pages('a', 'b', 'c', 'd', 'e', 'f');
  const seen = (...of: [number, number?, number?][]) =>
    masksOf(['Kv7-abc-qZ'], { seen: of.map((s) => seenAt(...s)) });
  // A closed shadow root, which Playwright's pages leave out.
  assert.deepEqual(masked(t, plain(), {}, seen([250, 120, 390])).left, [0, 4, 5]);
  assert.deepEqual(masked(t, plain(), {}, seen([250, 120, Infinity])).left, [0]);
  // Where a page of the trace has it before or after, the trace's own pages say how long.
  for (const at of [190, 210])
    assert.deepEqual(
      masked(t, pages('a', 'b', ['P', {}, 'Kv7-abc-qZ'], 'd', 'e', 'f'), {}, seen([at, 0, Infinity])).left,
      [0, 3, 4, 5],
    );
  // A page that no call of the trace has, a popup say.
  const popup = `page@${'d'.repeat(32)}`;
  const rows = (title: string) => [
    ...pages('a', ['P', {}, title], 'b', 'c'),
    ...[901, 902].map((at) => ({ ...picture(at), pageId: popup })),
  ];
  const ofPopup = (title: string, more: Partial<TraceMasks>) =>
    masked(t, rows(title), {}, masksOf(['Kv7-abc-qZ'], more)).left.filter((n) => n > 900);
  assert.deepEqual(ofPopup('x', { told: true }), []);
  assert.deepEqual(
    ofPopup('my Kv7-abc-qZ', { told: true, watched: new Set([popup]), seen: [seenAt(4000)] }),
    [901, 902],
  );
  assert.deepEqual(ofPopup('x', {}), [901, 902], 'a test that has no secret');
  assert.deepEqual(ofPopup('my Kv7-abc-qZ', {}), [], 'one whose trace held one');
});

test('what a trace writes in base64 is read back where it says so, and a text printed in two goes is one', (t) => {
  const b64 = (text: string) => Buffer.from(text).toString('base64');
  const back = (packed: string) => Buffer.from(packed, 'base64').toString();
  const { rows, now } = masked(
    t,
    [
      {
        type: 'before',
        callId: 'r',
        method: 'fulfill',
        params: { body: b64('{"k":"Kv7-abc-qZ"}'), isBase64: true },
      },
      {
        type: 'before',
        callId: 's',
        method: 'fulfill',
        params: { body: b64('Kv7-abc-qZ'), isBase64: false },
      },
      { type: 'log', callId: 'r', message: `  authorization: Basic ${b64('me:Kv7-abc-qZ')}` },
      { type: 'stdout', timestamp: 1, text: 'saw Kv7-' },
      { type: 'stderr', timestamp: 2, text: 'other' },
      { type: 'stdout', timestamp: 3, text: 'abc-qZ now' },
    ],
    {
      'resources/ws.jsonl': [2, 1]
        .map((opcode) => JSON.stringify({ type: 'send', opcode, data: b64('k Kv7-abc-qZ') }))
        .join('\n'),
    },
    masksOf(['Kv7-abc-qZ']),
  );
  assert.equal(back(rows[0].params.body), `{"k":"${MASK}"}`);
  assert.equal(back(rows[1].params.body), 'Kv7-abc-qZ', 'what does not say that it is base64');
  assert.equal(rows[2].message, `  authorization: Basic ${MASK}`);
  assert.deepEqual(
    rows.slice(3).map((r) => r.text),
    [`saw ${MASK}`, 'other', `${MASK} now`],
  );
  const frames = now
    .get('resources/ws.jsonl')!
    .split('\n')
    .map((l) => back(JSON.parse(l).data));
  assert.deepEqual(frames, [`k ${MASK}`, 'k Kv7-abc-qZ']);
});

test('what a page goes by, who names what in a trace, and what shows of a page, each by its kind', (t) => {
  const hex = 'c0ffee'.padEnd(32, '0');
  const stack = [{ file: '/two words/c0ffee.ts', function: 'two words' }];
  const masks = masksOf(['c0ffee', 'two words', 'Kv7-abc-qZ']);
  const { rows, html } = masked(
    t,
    [
      // A page's name is no text, wherever it is told; and where a call is in the code stays.
      { type: 'event', method: 'page', params: { frame: `frame@${hex}` } },
      {
        type: 'before',
        callId: 'a',
        method: 'x',
        params: { at: `at ${hex}` },
        stack,
      },
      ...pages(
        ['DIV', { class: 'two', id: 'words', title: 'two', 'aria-controls': 'words c0ffee' }, 'two'],
        [
          'HTML',
          {},
          ['HEAD', {}, ['STYLE', {}, 'two > b { color: red } /* c0ffee */'], ['TITLE', {}, 'c0ffee']],
          ['BODY', {}],
        ],
      ),
    ],
    {},
    masks,
  );
  assert.equal(rows[0].params.frame, `frame@${hex}`);
  assert.equal(rows[1].params.at, `at ${MASK}${'0'.repeat(26)}`);
  assert.deepEqual(rows[1].stack, stack);
  assert.equal(
    html[0],
    `["DIV",{"class":"two","id":"words","title":"${MASK}","aria-controls":"words ${MASK}"},"${MASK}"]`,
  );
  assert.match(html[1], /two > b \{ color: red \} \/\* \*{6} \*\/.*"TITLE",\{\},"\*{6}"/);

  /** The pictures left where a page shows this between two that show nothing: 0, 3 and 4 where it is in sight. */
  const left = (shown: unknown, more: object[] = []) =>
    masked(t, [...pages('a', 'b', shown, 'c', 'd'), ...more], {}, masks).left;
  const inSight = [0, 3, 4];
  const outOfSight = [0, 1, 2, 3, 4];
  const key = 'Kv7-abc-qZ';
  for (const [shown, want] of [
    [['HTML', {}, ['HEAD', {}, ['TITLE', {}, key]]], outOfSight],
    [['A', { href: `/?k=${key}` }, 'x'], outOfSight],
    [['IMG', { alt: key }], inSight],
    [['INPUT', { placeholder: key }], inSight],
    [['INPUT', { type: 'submit', value: key }], inSight],
    [['INPUT', { type: 'hidden', value: key }], outOfSight],
    [['DIV', {}, ['STYLE', { __playwright_style_sheet_: `p::before { content: "${key}" }` }]], inSight],
    [['DIV', {}, ['STYLE', {}, 'p::after { content: attr(data-k) }'], ['P', { 'data-k': key }]], inSight],
    [['DIV', {}, input('739', { type: 'password' }), 'two'], outOfSight],
  ] as const)
    assert.deepEqual(left(shown), want, JSON.stringify(shown));
  // A step's title below Playwright 1.52; and a frame of the page, read a little after it.
  const step = [
    {
      type: 'before',
      callId: 's',
      startTime: 255,
      class: 'Test',
      method: 'pw:api',
      apiName: `fill ${key}`,
      params: {},
    },
    { type: 'after', callId: 's', endTime: 260 },
  ];
  assert.deepEqual(left('x', step), [0, 1, 3, 4]);
  const [, , , , frame, ...rest] = pages('a', 'b', 'x', 'c', 'd');
  const { snapshot } = frame as { snapshot: object };
  const other = { ...snapshot, frameId: `frame@${'e'.repeat(32)}`, html: ['P', {}, key] };
  assert.deepEqual(
    masked(t, [...pages('a', 'b'), { ...frame, snapshot: other }, frame, ...rest], {}, masks).left,
    inSight,
  );
  // A code in boxes that show dots is in the page after the step that typed it.
  const boxes = ['DIV', {}, ...'739146'].map((v, i) =>
    i > 1 ? input(v as string, { type: 'password' }) : v,
  );
  const typed = [{ ...step[0], apiName: undefined, title: 'enter 739146', startTime: 155 }, step[1]];
  assert.deepEqual(
    masked(t, [...pages('a', 'b', boxes, boxes, boxes), ...typed], {}, masksOf(['739146'])).left,
    outOfSight,
  );
});

test('a file that a test attached is masked as what it was attached as, and is never known as one with no secret', (t) => {
  const asked: string[] = [];
  const masks = masksOf(['Kv7-abc-qZ'], {
    attached: (text, as) => {
      asked.push(`${as.name} ${as.contentType}`);
      return text.replace('Kv7-abc-qZ', 'attached');
    },
  });
  const attachments = ['one', 'none'].map((sha1) => ({ name: 'n', contentType: 'text/csv', sha1 }));
  const { now } = masked(
    t,
    [{ type: 'after', callId: 'a', endTime: 1, attachments, result: 'Kv7-abc-qZ' }],
    {
      'resources/one': 'my Kv7-abc-qZ',
      'resources/none': 'x y',
      'resources/two.txt': 'none',
      'resources/plain.csv': 'x',
    },
    masks,
  );
  assert.equal(now.get('resources/one'), 'my attached');
  assert.deepEqual(asked, ['n text/csv', 'n text/csv']);
  assert.equal(masks.clean.size, 2);
});
