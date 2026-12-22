// What a page asks while a secret is typed into it. A page that asks its server at each key (a list of
// suggestions) is answered long after the last letter, and may then show how the secret begins; so
// the typing is over once the page has its answers and a moment to show them.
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

/**
 * Follow what a page asks from now on. `asked` is told once, when it asks: anything while the text is
 * typed, and after that what `tells` says holds a beginning (a page that asks from a queue).
 */
export function followAsks(
  page: Page,
  tells: (text: string) => boolean,
  asked: () => void,
): { answered(): Promise<void> } {
  const open = new Set<Request>();
  const frames = sent.get(page)?.frames ?? 0;
  let typing = true;
  let any = false;
  let gone = false;
  const ask = () => {
    if (!any) asked();
    any = true;
  };
  const began = (r: Request) => {
    if (!typing && !tells(`${r.url()} ${r.postData() ?? ''}`)) return;
    open.add(r);
    ask();
  };
  const ended = (r: Request) => void open.delete(r);
  // A new document: nothing of the old one answers any more.
  const left = () => {
    gone = true;
  };
  page.on('request', began);
  page.on('requestfinished', ended);
  page.on('requestfailed', ended);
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
        if (open.size) until = Math.max(until, now + TAIL_MS);
        if (now >= Math.min(until, whole + MOST_MS)) break;
      }
      page.off('request', began);
      page.off('requestfinished', ended);
      page.off('requestfailed', ended);
      page.off('domcontentloaded', left);
    },
  };
}
