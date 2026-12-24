// Which requests a page sends by itself, told by the way back Chrome gives of each: a poll in each way pages
// write one, beside what one click, one search or one failed call leads to.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type CallStack, PageAsks } from './again.ts';

/** A stack: its parts from the request's own back, each `how: function line, function line` (the innermost first). */
const stack = (...parts: string[]): CallStack | undefined => {
  const [first, ...rest] = parts;
  if (first === undefined) return undefined;
  const [, how, frames] = /^(?:([\w.<>]+): )?(.*)$/.exec(first)!;
  return {
    ...(how ? { description: how } : {}),
    callFrames: frames!.split(', ').map((f) => {
      const [name, line] = f.split(' ');
      return {
        functionName: name === '-' ? '' : name!,
        url: 'app.js',
        lineNumber: Number(line),
        columnNumber: 1,
      };
    }),
    parent: stack(...rest),
  };
};

/** Requests in their order, each its address and its stack, `ms` apart: which of them an input may have led to. */
const led = (sent: [url: string, ...stack: string[]][], ms = 400, quiet = 0): string => {
  const page = new PageAsks();
  return sent
    .map(([url, ...parts], i) => (page.led(stack(...parts)!, url, quiet, 10_000 + i * ms) ? 's' : '-'))
    .join('');
};

/** `n` rounds of a poll, each with one more turn on its way back. */
const rounds = (n: number, url: (i: number) => string, own: string, ...turn: string[]) =>
  Array.from({ length: n }, (_, i): [string, ...string[]] => [
    url(i),
    own,
    ...Array.from({ length: i }, () => turn).flat(),
  ]);

test("a poll is the page's own from its second round on", () => {
  const orders = () => '/orders';
  assert.equal(led(rounds(8, orders, 'poll 1', 'setTimeout: poll 2')), 's-------');
  // Through a helper, once the answer has come.
  assert.equal(
    led(rounds(8, orders, 'get 9, poll 1', 'setTimeout: - 2', 'Promise.then: poll 1')),
    's-------',
  );
  // As the answer comes, and one that says when it asks.
  assert.equal(led(rounds(8, orders, 'ask 1', 'Promise.then: ask 1')), 's-------');
  assert.equal(led(rounds(8, (i) => `/orders?_=17${i}`, 'poll 1', 'setTimeout: poll 2')), 's-------');
  // A library sends it, and what called that stands further back.
  assert.equal(
    led([
      ['/orders', 'send 50', 'Promise.then: request 40, poll 1, - 0'],
      ['/orders', 'send 50', 'Promise.then: request 40, poll 1', 'setTimeout: poll 2, - 0'],
      [
        '/orders',
        'send 50',
        'Promise.then: request 40, poll 1',
        'setTimeout: poll 2',
        'setTimeout: poll 2, - 0',
      ],
    ]),
    's--',
  );
  // A loop that waits gives no way back: the same call from the same place, once no input is given.
  const loop: [string, string, string] = ['/orders', 'loop 1', 'await: - 1'];
  assert.equal(led([loop, loop, loop]), 's--');
  assert.equal(led([loop, loop, loop], 400, Infinity), 'sss');
  // Once it was seen to go on by itself, no input makes it one's.
  const page = new PageAsks();
  const at = (now: number, quiet: number) => page.led(stack(loop[1], loop[2])!, loop[0], quiet, now);
  assert.deepEqual([at(1000, 0), at(1400, 0), at(1800, 1500)], [true, false, false]);
  // A timer that repeats, whatever input is given between two of its rounds, and one that says when it asks.
  const tick = (url: string): [string, ...string[]] => [url, 'tick 1', 'setInterval: start 2'];
  assert.equal(led([1, 2, 3].map(() => tick('/orders'))), 's--');
  assert.equal(
    led(
      [1, 2, 3].map((n) => tick(`/orders?at=${n}`)),
      400,
      Infinity,
    ),
    's--',
  );
  assert.equal(led(rounds(4, orders, 'draw 1', 'requestAnimationFrame: draw 2')), 's---');
  // Two addresses in turn, each asked as the answer to the other comes.
  assert.equal(
    led([
      ['/a', 'askA 1'],
      ['/b', 'askB 2', 'XHR: askA 1'],
      ['/a', 'askA 1', 'XHR: askB 2', 'XHR: askA 1'],
      ['/b', 'askB 2', 'XHR: askA 1', 'XHR: askB 2', 'XHR: askA 1'],
    ]),
    'ss--',
  );
});

