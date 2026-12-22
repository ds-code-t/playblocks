// The page a step acts on, kept as a frame: the canonical tree of the page before each element
// action (the "keep page" whenever row, on by default), with what a drawing of it needs, all read
// from outside the page (src/driver-browser/frame.ts). The step reads the page and its drawing; the
// markup is written at the attempt's end (`writeHeldFrames`), or before any other page is kept, so a
// step pays for the read alone; a step that needs the snapshot writes it at once, once. A frame goes into the run record and only
// there: it is attached to the test (each frame and each asset once per worker), the reporter stores
// it once per launch by its content (frames/<id>.json.gz, assets/<name>), and the run log's `frame`
// entry names it, with the step's sentence and target. Picture mode, the Run view and clips read
// a run's pages from the record; a run writes nothing into the project.
//
// A Frozen Page check (`ensure the "Receipt" Frozen Page's likeness is at least 70`) is the one page a
// person saves on purpose in the project: a store of its own under frozen/<name>/, in the same frame
// format, compared with the page now by the one comparison (`howAlike`).
import { join } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import { frameDrawing } from '../driver-browser/index.ts';
import { recordEvent, type When, whenNow } from '../records/index.ts';
import { own } from '../own/index.ts';
import { PbError } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  assetName,
  assetsOf,
  type Drawing,
  type FrameBase,
  frameOf,
  howAlike,
  likenessChanges,
  likenessLine,
  packFrame,
  pageWords,
  type PageWords,
  recipeOf,
  saveFrame,
  savedFrame,
  Snapshot,
  type SnapshotFile,
  withWords,
} from '../snapshot/index.ts';
import { fieldsHold, MASK, maskDeep, maskStamp, maskText } from '../template/index.ts';
import type { FeedStamp } from '../watch/index.ts';
import { handOn, pageRead, pageStamp, readBefore, snapshotOf, type StepRead } from './capture.ts';
import { log, type LogOptions } from './outcome.ts';
import { tabKey } from './session.ts';

/** A frame just taken, with the bytes of the assets its drawing names. */
interface Taken {
  frame: SnapshotFile;
  /** The words a person read on it, from the snapshot its reader has already. */
  words(): PageWords;
  assets: Map<string, Buffer>;
  /** How long it took (ms). */
  ms: number;
}

/** A page read now, its frame made when wanted (`frame()`, once). */
interface Held {
  frame(): SnapshotFile;
  words(): PageWords;
  assets: Map<string, Buffer>;
  /** How long the read took (ms), the markup left out. */
  ms: number;
  /** How many elements the read holds. */
  elements: number;
}

/** What a page's fields hold, as its markup has it. */
const fieldTexts = (html: string): string[] =>
  Array.from(html.matchAll(/ data-pb-value="([^"]+)"/g), ([, v]) =>
    v.replace(/&(quot|lt|gt|amp);/g, (_, n: string) => ({ quot: '"', lt: '<', gt: '>' })[n] ?? '&'),
  );

/**
 * A page as it is kept: known secrets masked in its markup, its address and its title. A field that
 * says a typed secret another way (in a closed shadow root, say, where nothing else sees it) makes that
 * text one first.
 */
export function maskedFile(file: SnapshotFile): SnapshotFile {
  fieldsHold(() => fieldTexts(file.html));
  return {
    ...file,
    html: withWords(file.html, maskText),
    ...(file.meta ? { meta: maskDeep(file.meta) } : {}),
  };
}

/**
 * The frame a page is kept as, with what a drawing of it needs: known secrets masked, in an address of
 * a picture too, and in a style sheet or a drawn picture that writes one, which is an asset of its own then.
 */
export function keptFrame(
  file: SnapshotFile,
  drawn?: { drawing: Drawing; assets: Map<string, Buffer> },
): SnapshotFile {
  if (!drawn) return frameOf(maskedFile(file));
  const { drawing, assets } = drawn;
  const told = (name: string): string => {
    const type = name.endsWith('.css') ? 'text/css' : name.endsWith('.svg') ? 'image/svg+xml' : undefined;
    const text = type && assets.get(name)?.toString('utf8');
    if (!text) return name;
    const masked = type === 'text/css' ? maskedSheet(text) : maskText(text);
    if (masked === text) return name;
    const bytes = Buffer.from(masked, 'utf8');
    const as = assetName(bytes, type);
    assets.set(as, bytes);
    return as;
  };
  return frameOf(maskedFile(file), {
    ...drawing,
    sheets: drawing.sheets.map(told),
    assets: Object.fromEntries(
      Object.entries(drawing.assets).map(([at, name]) => [maskText(at), told(name)]),
    ),
  });
}

