// The bell: something appears while a step acts or waits (a toast, a dialog, a menu), and its
// picture and the page are kept while it shows. It runs on this computer, from outside the page,
// on every machine alike, local or remote, and only while a step acts or waits on that page: a phrase
// starts, an input is given, a look is taken, and the page's answer a moment after.
//
// The light bell (the default) reads the page's stamp from the change feed a few times a second;
// when it moved, one small picture of the window is compared with the one before (`PictureBell`).
// The stamp moves for a change inside a shadow root, open or closed, and inside a frame from
// another site, and the picture shows them, so a toast there rings like one in the document. The
// heavy bell (`timeline.bell: 'heavy'`) is the live picture itself, small and acknowledged late:
// it also catches what shows for less than a quarter of a second, at about five times the CPU
// while something animates (measured: about 30% of a core for each page, against 6%).
//
// A ring reads the page from outside (the steps' own read, while nothing changed since, and the next
// step takes the bell's) and names what newly shows where the picture changed: what a person sees
// there that was not shown before (by its ref, the live element's), or says something else now (a line
// kept free for a message). A text too small for the picture is found by what it pushed away. A
// spinner that was already turning, a clock that ticks, a toast going away and the step's own typing
// ring nothing. While a secret is typed
// no picture is looked at: the page shows how it begins, and only the whole of it can be masked.
import { AsyncResource } from 'node:async_hooks';
import type { Page, TestInfo } from '@playwright/test';
import { runningStep } from '../data/index.ts';
import type { PictureBox, SmallPicture } from '../driver-browser/index.ts';
import { PictureBell } from '../driver-browser/index.ts';
import { drawn } from '../element-types/index.ts';
import { own } from '../own/index.ts';
import { currentSettings, timelineOf } from '../settings/index.ts';
import type { SNode, Snapshot } from '../snapshot/index.ts';
import { MASK, maskStamp, maskText, secretTyped } from '../template/index.ts';
import { feedOf, type Watch } from '../watch/index.ts';
import { frameForBell, lastFrame } from './capture.ts';
import { tabKey } from './session.ts';
import { later } from '../registry/index.ts';

/** How often the light bell reads the page's stamp while it listens (ms). */
const BELL_MS = 250;
/** How long the bell listens after a step's last input, look or phrase: the page's answer (ms). */
const BELL_TAIL_MS = 2000;
/** At most one picture of something that appeared for each page in this long (ms). */
const RING_GAP_MS = 300;

/** The bell of one page of a test. */
interface PageBell {
  /** The listening that runs out last, so the test's end waits for it; and a capture under way. */
  capture?: Promise<void>;
  ti: TestInfo;
  watch: Watch;
  page: Page;
  /** It listens until then (ms). */
  until: number;
  pictures: PictureBell;
  /** Which listening this is: a new phrase on the page starts a new one, in the phrase's own context. */
  gen: number;
  /** The phrase that woke it last (`phraseNow`). */
  phrase: number;
  /** The listening running now. */
  running?: Promise<void>;
  /** The stamp and the address the last picture was taken at. */
  stamp?: string;
  url?: string;
  /** When it last kept a picture of something that appeared (ms). */
  rung: number;
  /** Whether a capture is under way, and the boxes (CSS pixels) heard meanwhile. */
  capturing?: boolean;
  pending: PictureBox[];
  /** When the last picture came (ms), and whether a step gave input since. */
  pictured: number;
  input?: boolean;
  /** The page as the steps read it, as of the last picture (`remember`). */
  known?: Snapshot;
  /** The same, as of the picture before the ones waiting in `pending`. */
  compare?: Snapshot;
  /** The page as its last ring read it. */
  seen?: Snapshot;
}

const bellOf = new WeakMap<Page, PageBell>();
const bellsOf = new WeakMap<TestInfo, Set<PageBell>>();

/** Which phrase runs: the first time each wakes a page's bell, that bell starts a listening of the phrase's own. */
let phraseNow = 0;

