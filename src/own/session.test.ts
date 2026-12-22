// A frame's DevTools session lives as long as the frame keeps a process of its own: whoever keeps one
// has it taken again as the frame goes on, and only then.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CDPSession, Frame, Page } from '@playwright/test';
import { keptSessions } from './index.ts';

/** A page with one frame. `ownProcess` says where the frame's document runs now: in which process of its own, if any. */
function standIn() {
  const heard: ((f: unknown) => void)[] = [];
  let ownProcess: string | undefined;
  const opened: string[] = [];
  const newCDPSession = async (target: unknown) => {
    const process = target === frame ? ownProcess : 'page';
    if (!process) throw new Error('no session of its own');
    opened.push(process);
    return {
      send: async () => {
        if (target === frame && process !== ownProcess) throw new Error('closed');
        return {};
      },
    };
  };
  const context = () => ({ newCDPSession });
  const page = { context, on: (_e: string, fn: (f: unknown) => void) => void heard.push(fn) };
  const frame = { page: () => page };
  return {
    page: page as unknown as Page,
    frame: frame as unknown as Frame,
    opened,
    goes(process?: string) {
      ownProcess = process;
      for (const fn of heard) fn(frame);
    },
  };
}

test('a frame is asked again when it goes on, and keeps its session while it stays in one process', async () => {
  const { page, frame, opened, goes } = standIn();
  const made: CDPSession[] = [];
  const session = keptSessions(async (cdp) => made.push(cdp));
  assert.equal(await session(frame), undefined, "in the page's process it has none");
  assert.equal(await session(frame), undefined);
  goes('bank');
  const bank = await session(frame);
  assert.ok(bank);
  assert.equal(await session(frame), bank, 'asked once for one document');
  goes('bank');
  assert.equal(await session(frame), bank, 'another page of that site: the same process');
  goes();
  assert.equal(await session(frame), undefined);
  goes('bank 2');
  const again = await session(frame);
  assert.ok(again && again !== bank, 'on another site for the second time');
  const top = await session(page);
  goes('bank 3');
  assert.equal(await session(page), top, "a page's own goes with it");
  assert.deepEqual(opened, ['bank', 'bank 2', 'page']);
  assert.deepEqual(made, [bank, again, top], 'each made ready once');
});

test('two uses share no session, and one that cannot be made ready is none', async () => {
  const { page } = standIn();
  const [a, b] = [keptSessions(), keptSessions()];
  assert.notEqual(await a(page), await b(page));
  const refused = keptSessions(() => Promise.reject(new Error('no such domain')));
  assert.equal(await refused(page), undefined);
});