/** The mark as a style sheet writes it anywhere: in a string, a value, and a class of the page that holds a secret. */
const SHEET_MARK = MASK.replaceAll('*', '\\*');
const maskedSheet = (text: string): string =>
  text
    .split(MASK)
    .map((part) => maskText(part).replaceAll(MASK, SHEET_MARK))
    .join(MASK);

/** What each page read is told as, and by which masks. */
const told = new WeakMap<Snapshot, { stamp: number; page: Snapshot }>();

/**
 * A page read, as it may be told: with each known secret masked as the kept page masks it, before any
 * line is cut from it. The read itself where it holds none, so the text stands as it is drawn; what a
 * step finds and checks is asked of the read. A value may be found to be a secret after the page was
 * read, so it is asked for when something is told, never before.
 */
export function toldPage(read: Snapshot): Snapshot {
  const stamp = maskStamp();
  const had = told.get(read);
  if (had?.stamp === stamp) return had.page;
  const file = maskedFile(read.file);
  const same = file.html === read.file.html && JSON.stringify(file.meta) === JSON.stringify(read.file.meta);
  const page = same ? read : new Snapshot(file);
  // What holds no secret keeps its text in full and as it is drawn, which the markup does not hold.
  if (!same)
    for (const n of page.nodes) {
      const was = read.byRef.get(n.ref);
      if (was && was.text !== n.text && was.el.textContent === n.el.textContent) n.text = was.text;
    }
  told.set(read, { stamp, page });
  return page;
}

/** The page now: the step's read (the one given, else reused while nothing changed) and its drawing; the frame when wanted. */
async function readFrame(page: Page, given?: StepRead): Promise<Held> {
  const read = given ?? (await pageRead(page)).read;
  const t0 = performance.now();
  const drawn = await own('keep', () => frameDrawing(page, read.drawn, read.sheets));
  let frame: SnapshotFile | undefined;
  return {
    // Values saved under secret keys (and secret sources) never reach a kept page.
    frame: () => (frame ??= keptFrame(read.file(), drawn)),
    words: () => pageWords(snapshotOf(read)),
    assets: drawn.assets,
    ms: read.ms + Math.round(performance.now() - t0),
    elements: read.elements,
  };
}

/** The frame of the page now, made at once. */
export async function takeFrame(page: Page): Promise<Taken> {
  const held = await readFrame(page);
  return { frame: held.frame(), words: held.words, assets: held.assets, ms: held.ms };
}

// What this worker has attached already: a frame or an asset goes to the reporter once.
/** Each frame sent, with how many changes lie under it as it was sent. */
const sentDepth = new Map<string, number>();
const sentAssets = new Set<string>();

/** What the run log says about a kept frame. */
interface FrameNote {
  /** The phrase it was kept before, or what it is (the failure, a check). */
  name: string;
  sentence?: string;
  target?: string;
  /** The element the phrase acted on (the first, of several), by its ref in this frame. */
  acted?: string;
  /** A Frozen Page check's name, for a page a failed check saw. */
  check?: string;
  /** The tab it is of (`tabKey`), or the app. */
  tab?: string;
}

/** The frame each test kept last: the next one is kept as its changes against it. */
const lastKept = new WeakMap<TestInfo, FrameBase>();

/** A page read in a step and not yet written, with its note and the moment it was read. */
interface Waiting {
  held: Held;
  note: FrameNote;
  when: When;
}
/** Each test's pages waiting to be written, in the order they were read. */
const waiting = new WeakMap<TestInfo, Waiting[]>();
function waitingOf(ti: TestInfo): Waiting[] {
  let list = waiting.get(ti);
  if (!list) waiting.set(ti, (list = []));
  return list;
}
/**
 * How many elements a test's unwritten pages hold at most: each holds DevTools' reply and the tree
 * taken from it, about 2.6 KB an element (measured: 15 MB for 5,616). Past it the oldest are written
 * in the step that reads the next.
 */
