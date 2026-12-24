// What PlayBlocks' own signals ring on, and what they leave alone.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Entry } from './entries.ts';
import {
  DEFAULT_SIGNALS,
  placesOf,
  scanLog,
  scanOwn,
  scanPictures,
  scanText,
  type SignalDef,
  whereProblem,
} from './signals.ts';
import type { Pic, ShotRow } from './shots.ts';

/** A white window, with these boxes black. */
function white(...black: [x: number, y: number, w: number, h: number][]): Pic {
  const [width, height] = [640, 360];
  const data = new Uint8Array(width * height * 4).fill(255);
  for (const [x, y, w, h] of black)
    for (let j = y; j < y + h; j++)
      for (let i = x; i < x + w; i++) data.fill(0, (j * width + i) * 4, (j * width + i) * 4 + 3);
  return { width, height, data };
}

test('a blank screen has nothing on it: a page of a few words is not one', () => {
  const pics: Record<string, Pic> = {
    first: white([10, 10, 200, 100]),
    blank: white(),
    words: white([20, 20, 60, 2], [20, 60, 90, 1]),
  };
  const rings = (...imgs: string[]) =>
    scanPictures(
      { 'blank-screen': DEFAULT_SIGNALS['blank-screen'] },
      imgs.map((img, i) => ({ img, st: i + 1, chg: 0.1 }) as ShotRow),
      (img) => pics[img],
      'end',
    ).hits.map((h) => h.st);
  assert.deepEqual(rings('first', 'words'), []);
  assert.deepEqual(rings('first', 'words', 'blank'), [3]);
  // Before the first step's picture there was nothing to lose.
  assert.deepEqual(rings('blank', 'words'), []);
});

/** A run on two pages: two steps on the orders, one of them inside another, and one on the basket. */
const RUN = [
  { id: 1, t: 0, k: 'test', msg: 'a test' },
  { id: 2, t: 10, k: 'step', st: 1, p: 1, msg: 'in the "Orders" Table:' },
  { id: 3, t: 20, k: 'step', st: 2, p: 2, msg: 'click the "Open" Button' },
  { id: 4, t: 21, k: 'phrase', st: 2, p: 3, msg: 'click', d: { own: { page: 'https://shop.test/orders' } } },
  { id: 5, t: 25, k: 'log', st: 2, p: 3, lvl: 'warn', msg: 'stock is low' },
  { id: 6, t: 40, k: 'step', st: 3, p: 1, msg: 'click the "Pay" Button' },
  { id: 7, t: 41, k: 'phrase', st: 3, p: 6, msg: 'click', d: { own: { page: 'https://shop.test/basket' } } },
  { id: 8, t: 45, k: 'log', st: 3, p: 6, lvl: 'warn', msg: 'stock is low' },
] as Entry[];

test('a certificate and a proxy are flagged by what the network said, never by what a line or a page quotes', () => {
  const rings = (k: Entry['k'], msg: string, d?: object) =>
    scanLog(DEFAULT_SIGNALS, [{ id: 1, t: 0, k, msg, ...(d ? { d } : {}) } as Entry], 'end')
      .map((h) => h.sig)
      .filter((s) => s === 'certificate' || s === 'proxy');
  for (const [k, msg, sig] of [
    ['net', 'GET https://x.test/api net::ERR_CERT_AUTHORITY_INVALID', 'certificate'],
    ['console', 'Failed to load resource: net::ERR_CERT_DATE_INVALID', 'certificate'],
    ['error', 'Error: page.goto: net::ERR_PROXY_CONNECTION_FAILED at https://x.test/', 'proxy'],
    ['error', 'Error: apiRequestContext.get: self-signed certificate', 'certificate'],
    ['log', 'likely root cause (proxy): the proxy asked for a login', 'proxy'],
  ] as const)
    assert.deepEqual(rings(k, msg), [sig], msg);
  // A call that came back with an error says it in its reply, which a text that says the same is not.
  const reply = { status: 0, error: 'apiRequestContext.fetch: self-signed certificate', ms: 4 };
  assert.deepEqual(rings('save', 'save bare to test', { value: reply }), ['certificate']);
  assert.deepEqual(rings('save', 'save x to test', { value: JSON.stringify(reply) }), []);
  for (const [k, msg] of [
    ['step', 'ensure the 1st Cell is "net::ERR_CERT_DATE_INVALID"'],
    ['error', 'PbError: Cell #1 is "certificate has expired", not "407 Proxy Authentication Required"'],
    ['net', 'GET https://x.test/api net::ERR_NAME_NOT_RESOLVED'],
  ] as const)
    assert.deepEqual(rings(k, msg), [], msg);
});