/** A phrase begins: on this page, or on none (in an app, or on its way to another browser). */
export function phraseBegins(page?: Page): void {
  phraseNow++;
  if (page) bellListens(page);
}

/**
 * A step acts or waits on a page: that page's bell listens. The bells of the other pages of the test go on
 * for the phrase that woke them, so what rings in another browser is never told as this step's.
 */
export function bellListens(page: Page, input = false): void {
  const b = bellOf.get(page);
  if (!b || page.isClosed()) return;
  remember(b);
  if (input) b.input = true;
  b.until = Date.now() + BELL_TAIL_MS;
  if (b.running && b.phrase === phraseNow) return;
  b.phrase = phraseNow;
  const gen = ++b.gen;
  const before = b.running;
  const run: Promise<void> = (async () => {
    await before;
    await listen(b, gen);
  })()
    .catch(() => undefined)
    .finally(() => {
      if (b.running === run) b.running = undefined;
    });
  b.running = run;
}

/** Listen while a step acts or waits: the light bell reads the stamp, the heavy one the live picture. */
async function listen(b: PageBell, gen: number): Promise<void> {
  let heavy = false;
  try {
    heavy = timelineOf(currentSettings()).bell === 'heavy';
  } catch {}
  const { smallPicture, smallPictures } = await later(() => import('../driver-browser/index.ts'));
  const live = () => b.gen === gen && Date.now() < b.until && !b.page.isClosed();
  if (heavy) {
    // Its pictures come on the browser's connection: what they ring is the phrase's all the same.
    const stop = await smallPictures(
      b.page,
      AsyncResource.bind((p: SmallPicture) => heard(b, p)),
    );
    while (live()) await sleep(BELL_MS);
    await stop();
    return;
  }
  while (live()) {
    const t = Date.now();
    await own(
      'bell',
      async () => {
        const stamp = secretTyped() ? undefined : (await feedOf(b.page).stamp())?.any;
        if (!stamp || stamp === b.stamp) return;
        const p = await smallPicture(b.page);
        // Another phrase's listening began meanwhile: it takes its own picture of the change.
        if (p && b.gen !== gen) return;
        b.stamp = stamp;
        if (p) heard(b, p);
      },
      true,
    );
    await sleep(BELL_MS - (Date.now() - t));
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, Math.max(0, ms)));

/** What else takes the bell's small pictures (the failure recording's ring). */
const takers = new Set<(ti: TestInfo, page: Page, p: SmallPicture) => void>();

/** Hand every small picture the bells take to `fn` from now on. */
export function onSmallPicture(fn: (ti: TestInfo, page: Page, p: SmallPicture) => void): void {
  takers.add(fn);
}

/** When a frame's tree was read (ms). */
const readAt = (s: Snapshot): number => s.file.frame?.treeAt ?? 0;

/** The newer of two reads of a page. */
const newer = (a?: Snapshot, b?: Snapshot): Snapshot | undefined =>
  a && b ? (readAt(b) > readAt(a) ? b : a) : (a ?? b);

/**
 * Keep the page as the steps read it: their newest read that is no newer than the last picture, or
 * the first one since. A later read (a check looking again) may already hold what the next picture
 * shows, and then nothing would be new in it.
 */
function remember(b: PageBell): void {
  const f = lastFrame(b.page);
  if (!f || f.file.meta?.url !== b.page.url()) return;
  if (!b.known || readAt(f) <= b.pictured) b.known = newer(b.known, f);
}

/** A small picture came: what newly changed in it rings, unless the page went somewhere else. */
function heard(b: PageBell, p: SmallPicture): void {
  if (secretTyped()) return;
  for (const fn of takers) fn(b.ti, b.page, p);
  const url = b.page.url();
  if (url !== b.url) {
    b.url = url;
    b.pictures.forget();
    b.known = b.seen = undefined;
  }
  remember(b);
  const was = b.known;
  b.pictured = p.at;
  remember(b);
  const boxes = b.pictures.look(p.image, p.at, b.input);
  b.input = false;
  if (!boxes.length) return;
  if (!b.pending.length) b.compare = was;
  b.pending.push(
    ...boxes.map((box) => ({
      x: box.x * p.scale,
      y: box.y * p.scale,
      width: box.width * p.scale,
      height: box.height * p.scale,
    })),
  );
  ring(b);
}

