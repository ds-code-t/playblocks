// What a page asks its server while a text is typed into it. A page that asks at each key (a list of
// suggestions) is answered long after the last letter: only then does a list have what was typed. It may show
// then how a secret begins too, so the typing of one is over once the page has its answers and a moment to
// show them.
import type { Page, Request, WebSocket } from '@playwright/test';

/** What a page makes of an answer comes this long after it at most (ms). */
const TAIL_MS = 300;
/** An answer nothing tells of (over a stream it holds open, by a timer) comes this soon (ms). */
const LEAST_MS = 1000;
/** A request that stays open this long is no answer to a letter (ms). */
const MOST_MS = 10_000;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms).unref());

/** The sockets of each page, from its start: a frame sent on one is told by nothing else. */
const sent = new WeakMap<Page, { frames: number }>();

/** Count what a page sends over its sockets from now on. */
export function countSent(page: Page): void {
  if (sent.has(page)) return;
  const n = { frames: 0 };
  sent.set(page, n);
  page.on('websocket', (ws: WebSocket) => ws.on('framesent', () => n.frames++));
}

/** What a page asks from now on and has no answer to yet, of what `counts`, until it is stopped. */
export function openAsks(page: Page, counts: (r: Request) => boolean): { open(): boolean; stop(): void } {
  const open = new Set<Request>();
  const began = (r: Request) => void (counts(r) && open.add(r));
  const ended = (r: Request) => void open.delete(r);
  page.on('request', began);
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
  return {
    open: () => open.size > 0,
    stop() {
      page.off('request', began);
      page.off('requestfinished', ended);
      page.off('requestfailed', ended);
    },
  };
}

/**
 * Follow what a page asks from now on. `asked` is told once, when it asks: anything while the text is
 * typed, and after that what `tells` says holds a beginning (a page that asks from a queue).
 */
export function followAsks(
  page: Page,
  tells: (text: string) => boolean,
  asked: () => void,
): { answered(): Promise<void> } {
  const frames = sent.get(page)?.frames ?? 0;
  let typing = true;
  let any = false;
  let gone = false;
  const ask = () => {
    if (!any) asked();
    any = true;
  };
  const asks = openAsks(page, (r) => {
    if (!typing && !tells(`${r.url()} ${r.postData() ?? ''}`)) return false;
    ask();
    return true;
  });
  // A new document: nothing of the old one answers any more.
  const left = () => {
    gone = true;
  };
  page.on('domcontentloaded', left);
  return {
    /** The text is whole: resolves once the page has answered what it asked. */
    async answered() {
      typing = false;
      if ((sent.get(page)?.frames ?? 0) > frames) ask();
      const whole = Date.now();
      for (let until = whole + LEAST_MS; !gone && !page.isClosed(); ) {
        await sleep(50);
        const now = Date.now();
        if (asks.open()) until = Math.max(until, now + TAIL_MS);
        if (now >= Math.min(until, whole + MOST_MS)) break;
      }
      asks.stop();
      page.off('domcontentloaded', left);
    },
  };
}
