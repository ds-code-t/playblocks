// The one opener of a DevTools session. Every session PlayBlocks holds is opened here, so every call
// it makes is counted on the phrase (or the test) that makes it: each is a round trip, which is most
// of a step's time on a browser of another machine.
import type { CDPSession, Frame, Page } from '@playwright/test';
import { accountHere } from './own.ts';

/** Open a DevTools session of a page, or of a frame in a process of its own; it fails where there is none. */
export async function openSession(target: Page | Frame): Promise<CDPSession> {
  const context = 'context' in target ? target.context() : target.page().context();
  const cdp = await context.newCDPSession(target);
  const send = cdp.send as (...call: unknown[]) => Promise<unknown>;
  cdp.send = ((...call: unknown[]) => {
    accountHere().calls++;
    return send.apply(cdp, call);
  }) as CDPSession['send'];
  return cdp;
}