/**
 * Read what the bell heard: at once, or once the capture under way has ended and the last
 * picture of something that appeared is old enough, so nothing heard meanwhile is lost.
 */
function ring(b: PageBell): void {
  if (b.capturing || !b.pending.length) return;
  const wait = b.rung + RING_GAP_MS - Date.now();
  if (wait > 0) {
    b.capturing = true;
    setTimeout(() => {
      b.capturing = false;
      ring(b);
    }, wait).unref();
    return;
  }
  const boxes = b.pending.splice(0);
  b.capturing = true;
  b.capture = own('bell', () => captureAppeared(b, boxes, b.compare), true)
    .catch(() => undefined)
    .finally(() => {
      b.capturing = false;
      ring(b);
    });
}

/** When each page was last kept as a frame by a ring, and whether for a plain text (`PLAIN_ROLES`). */
const lastFrameKept = new WeakMap<Page, { t: number; plain: boolean }>();

/**
 * Something appeared in boxes of the window (CSS pixels, the biggest first): the page is read from
 * outside, what each box holds is named and logged, and the picture is kept at once, while it
 * shows, named by the first; the page is kept as a frame of the run record at most once every 2 s,
 * where what says what it is (a toast, a dialog) does not wait behind a plain text.
 * What is new is told against `compare`, the page as it was before the boxes changed, or the last
 * ring's read where that is newer.
 * What the keyboard's focus is on changing (typing, a button pressed) is the step's own input, not
 * something that appeared.
 */
async function captureAppeared(
  b: PageBell,
  boxes: PictureBox[],
  compare: Snapshot | undefined,
): Promise<void> {
  const { page, ti } = b;
  if (page.isClosed()) return;
  let s: ReturnType<typeof currentSettings> | undefined;
  try {
    s = currentSettings();
  } catch {}
  const t = Date.now();
  const before = newer(compare ?? b.known, b.seen);
  const { frameDrawing } = await later(() => import('../driver-browser/index.ts'));
  const { pageWords, styleFingerprint } = await later(() => import('../snapshot/index.ts'));
  // Read from outside, within the level in force for steps: never taken in the page quietly.
  const { snap, read } = await frameForBell(page);
  if (secretTyped()) return;
  const { keepFrame, toldPage } = await later(() => import('./frames.ts'));
  b.seen = snap;
  // With no earlier read of the page to compare with, nothing can be told to be new.
  if (!before) return;
  const shown = boxes.flatMap((box) => {
    const what = appearedIn(snap, box, before, toldPage(snap));
    return what ? [{ box, ...what }] : [];
  });
  if (!shown.length) return;
  b.rung = t;
  // Of the phrase that woke this bell, whatever step runs by now.
  const step = runningStep();
  for (const w of shown)
    b.watch.push({ kind: 'dom', sub: 'appeared', role: w.role, target: named(w.words), t, box: w.box }, step);
  if (s && !timelineOf(s).keepPictures && s.visual.score === false) return;
  const { attachScreenshot } = await later(() => import('./run.ts'));
  // What it says may turn out to be a secret: it is called by its words as the test knows them at its end.
  const [{ role, words }] = shown;
  const label = () => `${role} ${named(maskText(words))}`.trimEnd();
  await attachScreenshot(page, () => `appeared: ${label()}`);
  const plain = PLAIN_ROLES.has(shown[0].role);
  const last = lastFrameKept.get(page);
  if (last && t - last.t < 2000 && (plain || !last.plain)) return;
  lastFrameKept.set(page, { t, plain });
  const { recordEvent } = await later(() => import('../records/index.ts'));
  recordEvent({ type: 'style', ...styleFingerprint(snap.nodes) });
  // The page while it shows, kept as a frame of the run record like every kept page.
  const masked = maskStamp();
  const drawn = await frameDrawing(page, read.drawn, read.sheets);
  const { elements } = read;
  keepFrame(
    ti,
    { file: () => read.file(), drawn, words: () => pageWords(snap), masked, elements, read },
    { name: () => `when ${label()} appeared`, tab: tabKey(ti, page) },
  );
}

