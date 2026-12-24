// What waits with the mouse in hand while others want it: it looks first, is called off in vain, and is never given twice.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { MayWait } from '../driver/index.ts';
import { CalledOff, orCalledOff } from '../driver-browser/index.ts';
import { givenInTurn, lastTry } from './whenfree.ts';

/** Hands as an input is told of them, and whether it gave them back. */
const hands = (waited: boolean, wanted: boolean) => {
  const h = {
    waited,
    wanted: () => wanted,
    none: () => void (h.back = true),
    left: () => undefined,
    back: false,
  };
  return h;
};
/** A press that waits for its element so many ms, or till it is called off; `log`, what it did by then. */
const press =
  (ms: number, log = '') =>
  (waits: MayWait) =>
    orCalledOff(
      waits,
      ({ signal }) =>
        new Promise<void>((done, fail) => {
          setTimeout(done, ms);
          signal!.addEventListener('abort', () => fail(new Error(`This operation was aborted${log}`)));
        }),
    );
const DID = '\n  - attempting click action\n  - performing click action';

test('one that waited its turn looks first, and gives the hands back where its thing would not take it', async () => {
  for (const [waited, ready, given] of [
    [true, false, false],
    [true, true, true],
    // Nobody was there before it: its thing is as it was found.
    [false, false, true],
  ]) {
    const h = hands(waited!, false);
    let gave = false;
    const did = await givenInTurn(
      h,
      async () => ready!,
      async () => void (gave = true),
    );
    assert.deepEqual([did, gave, h.back], [given, given, !given]);
  }
});

test('one that waits in vain is called off where others want the hands, and only there', async () => {
  const wanted = hands(false, true);
  assert.equal(await givenInTurn(wanted, async () => false, press(5000)), false);
  assert.equal(wanted.back, true);
  for (const [h, ready] of [
    [hands(false, false), false],
    [hands(false, true), true],
  ] as const)
    assert.equal(await givenInTurn(h, async () => ready, press(300)), true);
  // Half a second is long for one whose thing is ready, whatever keeps it.
  assert.equal(await givenInTurn(hands(false, true), async () => true, press(5000)), false);
  assert.equal(await givenInTurn(hands(false, false), async () => true, press(800)), true);
  // What goes wrong by itself is said as it is.
  await assert.rejects(
    givenInTurn(
      hands(false, true),
      async () => false,
      () => Promise.reject(new Error('gone')),
    ),
    /gone/,
  );
});

test('one whose time is up is given a moment more, and says that it waited all that time', async () => {
  let had = 0;
  const late = (within: number) => {
    had = within;
    return Promise.reject(
      Object.assign(new Error(`click: Timeout ${within}ms exceeded.`), { name: 'TimeoutError' }),
    );
  };
  await assert.rejects(lastTry(4000, late), /^TimeoutError: click: Timeout 4000ms exceeded/);
  assert.equal(had, 1000);
  await assert.rejects(lastTry(300, late), /Timeout 300ms/);
});

test('the page is looked at only while a part of the input waits', async () => {
  let looks = 0;
  const ready = async () => {
    looks++;
    return true;
  };
  await givenInTurn(hands(false, true), ready, async (waits) => {
    await press(250)(waits);
    const then = looks;
    assert.ok(then > 0);
    // A long text goes in.
    await new Promise((r) => setTimeout(r, 300));
    assert.equal(looks, then);
  });
});

test('a press that was given by the time it is called off is given, and not done again', async () => {
  assert.equal(await givenInTurn(hands(false, true), async () => false, press(5000, DID)), true);
  /** Called off at once, with what Playwright says of it. */
  const says = (message: string, name = 'Error') =>
    orCalledOff(
      (act) => act(AbortSignal.abort()),
      () => Promise.reject(Object.assign(new Error(message), { name })),
    );
  await says(DID);
  await says(DID.replaceAll('click', 'dblclick'));
  // Another took it, and it is tried again: nothing was given.
  await assert.rejects(
    says(`${DID}\n  - <div> intercepts pointer events\n  - retrying click action`),
    CalledOff,
  );
  await assert.rejects(says('waiting for element to be visible, enabled and stable'), CalledOff);
  await assert.rejects(says('Timeout 5000ms exceeded', 'TimeoutError'), { name: 'TimeoutError' });
  await assert.rejects(
    orCalledOff(undefined, () => Promise.reject(new Error('gone'))),
    /gone/,
  );
});
