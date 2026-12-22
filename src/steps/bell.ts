// The bell: something appears while a step acts or waits (a toast, a dialog, a menu), and its
// picture and the page are kept while it shows. It runs on this computer, from outside the page,
// on every machine alike, local or remote, and only while a step acts or waits: a phrase starts,
// an input is given, a look is taken, and the page's answer a moment after.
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
// there that was not shown before (by its ref, the live element's). A spinner that was
// already turning, a toast going away and the step's own typing ring nothing. While a secret is typed
// no picture is looked at: the page shows how it begins, and only the whole of it can be masked.
import { type Page, type TestInfo, test } from '@playwright/test';
import type { PictureBox, SmallPicture } from '../driver-browser/index.ts';
import { PictureBell } from '../driver-browser/index.ts';
import { own } from '../own/index.ts';
import { currentSettings, timelineOf } from '../settings/index.ts';
import type { SNode, Snapshot } from '../snapshot/index.ts';
import { secretTyped } from '../template/index.ts';
import { feedOf, type Watch } from '../watch/index.ts';
import { frameForBell, lastFrame } from './capture.ts';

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
  /** Which listening this is: a new phrase starts a new one, in the phrase's own context. */
  gen: number;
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

/**
 * A step acts or waits: the bells listen. With a page, that page's (a look at it); with none, every
 * page of the test running now (a phrase starts, an input is given). A new phrase starts a new
 * listening, so what it rings is the phrase's.
 */