test('what one input leads to is not', () => {
  // Calls in a row, one place for all of them too.
  assert.equal(
    led(['/a', '/b', '/c', '/d', '/e', '/f', '/g'].map((url, i) => [url, `save ${i}`])),
    'sssssss',
  );
  assert.equal(led([1, 2, 3, 4].map((p) => [`/orders?page=${p}`, 'allPages 1'])), 'ssss');
  assert.equal(
    led(
      [1, 2, 3, 4].map((p) => [`/orders?page=${p}`, 'next 1', ...Array(p - 1).fill('Promise.then: next 1')]),
    ),
    'ssss',
  );
  // A page that loads as it starts, and again a moment after a click.
  assert.equal(
    led([
      ['/orders', 'load 1, - 0'],
      ['/orders', 'load 1', 'setTimeout: onReload 5'],
    ]),
    'ss',
  );
  // Two at once, and two clicks.
  assert.equal(
    led(
      [
        ['/orders', 'load 1'],
        ['/orders', 'load 1'],
      ],
      5,
    ),
    'ss',
  );
  assert.equal(
    led(
      [
        ['/save', 'onSave 1'],
        ['/save', 'onSave 1'],
      ],
      400,
      10_300,
    ),
    'ss',
  );
  // The same page built for development: React tells who drew the button beside what ran.
  const drew = ['<button>: Row 30', '<Row>: List 20', '<List>: App 10', '<App>: - 0'];
  const drawn = (url: string, ...way: string[]): [string, ...string[]] => [url, 'load 1', ...way];
  const first = drawn('/orders', '<App>: - 0');
  assert.equal(led([first, drawn('/orders', ...drew)], 400, 10_300), 'ss');
  assert.equal(led([first, drawn('/orders', 'await: save 5', ...drew)], 400, 10_300), 'ss');
  // One place sends all of a library's requests: what is loaded again as the answer to a save comes.
  const all = (url: string, ...way: string[]): [string, ...string[]] => [url, 'send 1, issue 2', ...way];
  assert.equal(led([all('/list'), all('/save'), all('/list', 'XHR: send 1')]), 'sss');
  // A library that sets each wait as a timer that repeats, and a load put off to the next frame.
  const late = (url: string, by: string): [string, ...string[]] => [url, 'send 1', `${by}: later 2, typed 3`];
  assert.equal(led(['a', 'ab', 'abc'].map((q) => late(`/search?q=${q}`, 'setInterval'))), 'sss');
  assert.equal(led([late('/list', 'requestAnimationFrame')]), 's');
  // A search that waits until one has typed to the end: its timer is set again and again.
  const typed = (word: string, n: number): [string, ...string[]] => [
    `/search?q=${word}`,
    'search 1, late 2',
    ...Array(n).fill('setTimeout: late 3'),
    'setTimeout: typed 4',
  ];
  assert.equal(led([typed('a', 0), typed('ab', 1), typed('abcdefgh', 6), typed('ada', 2)]), 'ssss');
});

test("what is five turns away is not told as one input's, but for a timer set again", () => {
  const way = (n: number) => Array.from({ length: n }, (_, i) => `Promise.then: step${i} ${i}`);
  assert.equal(led([['/a', 'send 1', ...way(4)]]), 's');
  assert.equal(led([['/a', 'send 1', ...way(5)]]), '-');
  // A list read on by its last item, in one place: it goes on as a poll does.
  assert.equal(
    led(rounds(7, (i) => `/feed?after=${'abcdefg'[i]}x`, 'more 1', 'setTimeout: more 2')),
    'sssss--',
  );
});
