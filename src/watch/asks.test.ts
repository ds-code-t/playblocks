import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { countSent, followAsks } from './asks.ts';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const request = (url: string) => ({ url: () => url, postData: () => null });

/** A page that tells what it asks, and one text typed into it. */
function typedInto() {
  const page = Object.assign(new EventEmitter(), { isClosed: () => false });
  countSent(page as unknown as Page);
  const socket = new EventEmitter();
  page.emit('websocket', socket);
  let asked = 0;
  const follow = () =>
    followAsks(
      page as unknown as Page,
      (text) => text.includes('/find/hun'),
      () => asked++,
    );
  /** How long after the last letter the page has answered (ms). */
  const over = async (asks: ReturnType<typeof follow>) => {
    const t = Date.now();
    // Following a page keeps no process alive: the test does.
    const alive = setInterval(() => {}, 1000);
    await asks.answered().finally(() => clearInterval(alive));
    return Date.now() - t;
  };
  return { page, socket, follow, over, asked: () => asked };
}

test('a page that asks nothing is followed for a second', async () => {
  const { page, follow, over, asked } = typedInto();
  const took = await over(follow());
  assert.ok(took >= 950 && took < 1400, String(took));
  assert.equal(asked(), 0);
  for (const e of ['request', 'requestfinished', 'requestfailed', 'domcontentloaded'])
    assert.equal(page.listenerCount(e), 0, e);
});

test('what a page asks while it is typed into is waited for, and a moment for what it makes of it', async () => {
  const { page, follow, over, asked } = typedInto();
  const asks = follow();
  const early = request('/api');
  page.emit('request', early);
  page.emit('request', request('/api'));
  assert.equal(asked(), 1, 'told once');
  page.emit('requestfailed', early);
  setTimeout(() => page.emit('request', request('/poll')), 100); // the page's own, no letter's
  const late = request('/find/hun');
  setTimeout(() => page.emit('request', late), 200); // asked from a queue
  const took = over(asks);
  await wait(1300);
  page.emit('requestfinished', late);
  let done = false;
  void took.then(() => {
    done = true;
  });
  await wait(500);
  assert.equal(done, false, 'one of the two is open still');
  // A new document: nothing of the old one answers any more.
  page.emit('domcontentloaded');
  assert.ok((await took) < 2100);
});

test('a page that sends over a socket it holds open asked something', async () => {
  const { socket, follow, over, asked } = typedInto();
  socket.emit('framesent');
  const asks = follow();
  assert.equal(asked(), 0, 'what it sent before is no letter');
  socket.emit('framesent');
  await over(asks);
  assert.equal(asked(), 1);
});