test('a signal is flagged only where its `where` says: on an address, in a step or one inside it', () => {
  const places = placesOf(RUN);
  const at = (where: SignalDef['where']) => {
    const of = (on: SignalDef['on']) => ({ x: { about: 'x', on, ...(where ? { where } : {}) } });
    const shots = [1, 2, 3].map((st) => ({ st, at: st * 16, img: 'white', chg: 1 }) as ShotRow);
    const texts = [
      { st: 2, t: 22, text: 'Stock is low' },
      { st: 3, t: 42, text: 'Stock is low' },
    ];
    const phrases = [
      { own: { ms: 900, parts: {}, calls: 1 }, page: 'https://shop.test/orders', st: 2 },
      { own: { ms: 900, parts: {}, calls: 1 }, page: 'https://shop.test/basket', st: 3 },
    ];
    return [
      scanLog(of({ log: { text: "'stock is low'" } }), RUN, 'end', places)[0]?.st,
      scanText(of({ text: ["'stock is low'"] }), texts, 'end', places)[0]?.st,
      scanPictures(of({ blank: 0.9 }), shots, () => white(), 'end', undefined, places).hits[0]?.st,
      scanOwn(of({ own: { ms: 500 } }), { phrases, heap: [], before: [] }, 'end', places)[0]?.st,
    ];
  };
  assert.deepEqual(at(undefined), [2, 2, 2, 2]);
  // The first place that fits is flagged, not the first place alone.
  assert.deepEqual(at({ url: '/basket' }), [3, 3, 3, 3]);
  assert.deepEqual(at({ step: '/Pay|Ship/' }), [3, 3, 3, 3]);
  assert.deepEqual(at({ step: "'orders'" }), [2, 2, 2, 2]);
  assert.deepEqual(at({ url: '/orders', step: '"Pay"' }), [undefined, undefined, undefined, undefined]);
  // Where nothing tells the address, a signal of one address is not flagged.
  const bare = scanLog(
    { x: { about: 'x', on: { log: { text: 'low' } }, where: { url: 'shop' } } },
    RUN,
    'end',
  );
  assert.deepEqual(bare, []);
  assert.equal(whereProblem({ url: '/basket' }), undefined);
  for (const wrong of [{}, { page: '/basket' }, { url: 3 }, 'basket'])
    assert.match(whereProblem(wrong) ?? '', /^where is \{ url:/, JSON.stringify(wrong));
});

test('a signal is not looked for in a phrase it was switched off for, nor in a step inside that one', () => {
  const low = { low: { about: 'x', on: { log: { text: "'stock is low'" } } } };
  const other = { other: low.low };
  const off = (n: number, name = 'low') =>
    RUN.map((e) => (e.id === n ? { ...e, d: { ...(e.d as object), off: [name] } } : e)) as Entry[];
  const first = (log: Entry[], of: Record<string, SignalDef> = low) =>
    scanLog(of, log, 'end', placesOf(log))[0]?.st;
  assert.equal(first(RUN), 2);
  assert.equal(first(off(4)), 3, 'the next place it shows is the one that counts');
  assert.equal(first(off(4), other), 2, 'another signal is looked for as ever');
  // A step with no phrase of its own is as the one around it; within a step, a phrase is as it said itself.
  const nested = [
    ...off(4),
    { id: 9, t: 26, k: 'step', st: 4, p: 3, msg: 'plain code' },
    { id: 10, t: 27, k: 'log', st: 4, p: 9, lvl: 'warn', msg: 'stock is low' },
  ] as Entry[];
  assert.equal(first(nested.filter((e) => e.id !== 8)), undefined);
  const later = [...off(4), { id: 11, t: 30, k: 'phrase', st: 2, p: 3, msg: 'then log', d: {} }] as Entry[];
  assert.equal(first(later), 2, 'a line gave it back before the log line came');
});
