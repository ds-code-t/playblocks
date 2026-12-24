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
import { maskTrace, type TraceMasks } from './tracemask.ts';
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
    grey: GREY,
    clean: new Set(),
    ...more,
  };
}

/** The rows of a page as it was at each moment, a picture taken 10 ms after each. */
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
    { type: 'screencast-frame', pageId: PAGE, file: `screencast/${i}.jpeg`, timestamp: i * 100 + 10 },
  ]);
const begins = (origin: string) => ({ type: 'context-options', origin, wallTime: 1e6, monotonicTime: 0 });
const input = (value: string, more = {}) => ['INPUT', { __playwright_value_: value, id: 'f', ...more }];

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
  assert.equal(maskTrace(file, masks), true);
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
  // PlayBlocks saw one between two calls (the trace began at 1,000,000 by the clock).
  const seen = masked(t, all(), {}, masksOf(['Kv7-abc-qZ'], { seen: [1e6 + 640] }));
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