/** The most letters of its words an element that appeared is called by. */
const CALLED = 60;
/**
 * What an element that appeared is called: its first words, cut between two of them; nothing where it says
 * none. Of a long word nothing stands (a key, whose first letters no mask would find), but that one is there.
 */
export function named(words: string): string {
  if (words.length <= CALLED) return words && JSON.stringify(words);
  const start = words.slice(0, CALLED + 1);
  const space = start.lastIndexOf(' ');
  // Some languages write no spaces.
  const cut = /^[!-~]+$/.test(start) ? '…' : words.slice(0, CALLED);
  return JSON.stringify(space > 0 ? words.slice(0, space) : cut);
}

/** Roles that say nothing of what an element is: the bell names the nearest element with another. */
const PLAIN_ROLES = new Set(['generic', 'none', 'presentation', 'text', 'paragraph', 'group', 'img', '']);

/** How many new elements are asked, the likeliest first, whether a person sees them where they stand. */
const TRIES = 20;

/** Roles that are a message as a whole: new words anywhere in one are the message's. */
const MESSAGES = new Set(['alert', 'status', 'log', 'alertdialog', 'tooltip']);

/** What an element says itself, its numbers aside: a clock or a counter that goes on says nothing new. */
function saying(n: SNode): string {
  const words = MESSAGES.has(n.role)
    ? n.text
    : [...n.el.childNodes].map((c) => (c.nodeType === 3 ? c.textContent : ' ')).join('');
  return words.replace(/\d+/g, '0').replace(/\s+/g, ' ').trim();
}

/**
 * What appeared in a box of the window, read from the frame: of the elements a person sees at its
 * middle, those that were not there, or not shown, before (by their ref: the live element's; one that
 * only had to be scrolled to was), or that say something else now, named by the nearest that says what
 * it is (a status, a dialog, a menu), else the innermost. A box is made of the small picture's cells,
 * far coarser than a line of text, so where nothing at its middle is new, the new element that fills
 * most of it is what appeared. Where nothing in it is new and what stands there stood elsewhere before,
 * a text too small for the picture pushed it: the new element nearest to it, with the box it is in.
 * Nothing when every one was there before (a toast going away, a spinner turning) or where the
 * keyboard's focus is (the step typing or pressing). Its name is told from the page as it may be kept
 * (`told`), where a masked value is masked over the elements that show it together.
 */
