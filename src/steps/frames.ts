// The page a step acts on, kept as a frame: the canonical tree of the page before each element
// action (the "keep page" whenever row, on by default), with what a drawing of it needs, all read
// from outside the page (src/driver-browser/frame.ts). The step reads the page and its drawing; the
// markup is written at the attempt's end (`writeHeldFrames`), so a step pays for the read alone; a step
// that needs the snapshot writes it at once, once. A test may come to know only later that something on
// a page is a secret, so no page leaves the test before that end: one written earlier, to make room, is
// held as it is stored and masked again then. A frame goes into the run record and only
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
import { currentTestInfo } from '../data/index.ts';
import { EVERYWHERE, frameDrawing, paintedOver } from '../driver-browser/index.ts';
import { recordEvent, type When, whenNow } from '../records/index.ts';
import { own } from '../own/index.ts';
import { later, PbError } from '../registry/index.ts';
import { decodePng } from '../select/index.ts';
import { currentSettings } from '../settings/index.ts';
import {
  assetName,
  assetsOf,
  type Drawing,
  type FrameBase,
  frameOf,
  type HeldRead,
  heldRead,
  holdRead,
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
  unpackFrame,
  withWords,
} from '../snapshot/index.ts';
import {
  fieldsHold,
  fieldsTogether,
  holdsValue,
  MASK,
  maskDeep,
  maskStamp,
  maskText,
  pageSays,
  readsAs,
  screenMasks,
  withoutTogether,
} from '../template/index.ts';
import type { FeedStamp } from '../watch/index.ts';
import { handOn, pageRead, pageStamp, readBefore, snapshotOf, type StepRead } from './capture.ts';
import { log, type LogOptions } from './outcome.ts';
import { tabKey } from './session.ts';

/** What a drawing of a page needs beside its tree, and the bytes of each asset it names. */
interface Drawn {
  drawing: Drawing;
  assets: Map<string, Buffer>;
}

/** A page as it was read, to be kept in the run record: its markup is written, and masked, when it is kept. */
interface HeldPage {
  file(): SnapshotFile;
  drawn?: Drawn;
  /** The words a person read on it, from the snapshot its reader has already. */
  words(): PageWords;
  /** Which masks its pictures were painted over for (`maskStamp`). */
  masked: number;
  /** How many elements the read holds; none where nothing but its file is held. */
  elements?: number;
  /** The step's read it is, where it is one. */
  read?: StepRead;
}

/** A text of a page as its markup writes it, as it is. */
const unwritten = (text: string): string =>
  text.replace(
    /&(quot|lt|gt|nbsp|amp);/g,
    (_, n: string) => ({ quot: '"', lt: '<', gt: '>', nbsp: ' ' })[n] ?? '&',
  );

/** A field of a page's markup that holds something. */
const FIELD = /<[^<>]* data-pb-value="([^"]+)"[^<>]*>/g;
/** What a field of a page holds, which one of them it is in the markup, and where its box begins. */
interface FieldText {
  text: string;
  at: number;
  x: number;
  y: number;
  h: number;
}
/**
 * What a page's fields hold, as its markup has them, and once more in the order they stand on the screen,
 * line by line, where that is another: a style may show a row from its end.
 */
function fieldTexts(html: string): FieldText[][] {
  const fields = Array.from(html.matchAll(FIELD), ([tag, v], at): FieldText => {
    const [x = 0, y = 0, , h = 0] = (/ data-pb-box="([^"]*)"/.exec(tag)?.[1] ?? '').split(',').map(Number);
    return { text: unwritten(v), at, x, y, h };
  });
  const lines: FieldText[][] = [];
  for (const f of fields.toSorted((a, b) => a.y - b.y)) {
    const line = lines.at(-1);
    if (line && f.y < line[0].y + line[0].h / 2) line.push(f);
    else lines.push([f]);
  }
  const shown = lines.flatMap((line) => line.sort((a, b) => a.x - b.x));
  return shown.every((f, i) => f.at === i) ? [fields] : [fields, shown];
}

