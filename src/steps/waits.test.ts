// A wait waits for what its line says: the file, the answer or the loading mark it names, none, one of
// several or all of them, for as long as it says. What it says and nothing would heed is refused.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { withScope } from '../data/index.ts';
import type { PbError } from '../registry/index.ts';
import { profile } from '../settings/index.ts';
import { LineArrivals } from './arrivals.ts';
import { allActions, bindLine } from './bind.ts';
import { stepEngine } from './core.ts';
import { type StepAction, worksPage } from './grammar.ts';
import { runHooks, type HookKit } from './hooks.ts';
import { type Awaited, waitForThings } from './lists.ts';

const actionsOf = (line: string): StepAction[] => bindLine(line, stepEngine()).actions;
/** What a wait is, without what it is told by: its reading, and what is undefined in it. */
const wait = (line: string): Partial<StepAction> => {
  const { reading: _, word: _w, ...rest } = actionsOf(line)[0]!;
  return JSON.parse(JSON.stringify(rest)) as Partial<StepAction>;
};
const thing = (category: string, more: object = {}) => ({
  target: { exact: true, states: [], context: [], category, ...more },
});

test('a wait keeps the name of what it waits for', () => {
  for (const [line, want] of [
    ['wait for the Download', { download: true }],
    ['wait for a new Download', { download: true }],
    ['wait for the "report.csv" Download', { download: true, value: 'report.csv' }],
    ['wait for the {{name}} Download', { download: true, value: '{{name}}' }],
    [String.raw`wait for the /report-\d+\.csv/ Download`, { download: true, value: 're:report-\\d+\\.csv' }],
    ['wait for (the "report.csv" Download)', { download: true, value: 'report.csv' }],
    ['wait for the "/api/orders" Request', { net: 'await', value: '/api/orders' }],
    [String.raw`wait for the /orders\/\d+/ Request`, { net: 'await', value: 're:orders\\/\\d+' }],
    ['wait for the Loading', thing('Loading')],
    ['wait for the "Orders" Loading', thing('Loading', { text: 'Orders' })],
    ['wait for the "Orders" Spinner', thing('Loading', { text: 'Orders' })],
    [
      'wait for the Loading in the "A" Section',
      thing('Loading', {
        context: [
          { rel: 'in', target: { exact: true, states: [], context: [], category: 'Section', text: 'A' } },
        ],
      }),
    ],
    ['wait for no "Saving" Toast', { ...thing('Toast', { text: 'Saving' }), gone: true }],
  ] as [string, object][])
    assert.deepEqual(wait(line), want, line);
});

test('of several waited for, each keeps how many it says', () => {
  for (const [line, says] of [
    ['wait for no "A" Button and the "B" Button', ['no', undefined]],
    ['wait for the "B" Button and no "A" Button', [undefined, 'no']],
    ['wait for no "A" Button or 2 Rows', ['no', 2]],
    ['wait for 3 Rows and the "B" Button', [3, undefined]],
  ] as const) {
    const { items } = wait(line).lex!.query as { items: { quant?: string; count?: { n: number } }[] };
    assert.deepEqual(
      items.map((x) => x.quant ?? x.count?.n),
      says,
      line,
    );
  }
});

test('a time beside a wait is how long it waits, whatever it waits for', () => {
  for (const what of [
    'the Loading',
    'the "report.csv" Download',
    'the "/api" Request',
    'the "Upload" Step',
    'the "A" Button',
    'the "A" Button or the "B" Button',
    'no "Saving" Toast',
  ])
    assert.deepEqual(
      wait(`wait for ${what} or 20 seconds`),
      { ...wait(`wait for ${what}`), timeout: 20_000, orTime: true },
      what,
    );
});

test('what a wait would not heed is refused: one file, answer or step is waited for, by its name', () => {
  for (const line of [
    'wait for the 2nd Download',
    'wait for the Download #2',
    'wait for 2 "a.csv" Downloads',
    'wait for every Download',
    'wait for all of the Downloads',
    'wait for no Download',
    'wait for the first 2 Downloads',
    'wait for the "a.csv" Download and the "b.csv" Download',
    'wait for the "a.csv" Download or the "Failed" Text',
    'wait for the 2nd "/api" Request',
    'wait for every "Upload" Step',
  ])
    assert.throws(
      () => actionsOf(line),
      /one (Download|Request|Step) is waited for at a time, by its name/,
      line,
    );
  assert.throws(
    () => actionsOf('wait for the "a.csv" Download in the 2nd Tab'),
    /nothing reads what is said here/,
  );
});

