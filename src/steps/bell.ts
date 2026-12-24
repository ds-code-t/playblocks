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
// ring nothing. It is told of the last phrase on the page that did not find it there already (`turnOf`),
// whichever phrase's listening heard it. While a secret is typed no picture is looked at: the page shows
// how it begins, and only the whole of it can be masked.
import { AsyncLocalStorage } from 'node:async_hooks';
import type { Page, TestInfo } from '@playwright/test';
import { runningStep } from '../data/index.ts';
import type { PictureBox, SmallPicture } from '../driver-browser/index.ts';
import { documentIn, PictureBell } from '../driver-browser/index.ts';
import { drawn } from '../element-types/index.ts';
import { own } from '../own/index.ts';
import { currentSettings, timelineOf } from '../settings/index.ts';
import type { SNode, Snapshot } from '../snapshot/index.ts';
import { MASK, maskStamp, maskText, secretTyped } from '../template/index.ts';
import { feedOf, type Watch } from '../watch/index.ts';
import { frameForBell, lastFrame, snapshotOf, type StepRead } from './capture.ts';
import { tabKey } from './session.ts';
import { betweenWords, later } from '../registry/index.ts';

/** How often the light bell reads the page's stamp while it listens (ms). */
const BELL_MS = 250;
/** How long the bell listens after a step's last input, look or phrase: the page's answer (ms). */
const BELL_TAIL_MS = 2000;
/** At most one picture of something that appeared for each page in this long (ms). */
const RING_GAP_MS = 300;
/** How long a page may take to come whole (ms): what stands on it until it says that it has is told as nothing new. */
const LOADS_MS = 10_000;
/** How many of a page's last turns are known: what a ring reads may be of one a few phrases back. */
const TURNS = 4;

/** A phrase's turn on a page: from its start there to the next one's. */
interface Turn {
  /** Runs the bell's work for it as a part of the phrase, so what that keeps is logged under it. */
  here: <T>(fn: () => T) => T;
  /** The page as the phrase found it: its first look, where that came before any input of its there. */
  found?: () => Snapshot;
  /** It has given input there. */
  acted?: true;
}

/** A box of the window that changed (CSS pixels), and the turn it was heard in. */
interface Heard {
  box: PictureBox;
  turn: Turn;
}

/**
 * A ring: the page as it read it, and the boxes of the window that it told of. What had come elsewhere by then, before
 * any picture showed it, is still to be told.
 */
interface Ring {
  snap: Snapshot;
  boxes: PictureBox[];
}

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
  /** The page's last turns, the one now at the end. */
  turns: Turn[];
  /** Which listening this is: a new phrase on the page starts a new one, in the phrase's own context. */
  gen: number;
  /** The phrase that woke it last (`phraseNow`). */
  phrase: number;
  /** The listening running now. */
  running?: Promise<void>;
  /** The stamp the last picture was taken at. */
  stamp?: string;
  /**
   * The document the page shows, and since when it is there whole (ms): a read before that is of another, or of
   * a part of it, as a slow server sends it. An address written anew with no load is of the same document.
   * `asked`: whether it is still the one; `loaded`: when one last came whole.
   */
  doc?: string;
  since: number;
  loaded: number;
  asked?: Promise<void>;
  /** When it last kept a picture of something that appeared (ms). */
  rung: number;
  /** Whether a capture is under way, and what is heard meanwhile. */
  capturing?: boolean;
  pending: Heard[];
  /** When the last picture came (ms), and whether a step gave input since. */
  pictured: number;
  input?: boolean;
  /** The page as the steps read it, as of the last picture (`remember`). */
  known?: Snapshot;
  /** The same, as of the picture before the ones waiting in `pending`. */
  compare?: Snapshot;
  /** Its last rings, for as long as they are newer than what the next one is compared with. */
  rings: Ring[];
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
  const same = b.phrase === phraseNow;
  b.phrase = phraseNow;
  if (!same) b.turns = [...b.turns.slice(1 - TURNS), { here: AsyncLocalStorage.snapshot() }];
  if (input) {
    b.input = true;
    b.turns.at(-1)!.acted = true;
  }
  b.until = Date.now() + BELL_TAIL_MS;
  if (b.running && same) return;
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