const HOLD_ELEMENTS = 30_000;

/**
 * Write the pages a test's steps read and held, in their order, each into the run record with the
 * moment it was read. At the attempt's end (the steps' fixture), and before any other page is kept.
 */
export async function writeHeldFrames(ti: TestInfo, hold?: number): Promise<void> {
  const list = waiting.get(ti);
  // A read held twice (the page unchanged) counts once.
  const held = () => [...new Set(list?.map((w) => w.held))].reduce((n, h) => n + h.elements, 0);
  // The newest a phrase was kept before waits even on a page past that size, and what came after it
  // with it: that phrase is still to say which element it acted on.
  const open = list?.findLast((w) => w.note.sentence !== undefined);
  while (list?.length && (hold === undefined || (list[0] !== open && held() > hold))) {
    const w = list.shift()!;
    let frame: SnapshotFile;
    try {
      frame = w.held.frame();
    } catch {
      continue;
    }
    const { words, assets, ms } = w.held;
    await keepOne(ti, { frame, words, assets, ms }, w.note, w.when).catch(() => undefined);
  }
}

/**
 * Keep a page read while a step runs (something appeared) in its turn among the steps' own: it is
 * written with them, so it hurries none of them.
 */
export async function keepInTurn(
  ti: TestInfo,
  { frame, ...taken }: Taken & { elements: number },
  note: FrameNote,
): Promise<void> {
  waitingOf(ti).push({ held: { ...taken, frame: () => frame }, note, when: whenNow() });
  await writeHeldFrames(ti, HOLD_ELEMENTS);
}

/** Keep a frame in the run record: the one way a page enters it. Gives the frame's id. */
export async function keepFrame(ti: TestInfo, taken: Taken, note: FrameNote, when?: When): Promise<string> {
  await writeHeldFrames(ti);
  return keepOne(ti, taken, note, when);
}

const keepOne: typeof keepFrameNow = (ti, taken, note, when) =>
  own('keep', () => keepFrameNow(ti, taken, note, when));

async function keepFrameNow(ti: TestInfo, taken: Taken, note: FrameNote, when?: When): Promise<string> {
  const { id, bytes, depth } = packFrame(taken.frame, lastKept.get(ti));
  // A frame this worker sent already is in the store as it was sent then: the chain under it is that one's.
  const under = sentDepth.get(id) ?? depth;
  lastKept.set(ti, { id, frame: taken.frame, depth: under });
  for (const name of assetsOf(taken.frame)) {
    const b = taken.assets.get(name);
    if (!b || sentAssets.has(name)) continue;
    await ti.attach(`asset: ${name}`, { body: b, contentType: 'application/octet-stream' });
    sentAssets.add(name);
  }
  if (!sentDepth.has(id)) {
    await ti.attach(`frame: ${id}`, { body: bytes, contentType: 'application/gzip' });
    sentDepth.set(id, depth);
  }
  recordEvent(
    {
      type: 'frame',
      frame: id,
      bytes: bytes.length,
      ...note,
      url: taken.frame.meta?.url,
      words: maskDeep(taken.words()),
    },
    when,
  );
  return id;
}

const lastTaken = new WeakMap<Page, { stamp: FeedStamp; held: Held }>();
/** Pages whose read took longer than the step's budget: their steps keep pictures and changes only. */
const tooBig = new WeakSet<Page>();

/**
 * Keep the page an element action is about to act on, for picture mode and the Run view. The last
 * frame is kept again while the page's change feed says nothing changed. A page whose read takes
 * longer than the step recipe's budget keeps this frame and, for the rest of the test, its pictures
 * and changes only; the run log says so once. Gives the frame's note, where the phrase says which
 * element it acted on.
 */
