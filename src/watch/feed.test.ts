// The change feed is the one place a page is observed. The first tests read the source: an observer
// or a listener for a page's events anywhere else in the library fails them. The others hold the
// feed's handle to what a consumer may do (ask), and run the feed where a browser has no DevTools.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { feedMarksSource, feedOf, setWatchMasker } from './index.ts';

/** The feed's own files: its observer, and the feed, which hands another world the way to ask it. */
const FEED = ['src/watch/observer.ts', 'src/watch/feed.ts'];

/** Node's own observer, of the test's process: a file that takes it from Node and knows no page. */
const ofThisProcess = (text: string): boolean =>
  /import \{[^}]*\bPerformanceObserver\b[^}]*\} from 'node:perf_hooks'/.test(text) &&
  !/playwright/i.test(text);

/** Every observer class a browser has. */
const OBSERVERS = /\b(?:Mutation|Performance|Resize|Intersection|Reporting)Observer\b/;
/** A listener added, with the event it listens to when that is written out. */
const LISTENER = /\baddEventListener\s*\(\s*(?:(['"`])([\w-]+)\1)?/g;
/** Listening for a call to be given up is no listening to a page. */
const NOT_A_PAGE = new Set(['abort']);

/**
 * The one event that is held back and not heard: a paste tells the page itself what the browser would tell of its text,
 * and stops the browser's own word of it within the call that puts the text in.
 */
const HELD_BACK = "src/driver-browser/pasted.ts: addEventListener('input', hold, true);";

/** Each line of a file that observes a page or listens to one. */
function observing(file: string, text: string): string[] {
  const out: string[] = [];
  text.split('\n').forEach((line, i) => {
    if (`${file}: ${line.trim()}` === HELD_BACK) return;
    const listens = [...line.matchAll(LISTENER)].some((m) => !NOT_A_PAGE.has(m[2] ?? ''));
    if (OBSERVERS.test(line) || listens) out.push(`${file}:${i + 1}: ${line.trim().slice(0, 80)}`);
  });
  return out;
}

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'vendor' || e.name === 'fixtures') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) sourceFiles(p, out);
    else if (/\.(ts|mts|js|mjs)$/.test(e.name) && !/\.(test|e2e)\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

test('no library code observes a page or listens to one: only the change feed does', () => {
  const root = join(import.meta.dirname, '..', '..');
  const modules = JSON.parse(readFileSync(join(root, 'src', 'modules.json'), 'utf8')) as Record<
    string,
    { side: string }
  >;
  const stray: string[] = [];
  let own = 0;
  for (const [name, info] of Object.entries(modules)) {
    if (name === '$root' || info.side !== 'library') continue;
    for (const p of sourceFiles(join(root, 'src', name))) {
      const file = relative(root, p).split(sep).join('/');
      const text = readFileSync(p, 'utf8');
      if (ofThisProcess(text)) continue;
      const found = observing(file, text);
      if (FEED.includes(file)) own += found.length;
      else stray.push(...found);
    }
  }
  assert.ok(own > 0, 'the feed holds the one observer');
  assert.deepEqual(
    stray,
    [],
    'a page is observed by its change feed alone: ask it (feedOf, feedMarksSource in src/watch/index.ts)',
  );
});

test('the source check sees an observer or a listener put into a page', () => {
  const sample = [
    'new MutationObserver(() => n++).observe(document, { subtree: true });',
    'const Watch = globalThis.MutationObserver;',
    "document.addEventListener('input', bump, true);",
    'window.addEventListener(type, fn);',
    "new PerformanceObserver(keep).observe({ type: 'event' });",
    "signal.addEventListener('abort', stop, { once: true });",
    'const stamp = await feedOf(page).stamp();',
  ].join('\n');
  assert.deepEqual(
    observing('src/x/y.ts', sample).map((l) => Number(l.split(':')[1])),
    [1, 2, 3, 4, 5],
  );
});

/** A page of a browser without DevTools, noting what is put into it; `tell` is the way up. */
function plainPage(): {
  page: Page;
  did: string[];
  answers: Map<string, unknown>;
  tell: (row: object) => void;
} {
  const did: string[] = [];
  let up: (source: unknown, payload: string) => void = () => {};
  const answers = new Map<string, unknown>();
  const evaluate = async (source: string) => {
    did.push(`evaluate ${source.slice(0, 40)}`);
    for (const [part, value] of answers) if (source.includes(part)) return value;
    return undefined;
  };
  const page = {
    on: () => page,
    off: () => page,
    isClosed: () => false,
    url: () => 'https://desk.test/',
    mainFrame: () => frame,
    frames: () => [frame],
    context: () => ({
      browser: () => ({ browserType: () => ({ name: () => 'firefox' }) }),
      newCDPSession: async () => {
        throw new Error('no DevTools here');
      },
    }),
    exposeBinding: async (name: string, fn: typeof up) => {
      did.push(`binding ${name}`);
      up = fn;
    },
    addInitScript: async () => void did.push('start script'),
    evaluate,
  };
  const frame = { evaluate };
  const tell = (row: object) => up({ frame }, JSON.stringify(row));
  return { page: page as unknown as Page, did, answers, tell };
}

test('a consumer can only ask the feed, and say what it types', () => {
  const feed = feedOf(plainPage().page);
  assert.deepEqual(Object.getOwnPropertyNames(Object.getPrototypeOf(feed)).sort(), [
    'changedSince',
    'changes',
    'constructor',
    'goesIn',
    'keep',
    'nameOf',
    'newRoots',
    'onRow',
    'passed',
    'past',
    'perf',
    'ranSince',
    'secretFocus',
    'stamp',
    'tells',
    'trails',
    'whileTyping',
  ]);
  assert.deepEqual(Object.keys(feed), []);
});

test('where a browser has no DevTools the one observer runs in the page, and no stamp is given', async () => {
  const { page, did, answers, tell } = plainPage();
  const feed = feedOf(page);
  assert.equal(feedOf(page), feed, 'one feed per page');
  assert.equal(await feed.stamp(), undefined, 'nothing tells from outside here: no reuse');
  await feed.keep('log');
  await feed.keep('log');
  assert.deepEqual(
    did.map((d) => d.replace(/^evaluate .*/s, 'evaluate')),
    ['binding __pbFeedSend', 'start script', 'evaluate'],
  );
  await feed.keep('input');
  assert.equal(did.filter((d) => d.startsWith('binding')).length, 1, 'one way up, whatever the parts');
  answers.set(
    '.log(',
    JSON.stringify({
      doc: 'top',
      entries: [
        { t: 5, el: 1, kind: 'appear', text: 'Saved', name: '', role: 'generic' },
        { t: 6, el: 2, kind: 'change', text: '', name: 'Code', role: 'textbox', value: 'hun' },
      ],
    }),
  );
  assert.deepEqual(await feed.changes(0), [
    { t: 5, kind: 'appear', text: 'Saved', name: '', role: 'generic' },
    { t: 6, kind: 'change', text: '', name: 'Code', role: 'textbox', value: 'hun' },
  ]);
  // A document that goes sends what it kept, and what comes of it until it is gone in place of the rest.
  const left = (from: number, ...entries: object[]) =>
    tell({ kind: 'left', doc: 'before', from, t: 9, entries });
  left(0, { t: 1, el: 1, kind: 'appear', text: 'Hello', name: '', role: 'generic' });
  left(1, { t: 1, el: 1, kind: 'appear', text: 'Hello Ann', name: '', role: 'generic' });
  left(1, { t: 2, el: 2, kind: 'appear', text: 'Goodbye', name: '', role: 'generic' });
  const texts = async (since: number) => (await feed.changes(since)).map((e) => e.text || e.name);
  assert.deepEqual(await texts(0), ['Goodbye', 'Saved', 'Code']);
  left(2, { t: 3, el: 2, kind: 'change', text: 'Bye', name: '', role: 'generic' });
  assert.deepEqual(await texts(0), ['Bye', 'Saved', 'Code']);
  assert.deepEqual(await texts(4), ['Saved', 'Code']);
  // One that stays after all answers for itself.
  tell({
    kind: 'left',
    doc: 'top',
    from: 0,
    t: 9,
    entries: [{ t: 5, el: 1, text: 'Saved', name: '', kind: 'appear' }],
  });
  assert.deepEqual(await texts(4), ['Saved', 'Code']);
});

test('how the page stood is told of the pages there and of those that have gone, and no secret with it', async (t) => {
  const { page, answers, tell } = plainPage();
  const feed = feedOf(page);
  assert.equal(await feed.past(0), undefined, 'nobody kept it');
  await feed.keep('log');
  const masker = {
    mask: (s: string) => s.replaceAll('hunter2', '******'),
    pieces: (all: string[]) => all,
    without: (s: string) => s,
    typed: <T>(_s: string, type: () => Promise<T>) => type(),
    withoutTyped: <T>(v: T) => v,
    begins: () => false,
    repeated: () => undefined,
    follow: () => {},
  };
  setWatchMasker(masker);
  t.after(() => setWatchMasker({ ...masker, mask: (s) => s }));
  const doc = (name: string, ...states: object[]) => ({
    doc: name,
    top: true,
    from: 1,
    states: [{ el: 0, t: 5, is: '', has: [1] }, ...states],
  });
  // A page goes: all of it as it leaves, then what came or ended until it was gone.
  const left = (at: number, ...states: object[]) =>
    tell({ kind: 'stood', t: at, page: doc('before', ...states) });
  left(20, { el: 1, t: 5, is: '<html', has: [2] }, { el: 2, t: 5, is: '<p', has: ['Hello'] });
  left(25, { el: 2, t: 5, gone: 22, is: '<p', has: ['Hello'] }, { el: 2, t: 22, is: '<p', has: ['Goodbye'] });
  answers.set('.log(', JSON.stringify({ doc: 'here', entries: [] }));
  const field = (value: string) => `<input value="" data-pb-value="${value}"`;
  answers.set(
    '.stood(',
    JSON.stringify({
      ...doc('here'),
      states: [
        { el: 0, t: 30, is: '', has: [1] },
        { el: 1, t: 30, is: '<html', has: [2, 3] },
        { el: 2, t: 30, gone: 40, is: field('hunter2'), has: [] },
        { el: 2, t: 40, is: field('plain'), has: [] },
        { el: 3, t: 30, is: field('Ann'), has: [] },
      ],
    }),
  );
  const past = (await feed.past(10))!;
  assert.deepEqual(past.moments(10), [10, 22, 30, 40]);
  assert.match(past.at(10), />Hello</);
  assert.match(past.at(22), />Goodbye</);
  // A field that held a known secret tells nothing of what it holds, then or after.
  for (const at of [30, 40]) {
    assert.doesNotMatch(past.at(at), /hunter2|plain/);
    assert.match(past.at(at), /data-pb-value="\*{6}"[^>]*><input[^>]*data-pb-value="Ann"/);
  }
  assert.equal((await feed.past(27))!.at(30).includes('Goodbye'), false);
});

test('the observer is told when a secret is typed, when it is whole and when the page has answered', async (t) => {
  const { page, did, tell } = plainPage();
  const feed = feedOf(page);
  await feed.keep('log');
  const told: unknown[] = [];
  const none = {
    pieces: (t: string[]) => t,
    without: (s: string) => s,
    withoutTyped: <T>(v: T) => v,
    begins: () => false,
    repeated: () => undefined,
    follow: () => {},
  };
  setWatchMasker({
    ...none,
    mask: (s) => s.replaceAll('hunter2', '******'),
    typed: (text, type) =>
      type(
        text.includes('hunter2')
          ? {
              secrets: [{ text: 'hunter2', from: 0 }],
              tells: (words) => /hun(?!ter2)/.test(words),
              asked: () => told.push('asked'),
              answered: () => told.push('answered'),
              own: (letters) => told.push(letters),
              repeats: () => told.push('repeats'),
              holds: (text, all) => told.push(['holds', text, all]),
            }
          : undefined,
      ),
  });
  t.after(() => setWatchMasker({ ...none, mask: (s) => s, typed: (_s, type) => type() }));
  const said = () => did.map((d) => /\?\.(\w+\(.*)/.exec(d)?.[1] ?? d);
  did.length = 0;
  await feed.whileTyping('Ann', async () => void did.push('typed'));
  assert.deepEqual(said(), ['typed']);
  assert.equal(feed.tells('hun'), false, 'no secret was typed yet');
  did.length = 0;
  await feed.whileTyping('hunter2', async () => void did.push('typed'));
  assert.deepEqual(
    said().map((d) => d.slice(0, 12)),
    ['typing(0, [{', 'typed', 'typed()'],
    'the step goes on once the text is whole',
  );
  // No frame of this page said how it begins already. The page repeats it: the steps are told.
  tell({ kind: 'repeats', typing: 0 });
  assert.deepEqual(told.splice(0), [[0], 'repeats']);
  assert.equal(feed.tells('/find/hun'), true, 'whatever is written later of what went on then');
  // Typed again before the page has answered: it has once it answered both.
  await new Promise((r) => setTimeout(r, 300));
  await assert.rejects(
    feed.whileTyping('hunter2', () => Promise.reject(new Error('gone'))),
    /gone/,
  );
  assert.equal(said().at(-1), 'typed()', 'told that it is over also when the typing fails');
  const answers = () => said().filter((d) => d === 'answered()').length;
  while (told.length < 2) await new Promise((r) => setTimeout(r, 20));
  assert.equal(answers(), 0);
  while (told.length < 3) await new Promise((r) => setTimeout(r, 20));
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(answers(), 1);
});

test('the marks another world asks for are a function of one document', () => {
  const marks = new Function(`return ${feedMarksSource()}`)() as (doc: object) => {
    any: string;
    tree: string;
    turn: number;
  };
  // A document with no feed on it: every mark lasts this task.
  const heard: string[] = [];
  const doc = {
    addEventListener: (type: string) => void heard.push(type),
    dispatchEvent: (e: Event) => void heard.push(e.type),
  };
  const first = marks(doc);
  assert.equal(marks(doc), first, 'asked once a task');
  assert.equal(heard.length, 2);
  assert.notEqual(heard[0], heard[1], 'asked with one event, answered with another');
  assert.equal(first.any, `t${first.turn}`);
});
