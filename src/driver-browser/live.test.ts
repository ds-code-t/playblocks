// The pictures Chrome sends as the page changes start even when they are asked for while the page is
// on its way to another address: Chrome refuses then, and only then they are asked for again.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Page } from '@playwright/test';
import { screenPictures, smallPicture } from './index.ts';

type Heard = (event: object) => void;

/** A page whose DevTools session refuses a screencast `refusals` times, then sends one picture for each start. */
function pageRefusing(refusals: number, message: string) {
  const asked: string[] = [];
  let heard: Heard | undefined;
  const frame = {
    data: Buffer.from('a picture').toString('base64'),
    sessionId: 1,
    metadata: { deviceWidth: 160 },
  };
  const cdp = {
    on: (event: string, fn: Heard) => {
      if (event === 'Page.screencastFrame') heard = fn;
    },
    off: () => {
      heard = undefined;
    },
    send: async (method: string) => {
      asked.push(method);
      if (method !== 'Page.startScreencast') return {};
      if (refusals-- > 0) throw new Error(`Protocol error (Page.startScreencast): ${message}`);
      // A message of its own, before the answer: Chrome's first picture may come that soon.
      await Promise.resolve();
      heard?.(frame);
      return {};
    },
  };
  const page = { isClosed: () => false, context: () => ({ newCDPSession: async () => cdp }) };
  return {
    page: page as unknown as Page,
    asked,
    starts: () => asked.filter((m) => m === 'Page.startScreencast').length,
  };
}

const LEAVING = 'Not attached to an active page';

test('a screen asked for as the page leaves starts once the next page stands, and keeps its first picture', async () => {
  const { page, asked, starts } = pageRefusing(3, LEAVING);
  const got: Buffer[] = [];
  const stop = await screenPictures(page, (p) => got.push(p.jpeg));
  assert.equal(starts(), 4);
  assert.deepEqual(got.map(String), ['a picture']);
  await stop();
  assert.equal(asked.at(-1), 'Page.stopScreencast');
});

test('any other refusal is said at once, and one small picture gives up when its time is over', async () => {
  const none = pageRefusing(1, 'no screencast here');
  await assert.rejects(
    screenPictures(none.page, () => {}),
    /no screencast here/,
  );
  assert.equal(none.starts(), 1);
  // Asked again after a refusal, it starts afresh.
  await (await screenPictures(none.page, () => {}))();
  assert.equal(none.starts(), 2);
  const leaving = pageRefusing(1000, LEAVING);
  const t = Date.now();
  assert.equal(await smallPicture(leaving.page, 200), undefined);
  assert.ok(Date.now() - t < 1000);
});