export function appearedIn(
  snap: Snapshot,
  box: PictureBox,
  before: Snapshot,
  told = snap,
): { role: string; words: string; box?: PictureBox } | undefined {
  const inFocus = (n: SNode) => !!n.el.closest?.('[data-pb-focused="1"]');
  const known = new Map<SNode, boolean>();
  const isNew = (n: SNode): boolean => {
    let is = known.get(n);
    if (is === undefined) {
      const was = before.byRef.get(n.ref);
      const says = saying(n);
      known.set(n, (is = !was || !drawn(was) || (!!says && says !== saying(was))));
    }
    return is;
  };
  const newAt = (x: number, y: number) => {
    const hits = snap.at(x, y);
    return hits.some(inFocus) ? [] : hits.filter(isNew);
  };
  /** What is new at the middle of the part of an element that a box shows. */
  const newOf = (n: SNode, within: PictureBox) => {
    const [x0, y0, x1, y1] = sharedBy(n, within);
    return x1 > x0 && y1 > y0 ? newAt((x0 + x1) / 2, (y0 + y1) / 2) : [];
  };
  let fresh = newAt(box.x + box.width / 2, box.y + box.height / 2);
  let own: PictureBox | undefined;
  if (!fresh.length) {
    const shown = snap.nodes.filter((n) => n.box && n.level === 'visible' && isNew(n) && !inFocus(n));
    const area = (n: SNode) => {
      const [x0, y0, x1, y1] = sharedBy(n, box);
      return x1 > x0 && y1 > y0 ? (x1 - x0) * (y1 - y0) : 0;
    };
    for (const n of shown
      .filter(area)
      .sort((p, q) => area(q) - area(p))
      .slice(0, TRIES))
      if ((fresh = newOf(n, box)).length) break;
    if (!fresh.length && shown.length && movedIn(snap, box, before)) {
      const { width, height } = snap.file.viewport;
      const away = (n: SNode) => {
        const [x0, y0, x1, y1] = sharedBy(n, box);
        return Math.hypot(Math.max(0, x0 - x1), Math.max(0, y0 - y1));
      };
      for (const n of shown.sort((p, q) => away(p) - away(q)).slice(0, TRIES)) {
        fresh = newOf(n, { x: 0, y: 0, width, height });
        if (!fresh.length) continue;
        own = { x: n.box!.x, y: n.box!.y, width: n.box!.w, height: n.box!.h };
        break;
      }
    }
  }
  const el = fresh.find((n) => !PLAIN_ROLES.has(n.role)) ?? fresh[0];
  if (!el) return undefined;
  const says = told.byRef.get(el.ref) ?? el;
  // A part of a masked value, whose mask stands in the element it begins in.
  const gone = el.name || el.text ? MASK : '';
  const words = (says.name || says.text || gone).replace(/\s+/g, ' ').trim();
  return {
    role: el.role || el.tag,
    words,
    ...(own ? { box: own } : {}),
  };
}

/** The part of an element that a box shows: its left, top, right and bottom, the wrong way round where it shows none. */
const sharedBy = (n: SNode, box: PictureBox): [number, number, number, number] => [
  Math.max(box.x, n.box!.x),
  Math.max(box.y, n.box!.y),
  Math.min(box.x + box.width, n.box!.x + n.box!.w),
  Math.min(box.y + box.height, n.box!.y + n.box!.h),
];

/** Whether something a person sees in a box stood elsewhere in the window before. */
function movedIn(snap: Snapshot, box: PictureBox, before: Snapshot): boolean {
  return snap.nodes.some((n) => {
    if (!n.box || n.level !== 'visible') return false;
    const [x0, y0, x1, y1] = sharedBy(n, box);
    const was = before.byRef.get(n.ref)?.box;
    return x1 > x0 && y1 > y0 && !!was && (Math.abs(was.x - n.box.x) >= 1 || Math.abs(was.y - n.box.y) >= 1);
  });
}

/** Start the bell of a page the test watches (safe to call again); it listens only when a step marks it. */
export function startBell(ti: TestInfo, watch: Watch, page: Page): void {
  let bell = bellOf.get(page);
  if (!bell) {
    bell = {
      ti,
      watch,
      page,
      until: 0,
      pictures: new PictureBell(),
      gen: 0,
      phrase: 0,
      rung: 0,
      pending: [],
      pictured: 0,
    };
    bellOf.set(page, bell);
  }
  let mine = bellsOf.get(ti);
  if (!mine) bellsOf.set(ti, (mine = new Set()));
  mine.add(bell);
}

/**
 * The test ends: its bells stop listening, until a step it left for its end marks them again, and what
 * they are capturing is finished first.
 */
export async function stopBells(ti: TestInfo): Promise<void> {
  const mine = bellsOf.get(ti);
  bellsOf.delete(ti);
  for (const b of mine ?? []) {
    b.until = 0;
    b.gen++;
    b.pending = [];
    await b.running;
    await b.capture;
  }
}