test('the hook that waits for loading runs a line the grammar reads', async () => {
  const said: string[] = [];
  const kit = {
    kinds: new Set(['page']),
    sentence: async (t: string) => void said.push(t),
  } as unknown as HookKit;
  await withScope('test', 'hooks', async () => {
    profile({ whenever: { 'wait for loading': 'on' } });
    await runHooks('beforePhrase', { moment: 'beforePhrase', kind: 'phrase' }, kit);
  });
  assert.deepEqual(said, ['wait for the Loading']);
  assert.deepEqual(wait(said[0]!), thing('Loading'));
});

/** What shows on a page, one look after the other, and what a wait asks of each. */
const looks = (...shown: string[][]) => {
  let look = -1;
  return {
    async first(ts: Awaited[], every?: boolean): Promise<number | undefined> {
      look = Math.min(look + 1, shown.length - 1);
      const is = ts.map(({ thing: t, gone }) => shown[look]!.includes((t as { text: string }).text) !== gone);
      return every
        ? is.every(Boolean)
          ? ts.length - 1
          : undefined
        : is.includes(true)
          ? is.indexOf(true)
          : undefined;
    },
    count: () => look + 1,
  };
};

test('a wait for several ends when all are so, or one of them, each as its type says', async () => {
  const until = async (line: string, ...shown: string[][]) => {
    const page = looks(...shown);
    const [a] = actionsOf(line);
    return waitForThings(a!, page, 250).then(
      (r) => [r, page.count()],
      (e: PbError) => e.message,
    );
  };
  assert.deepEqual(await until('wait for the "A" Button and the "B" Button', ['A'], ['A', 'B']), [
    undefined,
    2,
  ]);
  assert.deepEqual(await until('wait for the "A" Button or the "B" Button', [], ['B']), [undefined, 2]);
  assert.deepEqual(await until('wait for none of (the "A" Button and the "B" Button)', ['A'], []), [true, 2]);
  assert.deepEqual(await until('wait for the "A" Loading', ['A', 'B'], ['B']), [true, 2]);
  // A loading mark is to be gone, and a text to be there.
  assert.deepEqual(await until('wait for the "A" Loading and the "Total" Text', ['A'], ['Total']), [
    undefined,
    2,
  ]);
  assert.equal(
    await until('wait for the "A" Button and the "B" Button', ['A']),
    'Button "B" did not appear: timed out after 250 ms',
  );
  assert.equal(
    await until('wait for the "A" Loading and the "Total" Text', ['A']),
    'Loading "A" is still there and Text "Total" did not appear: timed out after 250 ms',
  );
  assert.equal(
    await until('wait for the "A" Button or the "B" Button', []),
    'Button "A" or Button "B" did not appear: timed out after 250 ms',
  );
});

/** A page that answers requests, as far as a wait asks it, and the browser it is in, which says its answers. */
class FakePage extends EventEmitter {
  closed = false;
  /** Whether its browser has told of it: until then an answer names no page. */
  open = true;
  readonly browser: EventEmitter;
  constructor(browser = new EventEmitter()) {
    super();
    this.browser = browser;
  }
  isClosed = () => this.closed;
  context = () => this.browser;
  answer(...urls: string[]) {
    const frame = () => {
      if (!this.open) throw new Error('Frame for this navigation request is not available');
      return { page: () => this };
    };
    const request = () => ({ isNavigationRequest: () => !this.open });
    for (const url of urls)
      this.browser.emit('response', {
        url: () => url,
        status: () => 200,
        text: async () => `"${url}"`,
        frame,
        request,
      });
  }
  heard = () => [
    ...['download', 'close'].map((x) => this.listenerCount(x)),
    ...['page', 'response'].map((x) => this.browser.listenerCount(x)),
  ];
}
const pageOf = (p: FakePage) => p as unknown as Page;
const got = async (line: LineArrivals, wait: string, p: FakePage) =>
  ((await line.wait(actionsOf(wait)[0]!, pageOf(p), 50, undefined)) as { url: string }).url;

