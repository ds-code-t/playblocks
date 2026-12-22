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

const turns = new WeakMap<Frame, number>();
const followed = new WeakSet<Page>();
/** How many documents a frame has gone through; a page's own session goes with it, whatever it shows. */
function turnOf(target: Page | Frame): number {
  if ('context' in target) return 0;
  const page = target.page();
  if (!followed.has(page)) {
    followed.add(page);
    page.on('framenavigated', (f) => turns.set(f, (turns.get(f) ?? 0) + 1));
  }
  return turns.get(target) ?? 0;
}

/** The session of a page or a frame, kept from one ask to the next; nothing where it has none of its own. */
export type KeptSessions = (target: Page | Frame) => Promise<CDPSession | undefined>;

/**
 * Sessions of one use, one for each page or frame asked for, opened once and never closed. A frame
 * that has gone to another document is asked again: it may have moved to a process of its own (another
 * site: an empty frame that gets its page later, a payment or a sign-in), or back to its page's, and
 * its session lives while it keeps a process of its own. `ready` makes a new session ready for its use
 * before it is handed out. Whoever listens to a frame's navigation asks once every listener has heard it.
 */
export function keptSessions(ready?: (cdp: CDPSession) => Promise<unknown>): KeptSessions {
  const kept = new WeakMap<Page | Frame, { session: Promise<CDPSession | undefined>; turn: number }>();
  const open = async (target: Page | Frame) => {
    try {
      const cdp = await openSession(target);
      await ready?.(cdp);
      return cdp;
    } catch {
      return undefined;
    }
  };
  const again = async (target: Page | Frame, old: Promise<CDPSession | undefined>) => {
    const cdp = await old;
    const lives = await cdp?.send('Target.getTargetInfo').catch(() => undefined);
    return lives ? cdp : open(target);
  };
  return (target) => {
    const turn = turnOf(target);
    let got = kept.get(target);
    if (got?.turn !== turn) {
      got = { session: got ? again(target, got.session) : open(target), turn };
      kept.set(target, got);
    }
    return got.session;
  };
}
