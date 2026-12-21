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

/** Every observer class a browser has. */
const OBSERVERS = /\b(?:Mutation|Performance|Resize|Intersection|Reporting)Observer\b/;
/** A listener added, with the event it listens to when that is written out. */
const LISTENER = /\baddEventListener\s*\(\s*(?:(['"`])([\w-]+)\1)?/g;
/** Listening for a call to be given up is no listening to a page. */
const NOT_A_PAGE = new Set(['abort']);

/** Each line of a file that observes a page or listens to one. */
function observing(file: string, text: string): string[] {
  const out: string[] = [];
  text.split('\n').forEach((line, i) => {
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
      const found = observing(file, readFileSync(p, 'utf8'));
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

/** A page of a browser without DevTools, noting what is put into it. */
function plainPage(): { page: Page; did: string[]; answers: Map<string, unknown> } {
  const did: string[] = [];
  const answers = new Map<string, unknown>();
  const evaluate = async (source: string) => {
    did.push(`evaluate ${source.slice(0, 40)}`);
    for (const [part, value] of answers) if (source.includes(part)) return value;
    return undefined;
  };
  const page = {
    on: () => page,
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
    exposeBinding: async (name: string) => void did.push(`binding ${name}`),
    addInitScript: async () => void did.push('start script'),
    evaluate,
  };
  const frame = { evaluate };
  return { page: page as unknown as Page, did, answers };
}

test('a consumer can only ask the feed, and say what it types', () => {
  const feed = feedOf(plainPage().page);
  assert.deepEqual(Object.getOwnPropertyNames(Object.getPrototypeOf(feed)).sort(), [
    'changes',
    'constructor',
    'keep',
    'onRow',
    'perf',
    'secretTyped',
    'stamp',
    'whileTyping',
  ]);
  assert.deepEqual(Object.keys(feed), []);
});

test('where a browser has no DevTools the one observer runs in the page, and no stamp is given', async () => {
  const { page, did, answers } = plainPage();
  const feed = feedOf(page);
  assert.equal(feedOf(page), feed, 'one feed per page');
  assert.equal(await feed.stamp(), undefined, 'nothing tells from outside here: no reuse');
  await feed.keep('log');
  await feed.keep('log');
  assert.deepEqual(
    did.map((d) => d.replace(/^evaluate .*/, 'evaluate')),
    ['binding __pbFeedSend', 'start script', 'evaluate'],
  );
  await feed.keep('input');
  assert.equal(did.filter((d) => d.startsWith('binding')).length, 1, 'one way up, whatever the parts');
  answers.set(
    '.log(',
    JSON.stringify([
      { t: 5, el: 1, kind: 'appear', text: 'Saved', name: '', role: 'generic' },
      { t: 6, el: 2, kind: 'change', text: '', name: 'Code', role: 'textbox', value: 'hun' },
    ]),
  );
  assert.deepEqual(await feed.changes(0), [
    { t: 5, kind: 'appear', text: 'Saved', name: '', role: 'generic' },
    { t: 6, kind: 'change', text: '', name: 'Code', role: 'textbox', value: 'hun' },
  ]);
});

test('the observer is told when a secret is typed and when it is whole, and of no other text', async (t) => {
  const { page, did } = plainPage();
  const feed = feedOf(page);
  await feed.keep('log');
  setWatchMasker({
    mask: (s) => s.replaceAll('hunter2', '******'),
    typed: (text, type) => type(text.includes('hunter2')),
    withoutTyped: (v) => v,
  });
  t.after(() => setWatchMasker({ mask: (s) => s, typed: (_s, type) => type(false), withoutTyped: (v) => v }));
  const said = async (text: string) => {
    did.length = 0;
    await feed.whileTyping(text, async () => void did.push('typed'));
    return did.map((d) => /typing\(.*\)/.exec(d)?.[0] ?? d);
  };
  assert.deepEqual(await said('Ann'), ['typed']);
  assert.equal(feed.secretTyped, false);
  assert.deepEqual(await said('hunter2'), ['typing("hunter2")', 'typed', 'typing()']);
  assert.equal(feed.secretTyped, true);
  // Told that it is over also when the typing fails.
  did.length = 0;
  await assert.rejects(
    feed.whileTyping('hunter2', () => Promise.reject(new Error('gone'))),
    /gone/,
  );
  assert.match(did.at(-1)!, /typing\(\)/);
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