/** A page's markup without what fields hold that hold a secret together, a group or a letter of it each. */
function withoutBoxes(html: string): string {
  const together = new Set(
    fieldTexts(html).flatMap((fields) =>
      [...fieldsTogether(fields.map((f) => f.text)).keys()].map((i) => fields[i].at),
    ),
  );
  let i = 0;
  return together.size
    ? html.replace(FIELD, (tag) =>
        together.has(i++) ? tag.replace(/ (data-pb-value|value)="[^"]*"/g, ` $1="${MASK}"`) : tag,
      )
    : html;
}

/** An attribute that says something of a page: its own, and what a style writes in front of an element or after it. */
const SAYS = / (?:(?!data-pb-)[^\s=<>"]+|data-pb-(?:before|after))="([^"]{8,})"/g;

/**
 * What a page says, as one text whose parts nothing reads together (`<>` stands between them): its words
 * as a person reads on from one element to the next, and what each of its attributes holds.
 */
function saidOn(html: string): string {
  const parts = [html.replace(/<[^<>]*>/g, '')];
  for (const [, v] of html.matchAll(SAYS)) parts.push(v);
  return parts.map((text) => unwritten(text).replace(/[<>]/g, ' ').replace(/\s+/g, ' ')).join('<>');
}

/** The attributes of a page's own in a tag, or the words a control shows. */
const OWN = / (?!data-pb-)([^\s=<>"]+)="([^"]+)"/g;
const SHOWN = / data-pb-shown="([^"]+)"/g;

/**
 * What stands in a row on a page with a text in each, any of which may be a part of one: its texts, what its
 * controls show, the attributes of each element, and one attribute (`alt`) of each element that has it.
 */
function rowsOn(html: string): string[][] {
  const texts = html.split(/<[^<>]*>/).filter((text) => text.trim());
  const shown = Array.from(html.matchAll(SHOWN), ([, v]) => v);
  const of = new Map<string, string[]>();
  const own = Array.from(html.matchAll(/<[^<>]*>/g), ([tag]) =>
    Array.from(tag.matchAll(OWN), ([, name, v]) => {
      const row = of.get(name) ?? [];
      if (!row.length) of.set(name, row);
      row.push(v);
      return v;
    }),
  );
  return [texts, shown, ...of.values(), ...own]
    .filter((row) => row.length > 1)
    .map((row) => row.map(unwritten));
}

/**
 * A page as it is kept: known secrets masked in its markup, its address and its title. A field that
 * says a typed secret another way (in a closed shadow root, say, where nothing else sees it) makes that
 * text one first, and so does any text of the page for a long one, typed or not, in an attribute or in cells
 * too, in its address and in its title, and what stands in a row there with a group of it in each.
 */
export function maskedFile(file: SnapshotFile): SnapshotFile {
  for (const fields of fieldTexts(file.html)) fieldsHold(() => fields.map((f) => f.text));
  pageSays(
    () => [saidOn(file.html), file.meta?.url, file.meta?.title].join('<>'),
    () => rowsOn(file.html),
  );
  return {
    ...file,
    html: withWords(withoutBoxes(file.html), maskText),
    ...(file.meta ? { meta: maskDeep(file.meta) } : {}),
  };
}

/**
 * The frame a page is kept as, with what a drawing of it needs: known secrets masked, in an address of
 * a picture too, and in a style sheet or a drawn picture that writes one, which is an asset of its own
 * then. So is the picture of a part a drawing cannot draw (a frame, a canvas), where that shows a value
 * found to be a secret `since` it was taken: it is covered whole.
 */
export function keptFrame(file: SnapshotFile, drawn?: Drawn, since = maskStamp()): SnapshotFile {
  if (!drawn) return frameOf(maskedFile(file));
  const { drawing, assets } = drawn;
  const as = (bytes: Buffer, type: string): string => {
    const name = assetName(bytes, type);
    assets.set(name, bytes);
    return name;
  };
  const told = (name: string): string => {
    const type = name.endsWith('.css') ? 'text/css' : name.endsWith('.svg') ? 'image/svg+xml' : undefined;
    const text = type && assets.get(name)?.toString('utf8');
    if (!text) return name;
    const masked = type === 'text/css' ? maskedSheet(text) : maskText(text);
    return masked === text ? name : as(Buffer.from(masked, 'utf8'), type);
  };
  const late = Object.keys(drawing.pictures).length ? screenMasks(since) : [];
  // As it is written, as a person reads it over the elements it is parted by, or a part in each of several fields.
  const shows = (html: string) => {
    const said = saidOn(html);
    return (
      late.some((m) => holdsValue(html, m) || holdsValue(said, m)) ||
      fieldTexts(html).some(
        (fields) =>
          fieldsTogether(
            fields.map((f) => f.text),
            late,
          ).size > 0,
      )
    );
  };
  const page = late.length && shows(file.html) ? new Snapshot(file) : undefined;
  const pictured = ([ref, name]: [string, string]): [string, string] => {
    const png = page && shows(page.byRef.get(ref)?.el.outerHTML ?? '') ? assets.get(name) : undefined;
    return [ref, png ? as(paintedOver(decodePng(png), [EVERYWHERE], 1), 'image/png') : name];
  };
  return frameOf(maskedFile(file), {
    ...drawing,
    sheets: drawing.sheets.map(told),
    assets: Object.fromEntries(
      Object.entries(drawing.assets).map(([at, name]) => [maskText(at), told(name)]),
    ),
    pictures: Object.fromEntries(Object.entries(drawing.pictures).map(pictured)),
  });
}

/** The mark as a style sheet writes it anywhere: in a string, a value, and a class of the page that holds a secret. */
const SHEET_MARK = MASK.replaceAll('*', '\\*');
const maskedSheet = (text: string): string =>
  text
    .split(MASK)
    .map((part) => maskText(part).replaceAll(MASK, SHEET_MARK))
    .join(MASK);

/** What a read holds of a page beside its markup, as it may be told: masked while it is whole. */
function toldRead(read: Snapshot): HeldRead | undefined {
  const held = heldRead(read.file);
  if (!held) return undefined;
  // What a field was written with is told by what it holds.
  const attributes = [...(held.attributes ?? [])].map(([ref, of]): [string, Map<string, string>] => [
    ref,
    new Map([...of].filter(([name]) => name !== 'value').map(([name, v]) => [name, maskText(v)])),
  ]);
  return {
    values: new Map([...held.values].map(([ref, v]) => [ref, maskText(v)])),
    attributes: new Map(attributes),
    drawn: new Map(),
  };
}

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
  const beside = same ? undefined : toldRead(read);
  const page = same ? read : new Snapshot(holdRead(file, beside));
  // What holds no secret keeps its text in full and as it is drawn, which the markup does not hold.
  if (!same)
    for (const n of page.nodes) {
      // A secret field's, and one masked for what it says beside other fields.
      if (n.value === MASK) beside?.values.delete(n.ref);
      const was = read.byRef.get(n.ref);
      if (was && was.text !== n.text && was.el.textContent === n.el.textContent) n.text = was.text;
    }
  told.set(read, { stamp, page });
  return page;
}

/** The page now: the step's read (the one given, else reused while nothing changed) and its drawing; its frame made when wanted. */
async function readFrame(page: Page, given?: StepRead): Promise<HeldPage & { ms: number }> {
  const read = given ?? (await pageRead(page)).read;
  const t0 = performance.now();
  const masked = maskStamp();
  const drawn = await own('keep', () => frameDrawing(page, read.drawn, read.sheets));
  return {
    // Values saved under secret keys (and secret sources) never reach a kept page.
    file: () => read.file(),
    drawn,
    words: () => pageWords(snapshotOf(read)),
    masked,
    ms: read.ms + Math.round(performance.now() - t0),
    elements: read.elements,
    read,
  };
}

/** The frame of the page now, made at once. */
export async function takeFrame(page: Page): Promise<SnapshotFile> {
  const held = await readFrame(page);
  return keptFrame(held.file(), held.drawn, held.masked);
}

/** What saves again, at each test's end, what it saved in the project and what turned out to be a secret is in. */
const saves = new WeakMap<TestInfo, (() => unknown)[]>();
/** Have what a test saved in the project saved again at its end, where it needs to be. */
export const saveAgain = (ti: TestInfo, again: () => unknown): void =>
  void saves.set(ti, [...(saves.get(ti) ?? []), again]);

function writeSaved(store: string, { file, drawn, masked }: HeldPage): void {
  saveFrame(store, keptFrame(file(), drawn, masked), (name) => drawn?.assets.get(name));
}

/**
 * Save the page now in a store of the project (a Frozen Page, a screen block). It is saved again at the
 * test's end where it shows a value the test found to be a secret only later (`writeHeldFrames`).
 */
export async function savePage(ti: TestInfo | undefined, page: Page, store: string): Promise<void> {
  const held = await readFrame(page);
  writeSaved(store, held);
  if (ti) saveAgain(ti, () => shownLate(held) && writeSaved(store, held));
}

// What this worker has attached already: a frame or an asset goes to the reporter once.
/** Each frame sent, with how many changes lie under it as it was sent. */
const sentDepth = new Map<string, number>();
const sentAssets = new Set<string>();

/** What the run log says about a kept frame. */
interface FrameNote {
  /** The phrase it was kept before, or what it is (the failure, a check); told by the test's end where the page's words are in it. */
  name: string | (() => string);
  sentence?: string;
  target?: string;
  /** The element the phrase acted on (the first, of several), by its ref in this frame. */
  acted?: string;
  /** A Frozen Page check's name, for a page a failed check saw. */
  check?: string;
  /** The tab it is of (`tabKey`), or the app. */
  tab?: string;
  /** Kept of the failure of a step that was on no page: why it was on none. */
  aside?: string;
}

/** A page as it is stored: its bytes, which may be its changes against the one kept before it. */
interface Packed {
  id: string;
  bytes: Buffer;
  /** How many changes lie under it. */
  depth: number;
  url?: string;
  /** The assets its drawing names. */
  assets: string[];
  words: PageWords;
  /** Which masks it was written with. */
  masked: number;
}

/** A page a test keeps, with its note and the moment it was read. */
interface Waiting {
  /** As it was read; as it is stored once it had to make room. */
  held?: HeldPage;
  packed?: Packed;
  /** Whether it showed a value that was found to be a secret only after it was read. */
  hid?: boolean;
  note: FrameNote;
  when: When;
  /** Told the frame's id once it is known. */
  told?: (id: string) => void;
}
/** Each test's pages, in the order they were read, with the assets of those that are stored. */
interface TestPages {
  list: Waiting[];
  assets: Map<string, Buffer>;
  /** The frame stored last: the next one is stored as its changes against it. */
  last?: FrameBase;
  /** The page it is of, as that was read: a page nothing changed on is kept again as it is stored. */
  lastOf?: { held: HeldPage; packed: Packed };
}
const pages = new WeakMap<TestInfo, TestPages>();
function pagesOf(ti: TestInfo): TestPages {
  let mine = pages.get(ti);
  if (!mine) pages.set(ti, (mine = { list: [], assets: new Map() }));
  return mine;
}
/** The words of each page a test keeps, as it was read, and when that was. */
export const keptWords = (ti: TestInfo): [at: number, words: PageWords][] =>
  (pages.get(ti)?.list ?? []).flatMap((w): [number, PageWords][] => {
    const words = w.packed?.words ?? w.held?.words();
    return words ? [[w.when.at, words]] : [];
  });
/** The page kept of each read. */
const entryOf = new WeakMap<StepRead, Waiting>();
/** The page kept of a read, for whoever holds the read no more. */
export const keptAs = (read: StepRead): Waiting | undefined => entryOf.get(read);

/**
 * How many elements a test's unwritten pages hold at most: each holds DevTools' reply and the tree
 * taken from it, about 2.6 KB an element (measured: 15 MB for 5,616). Past it the oldest are written
 * in the step that reads the next, and held as they are stored.
 */
const HOLD_ELEMENTS = 30_000;

type Stored = Omit<Packed, 'words' | 'masked'>;

/** A frame as it is stored in a test's record, against the one stored before it. */
function stored(mine: TestPages, frame: SnapshotFile): Stored {
  const { id, bytes, depth } = packFrame(frame, mine.last);
  // A frame this worker sent already is in the store as it was sent then: the chain under it is that one's.
  mine.last = { id, frame, depth: sentDepth.get(id) ?? depth };
  return { id, bytes, depth, url: frame.meta?.url, assets: assetsOf(frame) };
}

/** Whether a page shows a value that was found to be a secret only after it was read. */
const shownLate = ({ file, masked }: HeldPage): boolean =>
  screenMasks(masked).some((m) => holdsValue(file().html, m));

/** Write a page that was read, and let go of the read. A page that cannot be written is not kept. */
function pack(mine: TestPages, w: Waiting): void {
  const held = w.held!;
  w.held = undefined;
  const last = mine.lastOf;
  if (last?.held === held && last.packed.masked === maskStamp()) {
    w.packed = { ...last.packed };
    return;
  }
  try {
    const { drawn, masked } = held;
    w.hid = shownLate(held);
    const frame = keptFrame(held.file(), drawn, masked);
    w.packed = { ...stored(mine, frame), words: held.words(), masked: maskStamp() };
    for (const name of w.packed.assets) {
      const bytes = drawn?.assets.get(name);
      if (bytes && !sentAssets.has(name)) mine.assets.set(name, bytes);
    }
    mine.lastOf = { held, packed: w.packed };
  } catch {}
}

/**
 * Mask again the pages stored before the test knew all its secrets: each that shows one found since, and
 * each after it, which may be stored as its changes against that one.
 */
function packAgain(mine: TestPages): void {
  const list = mine.list.flatMap((w) => (w.packed ? [{ w, p: w.packed }] : []));
  if (list.every(({ p }) => p.masked === maskStamp())) return;
  /** The page before, as it was stored. */
  let was: { id: string; frame: SnapshotFile } | undefined;
  let moved = false;
  mine.last = mine.lastOf = undefined;
  for (const { w, p } of list) {
    const frame = was?.id === p.id ? was.frame : unpackFrame(p.bytes, () => was!.frame);
    was = { id: p.id, frame };
    const { drawing } = frame;
    const again = keptFrame(frame, drawing && { drawing, assets: mine.assets }, p.masked);
    if (JSON.stringify(again) !== JSON.stringify(frame)) moved = w.hid = true;
    if (moved) Object.assign(p, stored(mine, again));
    else mine.last = { id: p.id, frame, depth: sentDepth.get(p.id) ?? p.depth };
  }
}

/** Hold a test's pages in little room: past `HOLD_ELEMENTS` the oldest are written. */
function makeRoom(ti: TestInfo): void {
  const mine = pagesOf(ti);
  const reads = () => [...new Set(mine.list.map((w) => w.held).filter((h) => h !== undefined))];
  // A read held twice (the page unchanged) counts once.
  let elements = reads().reduce((n, h) => n + (h.elements ?? 0), 0);
  for (const w of mine.list) {
    if (elements <= HOLD_ELEMENTS) return;
    if (!w.held) continue;
    const { held } = w;
    pack(mine, w);
    if (!reads().includes(held)) elements -= held.elements ?? 0;
  }
}

/**
 * At the attempt's end (the steps' fixture), once the test knows all its secrets: write the pages its
 * steps kept into the run record, in their order, each with the moment it was read.
 */
export async function writeHeldFrames(ti: TestInfo): Promise<void> {
  const mine = pagesOf(ti);
  own('keep', () => {
    packAgain(mine);
    for (const w of mine.list) if (w.held) pack(mine, w);
  });
  for (const again of saves.get(ti) ?? []) again();
  saves.delete(ti);
  for (const w of mine.list.splice(0))
    if (w.packed) await own('keep', () => send(ti, w, mine.assets)).catch(() => undefined);
  pages.delete(ti);
}

/** Keep a page in the run record: the one way a page enters it. */
export function keepFrame(
  ti: TestInfo,
  held: HeldPage,
  note: FrameNote,
  { when = whenNow(), told }: Pick<Waiting, 'told'> & { when?: When } = {},
): void {
  const w: Waiting = { held, note, when, ...(told ? { told } : {}) };
  pagesOf(ti).list.push(w);
  if (held.read) entryOf.set(held.read, w);
  makeRoom(ti);
}

/** The words of a page without its known secrets, one that fields hold a part of each too. */
const wordsTold = ({ text, beyond }: PageWords): PageWords => {
  const told = (said: string) => maskText(withoutTogether(said));
  return { text: told(text), ...(beyond === undefined ? {} : { beyond: told(beyond) }) };
};

/** Hand a page to the reporter, with what a drawing of it needs. */
async function send(ti: TestInfo, { packed, note, when, told }: Waiting, assets: TestPages['assets']) {
  const { id, bytes, depth, url, words } = packed!;
  for (const name of packed!.assets) {
    const body = assets.get(name);
    if (!body || sentAssets.has(name)) continue;
    await ti.attach(`asset: ${name}`, { body, contentType: 'application/octet-stream' });
    sentAssets.add(name);
  }
  if (!sentDepth.has(id)) {
    await ti.attach(`frame: ${id}`, { body: bytes, contentType: 'application/gzip' });
    sentDepth.set(id, depth);
  }
  const name = typeof note.name === 'function' ? note.name() : note.name;
  recordEvent(
    { type: 'frame', frame: id, bytes: bytes.length, ...note, name, url, words: wordsTold(words) },
    when,
  );
  told?.(id);
}

const lastTaken = new WeakMap<Page, { stamp: FeedStamp; held: HeldPage }>();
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
  let held: HeldPage;
  if (last && stamp && last.stamp.any === stamp.any) {
    held = last.held;
    handOn(page, stamp);
  } else {
    let after: FeedStamp | undefined;
    let ms: number;
    try {
      const now = await readBefore(page, stamp);
      after = now.after;
      ({ ms, ...held } = await readFrame(page, now.read));
    } catch {
      return undefined;
    }
    const budget = recipeOf(currentSettings().composite).budgetMs;
    if (budget && ms > budget) {
      tooBig.add(page);
      recordEvent({
        type: 'log',
        level: 'info',
        msg: `reading the page took ${ms} ms, over the step budget of ${budget} ms: from here on its steps keep their pictures and changes, not the page's tree`,
      });
    }
    // The read moves Chrome's counters: the stamp kept is the one after it, and only when the
    // page's content stayed as it was while it was read.
    if (stamp && after && stamp.content === after.content) lastTaken.set(page, { stamp: after, held });
    else lastTaken.delete(page);
  }
  const tab = tabKey(ti, page);
  const note: FrameNote = { name: phrase, sentence, tab, ...(target ? { target } : {}) };
  keepFrame(ti, held, note, { when });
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
      const { pageInFocus } = await later(() => import('./run.ts'));
      const page = pageInFocus();
      if (!page) throw new PbError('E_STATE', 'checking the frozen page needs a page');
      const store = frozenStore(name);
      const ti = currentTestInfo();
      const saved = process.env.PLAYBLOCKS_FROZEN === 'update' ? undefined : savedFrame(store);
      if (!saved) await savePage(ti, page, store);
      else {
        const now = await readFrame(page);
        const l = howAlike(
          { frame: saved },
          { frame: keptFrame(now.file(), now.drawn, now.masked) },
          readsAs,
        );
        if (l.score < closeness) {
          // The run keeps the page it saw, so the Run view can show it beside the saved one and
          // accept it as the new saved page.
          const said = `the frozen page "${name}"`;
          if (ti) keepFrame(ti, now, { name: said, check: name, tab: tabKey(ti, page) });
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