test('waits count from the last phrase that worked the page, and each takes one of its own', async () => {
  const p = new FakePage();
  const line = new LineArrivals();
  line.begins(pageOf(p), 'click the "Go" Button');
  p.answer('x/a?key=1', 'x/b', 'x/c');
  assert.equal(await got(line, 'wait for the "/b" Request', p), 'x/b');
  assert.equal(await got(line, 'wait for the "/a" Request', p), 'x/a?key=1');
  assert.equal(await got(line, 'wait for a Request', p), 'x/c');
  p.answer('x/d', 'x/e');
  line.begins(pageOf(p), 'click the "Next" Button');
  p.answer('x/f');
  assert.equal(await got(line, 'wait for a Request', p), 'x/f');
  // One that opens beside it is heard from its start: its own document is answered before it is told of.
  const next = new FakePage(p.browser);
  next.open = false;
  next.answer('x/itself');
  next.open = true;
  p.browser.emit('page', next);
  next.answer('x/own');
  assert.equal(await got(line, 'wait for the "/own" Request', next), 'x/own');
  assert.equal(await got(line, 'wait for a Request', next), 'x/itself');
  // One that no line worked or saw open is not.
  new FakePage(p.browser).answer('x/other');
  // A phrase that says a place of its own takes the waits after it there, until one works the line's page.
  line.begins(pageOf(next), 'click the "Get" Link in the 2nd Tab', pageOf(p));
  next.answer('x/there');
  p.answer('x/here');
  assert.equal(await got(line, 'wait for a Request', p), 'x/there');
  line.begins(pageOf(p), 'click the "Go" Button');
  p.answer('x/back');
  assert.equal(await got(line, 'wait for a Request', p), 'x/back');
  line.stop();
  assert.deepEqual(
    [p.heard(), next.heard()],
    [
      [0, 0, 0, 0],
      [0, 0, 0, 0],
    ],
  );
});

test('a wait for what does not come says what came, and when', async () => {
  const failed = async (come: (p: FakePage, line: LineArrivals) => void): Promise<PbError> => {
    const p = new FakePage();
    const line = new LineArrivals();
    line.begins(pageOf(p), 'click the "Go" Button');
    const waiting = got(line, 'wait for the "/orders" Request', p);
    come(p, line);
    const e = await waiting.then(
      () => assert.fail('it came'),
      (x: PbError) => x,
    );
    line.stop();
    assert.deepEqual(p.heard(), [0, 0, 0, 0]);
    return e;
  };
  const none = await failed(() => {});
  assert.equal(none.message.split('\n')[0], 'Request "/orders" did not come: timed out after 50 ms');
  assert.match(none.possibleCause ?? '', /counts from the last phrase of its line that worked the page/);
  const other = await failed((p) => p.answer('https://shop.test/users?token=abc'));
  assert.match(other.possibleCause ?? '', /another name: "https:\/\/shop\.test\/users" came/);
  const beside = await failed((p, line) => {
    const second = new FakePage(p.browser);
    line.begins(pageOf(second), 'click the "Get" Button in the 2nd Tab', pageOf(p));
    second.answer('x/orders');
    line.begins(pageOf(p), 'click the "Go" Button');
  });
  assert.match(
    beside.possibleCause ?? '',
    /it came to another Tab, that of click the "Get" Button in the 2nd Tab: a wait is for the Tab/,
  );
  const closed = await failed((p) => {
    p.closed = true;
    p.emit('close');
  });
  assert.match(closed.message, /did not come: the page was closed/);
  const p = new FakePage();
  const line = new LineArrivals();
  line.begins(pageOf(p), 'click the "Load" Button');
  p.answer('x/orders');
  line.begins(pageOf(p), 'click the "Next" Button');
  await assert.rejects(got(line, 'wait for the "/orders" Request', p), {
    possibleCause: /it came before click the "Next" Button: a wait counts from the last phrase/,
  });
});

test('a phrase works the page, or what comes next is not of its doing', () => {
  const works = (line: string) => allActions(actionsOf(line)).map((a) => worksPage(a));
  for (const line of [
    'click the "A" Button',
    'hover over the "A" Button',
    'enter "x" into the "A" Textbox',
    'press "Enter"',
    'navigate to "/x"',
    'reload the page',
    'run "Export"',
    'accept the Dialog',
    'set the "A" Textbox to "x"',
  ])
    assert.deepEqual(works(line), [true], line);
  for (const line of [
    'ensure the "A" Button is visible',
    'wait for the "A" Button',
    'wait for the Download',
    'save "5" as "x"',
    'get "5"',
    'set "x" to "5"',
    'log "x"',
    'take a screenshot',
    'given "x" is the "A" Button',
  ])
    assert.deepEqual(works(line), [false], line);
  assert.deepEqual(works('if the "B" Button is visible, click it'), [false, true]);
});

test('a file or an answer waited for takes a name, and one step does not', () => {
  for (const line of [
    'wait for the "a.csv" Download as "f"',
    'wait for the "/api" Request or 1 second as "f"',
  ])
    assert.deepEqual(actionsOf(line)[0]!.nameAs, { name: 'f', whole: true }, line);
  // What a name could not go to is refused as the line is read, before anything is waited for or pressed.
  for (const line of [
    'wait for the "Upload" Step as "s"',
    'wait for the "A" Button and the "B" Button as "s"',
    'click it as "s"',
    'accept the Dialog as "s"',
  ])
    assert.throws(() => actionsOf(line), /names the thing a step finds, and this step finds none/, line);
});