/** A phrase looked at the page: with its first look, before it gives input there, it finds it so. */
export function bellSaw(page: Page, read: StepRead): void {
  const turn = bellOf.get(page)?.turns.at(-1);
  if (turn && !turn.acted) turn.found ??= () => snapshotOf(read);
}

/** Ask which document the page shows: of one that has loaded since, nothing is known yet. */
function askDocument(b: PageBell): Promise<void> {
  const t = Date.now();
  const before = b.asked;
  b.asked = (async () => {
    await before;
    const doc = await documentIn(b.page).catch(() => undefined);
    if (b.doc !== undefined && doc !== b.doc) knownSince(b, b.loaded >= t ? b.loaded : t + LOADS_MS);
    b.doc = doc;
  })();
  return b.asked;
}

/** What is known of a page begins anew at a time: all there was before it is another document, or a part of this one. */
function knownSince(b: PageBell, t: number): void {
  b.since = t;
  b.known = undefined;
  b.rings = [];
  b.pictures.forget();
}

/** Listen while a step acts or waits: the light bell reads the stamp, the heavy one the live picture. */
async function listen(b: PageBell, gen: number): Promise<void> {
  if (!b.asked) void askDocument(b);
  let heavy = false;
  try {
    heavy = timelineOf(currentSettings()).bell === 'heavy';
  } catch {}
  const { smallPicture, smallPictures } = await later(() => import('../driver-browser/index.ts'));
  const live = () => b.gen === gen && Date.now() < b.until && !b.page.isClosed();
  if (heavy) {
    // A picture may come while the listening of the phrase before still ends: it is of the turn now.
    const stop = await smallPictures(b.page, (p) => heard(b, p, b.turns.at(-1)!));
    while (live()) await sleep(BELL_MS);
    await stop();
    return;
  }
  while (live()) {
    const t = Date.now();
    await own(
      'bell',
      async () => {
        // The next phrase may begin before the picture is here: it is of the turn it was asked for in.
        const turn = b.turns.at(-1)!;
        const stamp = secretTyped() ? undefined : (await feedOf(b.page).stamp())?.any;
        if (!stamp || stamp === b.stamp) return;
        const p = await smallPicture(b.page);
        b.stamp = stamp;
        if (p) heard(b, p, turn);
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
 * shows, and then nothing would be new in it. One of a document that has gone is no read of this page.
 */
function remember(b: PageBell): void {
  const f = lastFrame(b.page);
  if (!f || readAt(f) < b.since) return;
  if (!b.known || readAt(f) <= b.pictured) b.known = newer(b.known, f);
}

/** A small picture came: what newly changed in it rings. */
function heard(b: PageBell, p: SmallPicture, turn: Turn): void {
  if (secretTyped()) return;
  for (const fn of takers) fn(b.ti, b.page, p);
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
      box: {
        x: box.x * p.scale,
        y: box.y * p.scale,
        width: box.width * p.scale,
        height: box.height * p.scale,
      },
      turn,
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
  const all = b.pending.splice(0);
  b.capturing = true;
  b.capture = all[0].turn
    .here(() => own('bell', () => captureAppeared(b, all, b.compare), true))
    .catch(() => undefined)
    .finally(() => {
      b.capturing = false;
      ring(b);
    });
}

/** When each page was last kept as a frame by a ring, and whether for a plain text (`PLAIN_ROLES`). */
const lastFrameKept = new WeakMap<Page, { t: number; plain: boolean }>();

/**
 * The turn that something new is told of: the last whose phrase did not find it there already. `heard` is the
 * one in which the window was seen to change: what the turn before brought may be seen only then, and by
 * the time the page is read the next may have done its own. One that never looked (a wait for a time) has
 * what was heard in it.
 */
export function turnOf<T extends Pick<Turn, 'found'>>(el: SNode, turns: readonly T[], heard: T): T {
  const at = turns.indexOf(heard);
  return turns.findLast((t, i) => (t.found ? isNew(el, t.found(), true) : i <= at)) ?? heard;
}

/**
 * Something appeared in boxes of the window (the biggest first): the page is read from
 * outside, what each box holds is named and logged, and the picture is kept at once, while it
 * shows, named by the first; the page is kept as a frame of the run record at most once every 2 s,
 * where what says what it is (a toast, a dialog) does not wait behind a plain text.
 * What is new is told against `compare`, the page as it was before the boxes changed, less what a ring since
 * then has told of.
 * What the keyboard's focus is on changing (typing, a button pressed) is the step's own input, not
 * something that appeared.
 */
async function captureAppeared(b: PageBell, all: Heard[], compare: Snapshot | undefined): Promise<void> {
  const { page } = b;
  if (page.isClosed()) return;
  const t = Date.now();
  const { known } = b;
  // Read from outside, within the level in force for steps: never taken in the page quietly.
  const { snap, read } = await frameForBell(page);
  if (secretTyped()) return;
  const { toldPage } = await later(() => import('./frames.ts'));
  // The page may have gone on to another document meanwhile.
  await b.asked;
  const before = [compare, known].find((s) => s && readAt(s) >= b.since);
  // With no earlier read of the document to compare with, nothing can be told to be new.
  if (!before) return;
  const rings = b.rings.filter((r) => readAt(r.snap) > readAt(before));
  const found = all.flatMap(({ box, turn }) => {
    const what = appearedIn(snap, box, before, toldPage(snap), rings);
    return what ? [{ box, ...what, turn: turnOf(what.el, b.turns, turn) }] : [];
  });
  // Two boxes may lead to one thing: what pushed the one is in the other.
  const shown = found.filter(({ el }, i) => found.findIndex((f) => f.el === el) === i);
  b.rings = [...rings, { snap, boxes: [...all, ...shown].map(({ box }) => box) }];
  if (!shown.length) return;
  b.rung = t;
  for (const { role, words, box, turn } of shown)
    turn.here(() =>
      b.watch.push({ kind: 'dom', sub: 'appeared', role, target: named(words), t, box }, runningStep()),
    );
  await shown[0].turn.here(() => keepShown(b, shown[0], t, snap, read));
}

/** Keep the picture while it shows, and the page as a frame, both named by the first thing that appeared. */
async function keepShown(
  { page, ti }: PageBell,
  { role, words }: { role: string; words: string },
  t: number,
  snap: Snapshot,
  read: StepRead,
): Promise<void> {
  let s: ReturnType<typeof currentSettings> | undefined;
  try {
    s = currentSettings();
  } catch {}
  if (s && !timelineOf(s).keepPictures && s.visual.score === false) return;
  const { attachScreenshot } = await later(() => import('./run.ts'));
  // What it says may turn out to be a secret: it is called by its words as the test knows them at its end.
  const label = () => `${role} ${named(maskText(words))}`.trimEnd();
  await attachScreenshot(page, () => `appeared: ${label()}`);
  const plain = PLAIN_ROLES.has(role);
  const last = lastFrameKept.get(page);
  if (last && t - last.t < 2000 && (plain || !last.plain)) return;
  lastFrameKept.set(page, { t, plain });
  const { frameDrawing } = await later(() => import('../driver-browser/index.ts'));
  const { pageWords, styleFingerprint } = await later(() => import('../snapshot/index.ts'));
  const { keepFrame } = await later(() => import('./frames.ts'));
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
  return words && JSON.stringify(betweenWords(words, CALLED));
}

/** Roles that say nothing of what an element is: the bell names the nearest element with another. */
const PLAIN_ROLES = new Set(['generic', 'none', 'presentation', 'text', 'paragraph', 'group', 'img', '']);

/** How many new elements are asked, the likeliest first, whether a person sees them where they stand. */
const TRIES = 20;

/** Roles that are a message as a whole: new words anywhere in one are the message's. */
const MESSAGES = new Set(['alert', 'status', 'log', 'alertdialog', 'tooltip']);

/** What an element says itself. */
function saying(n: SNode): string {
  const words = MESSAGES.has(n.role)
    ? n.text
    : [...n.el.childNodes].map((c) => (c.nodeType === 3 ? c.textContent : ' ')).join('');
  return words.replace(/\s+/g, ' ').trim();
}

/** Words with their numbers aside: a clock or a counter that goes on says nothing new. */
const wordsAlone = (words: string): string => words.replace(/\d+/g, '0');

/** Whether an element was not there before, or not shown, or said something else; its numbers count where `exactly`. */
function isNew(n: SNode, before: Snapshot, exactly = false): boolean {
  const was = before.byRef.get(n.ref);
  if (!was || !drawn(was)) return true;
  const [now, then] = [n, was].map((e) => (exactly ? saying(e) : wordsAlone(saying(e))));
  return !!now && now !== then;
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
 * (`told`), where a masked value is masked over the elements that show it together. What stood in a box that one
 * of `rings` told of is nothing new since then.
 */
export function appearedIn(
  snap: Snapshot,
  box: PictureBox,
  before: Snapshot,
  told = snap,
  rings: readonly Ring[] = [],
): { el: SNode; role: string; words: string; box?: PictureBox } | undefined {
  const inFocus = (n: SNode) => !!n.el.closest?.('[data-pb-focused="1"]');
  const known = new Map<SNode, boolean>();
  const rang = (n: SNode, { snap: then, boxes }: Ring): boolean => {
    const was = then.byRef.get(n.ref);
    return !!was?.box && !isNew(n, then) && boxes.some((b) => shares(sharedBy(was, b)));
  };
  const newHere = (n: SNode): boolean => {
    let is = known.get(n);
    if (is === undefined) known.set(n, (is = isNew(n, before) && !rings.some((r) => rang(n, r))));
    return is;
  };
  const newAt = (x: number, y: number) => {
    const hits = snap.at(x, y);
    return hits.some(inFocus) ? [] : hits.filter(newHere);
  };
  /** What is new at the middle of the part of an element that a box shows. */
  const newOf = (n: SNode, within: PictureBox) => {
    const [x0, y0, x1, y1] = sharedBy(n, within);
    return shares([x0, y0, x1, y1]) ? newAt((x0 + x1) / 2, (y0 + y1) / 2) : [];
  };
  let fresh = newAt(box.x + box.width / 2, box.y + box.height / 2);
  let own: PictureBox | undefined;
  if (!fresh.length) {
    const shown = snap.nodes.filter((n) => n.box && n.level === 'visible' && newHere(n) && !inFocus(n));
    const area = (n: SNode) => {
      const [x0, y0, x1, y1] = sharedBy(n, box);
      return shares([x0, y0, x1, y1]) ? (x1 - x0) * (y1 - y0) : 0;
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
    el,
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
const shares = ([x0, y0, x1, y1]: [number, number, number, number]): boolean => x1 > x0 && y1 > y0;

/** Whether something a person sees in a box stood elsewhere in the window before. */
function movedIn(snap: Snapshot, box: PictureBox, before: Snapshot): boolean {
  return snap.nodes.some((n) => {
    if (!n.box || n.level !== 'visible') return false;
    const was = before.byRef.get(n.ref)?.box;
    return (
      shares(sharedBy(n, box)) && !!was && (Math.abs(was.x - n.box.x) >= 1 || Math.abs(was.y - n.box.y) >= 1)
    );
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
      turns: [],
      gen: 0,
      phrase: -1,
      rings: [],
      rung: 0,
      pending: [],
      pictured: 0,
      since: 0,
      loaded: 0,
    };
    bellOf.set(page, bell);
    const b = bell;
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame() && b.asked) void askDocument(b);
    });
    page.on('domcontentloaded', () => {
      b.loaded = Date.now();
      if (b.asked) knownSince(b, b.loaded);
    });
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