export function bellListens(page?: Page, phrase = false): void {
  const ti = page ? undefined : testNow();
  const bells = page ? [bellOf.get(page)] : ti ? [...(bellsOf.get(ti) ?? [])] : [];
  for (const b of bells) {
    if (!b || b.page.isClosed()) continue;
    remember(b);
    if (!page && !phrase) b.input = true;
    b.until = Date.now() + BELL_TAIL_MS;
    if (phrase || !b.running) {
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
  }
}

/** Listen while a step acts or waits: the light bell reads the stamp, the heavy one the live picture. */
async function listen(b: PageBell, gen: number): Promise<void> {
  let heavy = false;
  try {
    heavy = timelineOf(currentSettings()).bell === 'heavy';
  } catch {}
  const { smallPicture, smallPictures } = await import('../driver-browser/index.ts');
  const live = () => b.gen === gen && Date.now() < b.until && !b.page.isClosed();
  if (heavy) {
    const stop = await smallPictures(b.page, (p) => heard(b, p));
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
        b.stamp = stamp;
        const p = await smallPicture(b.page);
        if (p && b.gen === gen) heard(b, p);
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
  const { frameDrawing } = await import('../driver-browser/index.ts');
  const { frameOf, styleFingerprint } = await import('../snapshot/index.ts');
  // Read from outside, within the level in force for steps: never taken in the page quietly.
  const { snap, read } = await frameForBell(page);
  if (secretTyped()) return;
  const file = read.file();
  b.seen = snap;
  // With no earlier read of the page to compare with, nothing can be told to be new.
  if (!before) return;
  const shown = boxes.flatMap((box) => {
    const what = appearedIn(snap, box, before);
    return what ? [{ ...what, box }] : [];
  });
  if (!shown.length) return;
  b.rung = t;
  for (const w of shown)
    b.watch.push({ kind: 'dom', sub: 'appeared', role: w.role, target: w.name, t, box: w.box });
  if (s && !timelineOf(s).keepPictures && s.visual.score === false) return;
  const { attachScreenshot } = await import('./run.ts');
  const label = `${shown[0].role}${shown[0].name ? ` ${shown[0].name}` : ''}`;
  await attachScreenshot(page, `appeared: ${label}`.slice(0, 160));
  const plain = PLAIN_ROLES.has(shown[0].role);
  const last = lastFrameKept.get(page);
  if (last && t - last.t < 2000 && (plain || !last.plain)) return;
  lastFrameKept.set(page, { t, plain });
  const { recordEvent } = await import('../records/index.ts');
  const { keepFrame, maskedFile } = await import('./frames.ts');
  recordEvent({ type: 'style', ...styleFingerprint(snap.nodes) });
  // The page while it shows, kept as a frame of the run record like every kept page.
  const { drawing, assets } = await frameDrawing(page, read.drawn, read.sheets);
  const frame = frameOf(maskedFile(file), drawing);
  await keepFrame(
    ti,
    { frame, assets, ms: Date.now() - t },
    { name: `when ${label} appeared`.slice(0, 160) },
  );
}

/** Whether a person could see an element, in the window or by scrolling to it. */
const wasThere = (n: SNode): boolean =>
  n.level === 'visible' || (n.level === 'reachable' && !!n.reveal?.every((r) => r.action === 'scroll'));

/** Roles that say nothing of what an element is: the bell names the nearest element with another. */
const PLAIN_ROLES = new Set(['generic', 'none', 'presentation', 'text', 'paragraph', 'group', 'img', '']);

/**
 * What appeared in a box of the window, read from the frame: of the elements a person sees at its
 * middle, those that were not there, or not shown, before (by their ref: the live element's; one that
 * only had to be scrolled to was), named
 * by the nearest that says what it is (a status, a dialog, a menu), else the innermost. A box is made
 * of the small picture's cells, far coarser than a line of text, so where nothing at its middle is
 * new, the new element that fills most of it is what appeared. Nothing when every one was there
 * before (a toast going away, a spinner turning) or where the keyboard's focus is (the step typing or
 * pressing).
 */
export function appearedIn(
  snap: Snapshot,
  box: PictureBox,
  before: Snapshot,
): { role: string; name: string } | undefined {
  const inFocus = (n: SNode) => !!n.el.closest?.('[data-pb-focused="1"]');
  const shownBefore = new Set(before.nodes.filter(wasThere).map((n) => n.ref));
  const isNew = (n: SNode) => !shownBefore.has(n.ref);
  const newAt = (x: number, y: number) => {
    const hits = snap.at(x, y);
    return hits.some(inFocus) ? [] : hits.filter(isNew);
  };
  let fresh = newAt(box.x + box.width / 2, box.y + box.height / 2);
  if (!fresh.length) {
    let most = 0;
    for (const n of snap.nodes) {
      if (!n.box || n.level !== 'visible' || !isNew(n) || inFocus(n)) continue;
      const x0 = Math.max(box.x, n.box.x);
      const y0 = Math.max(box.y, n.box.y);
      const w = Math.min(box.x + box.width, n.box.x + n.box.w) - x0;
      const h = Math.min(box.y + box.height, n.box.y + n.box.h) - y0;
      if (w <= 0 || h <= 0 || w * h <= most) continue;
      const there = newAt(x0 + w / 2, y0 + h / 2);
      if (!there.length) continue;
      most = w * h;
      fresh = there;
    }
  }
  const named = fresh.find((n) => !PLAIN_ROLES.has(n.role)) ?? fresh[0];
  if (!named) return undefined;
  const words = (named.name || named.text || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  return { role: named.role || named.tag, name: words ? JSON.stringify(words) : '' };
}

/** Start the bell of a page the test watches (safe to call again); it listens only when a step marks it. */
export function startBell(ti: TestInfo, watch: Watch, page: Page): void {
  if (bellOf.has(page)) return;
  const bell: PageBell = {
    ti,
    watch,
    page,
    until: 0,
    pictures: new PictureBell(),
    gen: 0,
    rung: 0,
    pending: [],
    pictured: 0,
  };
  bellOf.set(page, bell);
  let mine = bellsOf.get(ti);
  if (!mine) bellsOf.set(ti, (mine = new Set()));
  mine.add(bell);
}

/** The test ends: its bells stop listening, and what they are capturing is finished first. */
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

/** The test running now, if any. */
function testNow(): TestInfo | undefined {
  try {
    return test.info();
  } catch {
    return undefined;
  }
}