export async function keepStepFrame(
  page: Page,
  ti: TestInfo,
  sentence: string,
  phrase: string,
  target: string | undefined,
): Promise<FrameNote | undefined> {
  if (tooBig.has(page)) return undefined;
  const stamp = await pageStamp(page);
  const last = lastTaken.get(page);
  const when = whenNow();
  let held: Held;
  if (last && stamp && last.stamp.any === stamp.any) {
    held = last.held;
    handOn(page, stamp);
  } else {
    let after: FeedStamp | undefined;
    try {
      const now = await readBefore(page, stamp);
      after = now.after;
      held = await readFrame(page, now.read);
    } catch {
      return undefined;
    }
    const budget = recipeOf(currentSettings().composite).budgetMs;
    if (budget && held.ms > budget) {
      tooBig.add(page);
      recordEvent({
        type: 'log',
        level: 'info',
        msg: `reading the page took ${held.ms} ms, over the step budget of ${budget} ms: from here on its steps keep their pictures and changes, not the page's tree`,
      });
    }
    // The read moves Chrome's counters: the stamp kept is the one after it, and only when the
    // page's content stayed as it was while it was read.
    if (stamp && after && stamp.content === after.content) lastTaken.set(page, { stamp: after, held });
    else lastTaken.delete(page);
  }
  const tab = tabKey(ti, page);
  const note: FrameNote = { name: phrase, sentence, tab, ...(target ? { target } : {}) };
  waitingOf(ti).push({ held, note, when });
  await writeHeldFrames(ti, HOLD_ELEMENTS);
  return note;
}

// ---------- the Frozen Page check ----------

const slug = (n: string) =>
  n
    .replace(/[^\w.-]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

/** Where a Frozen Page check's saved page lives: frozen/<name>/ (PLAYBLOCKS_FROZEN_DIR moves frozen/). */
export function frozenStore(name: string, cwd = process.cwd()): string {
  return join(cwd, process.env.PLAYBLOCKS_FROZEN_DIR ?? 'frozen', slug(name) || 'page');
}

interface CheckPageOptions extends Omit<LogOptions, 'type'> {
  /** How alike the page must be, by meaning (0 to 1; default 0.7). */
  closeness?: number;
}

/**
 * The Frozen Page check: the page now must be at least `closeness` alike by meaning to the page
 * saved under this name. The first run (or PLAYBLOCKS_FROZEN=update) saves it instead. With steps
 * inside, the check wraps them: its "if it fails" decides what happens to them. Never automatic: a
 * check is written where it is wanted.
 */
export async function checkPage(
  name: string,
  optsOrFn?: CheckPageOptions | (() => Promise<unknown>),
  maybeFn?: () => Promise<unknown>,
): Promise<boolean> {
  const opts = typeof optsOrFn === 'function' ? {} : (optsOrFn ?? {});
  const fn = typeof optsOrFn === 'function' ? optsOrFn : maybeFn;
  const { closeness = 0.7, ...logOpts } = opts;
  if (!(closeness >= 0 && closeness <= 1))
    throw new PbError('E_INPUT', `closeness is between 0 and 1, got ${closeness}`, {
      possibleCause: 'closeness may be written in another form (a share between 0 and 1: { closeness: 0.7 })',
    });
  return log(
    `check the frozen page "${name}" (at least ${Math.round(closeness * 100)}% alike)`,
    async () => {
      const { currentTestInfo, pageInFocus } = await import('./run.ts');
      const page = pageInFocus();
      if (!page) throw new PbError('E_STATE', 'checking the frozen page needs a page');
      const store = frozenStore(name);
      const now = await takeFrame(page);
      const saved = process.env.PLAYBLOCKS_FROZEN === 'update' ? undefined : savedFrame(store);
      if (!saved) saveFrame(store, now.frame, (n) => now.assets.get(n));
      else {
        const l = howAlike({ frame: saved }, { frame: now.frame });
        if (l.score < closeness) {
          // The run keeps the page it saw, so the Run view can show it beside the saved one and
          // accept it as the new saved page.
          const ti = currentTestInfo();
          if (ti)
            await keepFrame(ti, now, {
              name: `the frozen page "${name}"`,
              check: name,
              tab: tabKey(ti, page),
            }).catch(() => undefined);
          throw new PbError(
            'E_ASSERT',
            `${likenessLine(l, `the frozen page "${name}"`)}, needs ${Math.round(closeness * 100)}%${likenessChanges(l)}`,
            {
              possibleCause:
                'this may be because the page changed since the frozen page was saved, intended or not (PLAYBLOCKS_FROZEN=update saves it again)',
            },
          );
        }
      }
      if (fn) await fn();
    },
    { ...logOpts, type: 'container' },
  );
}
