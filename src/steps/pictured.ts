// A picture is painted over for the secrets known as it is taken. A page may show a key that only a later
// line keeps secret, so each picture a test keeps is held to what the test knows at its end: where one
// shows a value found since to be a secret, it is painted over then, in every place it was written to,
// before any report reads it. Pictures of what appeared are called by the page's own words, so they are
// attached at that end too, under names without its secrets.
//
// Nothing is read for this as a picture is taken but the page's stamp, before and after. What the picture
// shows is asked, only once there is such a value, of the page as the steps read it: a read under the
// stamp the picture was taken under is the very page it shows, and says where the value stood, unless a
// style moves it by itself, which moves no stamp. Where there is none, the reads before and after it, the
// change log between them and what turned meanwhile say whether it can have shown; then the whole picture
// is covered, since nothing tells where.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateRawSync, inflateRawSync } from 'node:zlib';
import type { Page, TestInfo } from '@playwright/test';
import {
  EVERYWHERE,
  paintedOver,
  type PictureBox,
  samePlaces,
  type Sought,
} from '../driver-browser/index.ts';
import { recordEvent } from '../records/index.ts';
import { COVER, decodePng, encodePng } from '../select/index.ts';
import { maskStamp, screenMasks } from '../template/index.ts';
import { type ChangeEntry, type FeedStamp, turnedIn, type Turns, turnsIn } from '../watch/index.ts';
import { type Look, looksAt, pageStamp } from './capture.ts';
import { keptAs } from './frames.ts';
import { type keptWindow, masking, sought, type WindowLook, windowShows } from './maskshot.ts';

/** What tells, at the test's end, where a picture shows a text. */
export interface Shown {
  /** Where it does, in CSS pixels from the picture's own corner. */
  boxes(text: Sought): PictureBox[];
  /** How many CSS pixels wide the picture is; its own pixels where it is not said. */
  width?(): number | undefined;
  /** What it holds of its own to tell this by, in bytes, where that is let go of when a test holds too much. */
  held?(): number;
  /** Let go of that: the picture is taken to show whatever is asked. */
  letGo?(): void;
}

/** How many of its pixels a picture has to one of the page's, for its log entry where that is not one. */
export function densityIn(png: Buffer, shown: Shown): { density?: number } {
  const wide = shown.width?.();
  const density = wide && isPng(png) ? png.readUInt32BE(16) / wide : 1;
  return density > 1.01 ? { density: Math.round(density * 1000) / 1000 } : {};
}

/** A picture as it was taken. */
export interface Painted {
  /** Which masks it was painted over for (`maskStamp`). */
  masked: number;
  shown: Shown;
}

/**
 * A picture of an app's window, painted over by its tree as it was read just before it and just after: what it
 * asks of the two is held packed, once where they are alike, some 30 bytes for an element.
 */
export function ofWindow({ masked, looks, stirred }: Awaited<ReturnType<typeof keptWindow>>): Painted {
  const said = [...new Set(looks.map((look) => JSON.stringify(look)))];
  let packed: Buffer[] | undefined = said.map((look) => deflateRawSync(look, { level: 1 }));
  return {
    masked,
    shown: {
      boxes(text) {
        if (!packed) return [EVERYWHERE];
        const held = packed.map((look): WindowLook => JSON.parse(inflateRawSync(look).toString()));
        return windowShows({ looks: [held[0], held.at(-1)].flatMap((l) => l ?? []), stirred }, text);
      },
      held: () => packed?.reduce((n, look) => n + look.length, 0) ?? 0,
      letGo() {
        packed = undefined;
      },
    },
  };
}

/** A picture that holds what another shows in a place nothing tells: covered whole where that shows a text. */
export const somewhereIn = ({ boxes, held, letGo }: Shown): Shown => ({
  boxes: (text) => (boxes(text).length ? [EVERYWHERE] : []),
  held,
  letGo,
});

/** A picture a test keeps. */
interface Pictured extends Painted {
  picture(): Buffer;
  /** Write it again wherever it stands. */
  put(png: Buffer): void;
  /** Attach it at the test's end, where it was not yet. */
  attach?(): void;
}

const kept = new WeakMap<TestInfo, Pictured[]>();

/**
 * How much the pictures of a test hold of their own at most, in bytes: some 250 of a window of 8,000 elements.
 * The oldest past it are covered whole where a later line keeps something secret.
 */
const HOLD_BYTES = 64 * 1024 * 1024;

/** Hold a picture a test wrote to what the test knows at its end; to nothing where the setting hides nothing in pictures. */
export function holdPicture(ti: TestInfo, picture: Pictured, most = HOLD_BYTES): void {
  if (!masking()) picture = { ...picture, masked: Infinity };
  const list = kept.get(ti) ?? [];
  kept.set(ti, list);
  list.push(picture);
  let bytes = list.reduce((n, p) => n + (p.shown.held?.() ?? 0), 0);
  for (const { shown } of list) {
    if (bytes <= most) break;
    bytes -= shown.held?.() ?? 0;
    shown.letGo?.();
  }
}

/**
 * Attach a file of the test's own folder as it stands there. Playwright's `attach` copies it to one named
 * by what it is called, and a step's picture is called by its line: a word of it that only a later line
 * keeps secret would stay in the name of that file, and in each report that says where it is.
 */
export function attachFile(ti: TestInfo, name: string, file: string, contentType: string): void {
  ti.attachments.push({ name, path: file, contentType });
}

/** A picture in a file of its own. */
export const inFile = (file: string): Pick<Pictured, 'picture' | 'put'> => ({
  picture: () => readFileSync(file),
  put: (png) => writeFileSync(file, png),
});

/** A page's changes as its log was read: those from one moment to another. */
interface Drained {
  from: number;
  to: number;
  texts: string[];
}
const drained = new WeakMap<Page, Drained[]>();
const drainsOf = (page: Page): Drained[] => {
  let list = drained.get(page);
  if (!list) drained.set(page, (list = []));
  return list;
};

/** What the log says of a word too long to be kept: what it was is not known. */
const CUT = '…';

/** What a page's change log told of two moments, for the pictures taken around them. */
export function noteChanges(page: Page, from: number, to: number, changes: ChangeEntry[]): void {
  const texts = changes.flatMap((c) => [c.text, c.name, c.value]).filter((t): t is string => !!t);
  drainsOf(page).push({ from, to, texts });
}

/**
 * How many elements a test's looks hold at most: each holds DevTools' reply, about 2.6 KB an element.
 * Of one past it only whether it shows a value is known, where its page was kept (`keptAs`).
 */
const HOLD_ELEMENTS = 30_000;
type HeldLook = Omit<Look, 'read'> & { read?: Look['read']; was?: ReturnType<typeof keptAs> };
const looks = new WeakMap<TestInfo, Map<Look, HeldLook>>();

/** A look a picture is asked of, held once for all of them. */
function held(ti: TestInfo, look: Look): HeldLook {
  let mine = looks.get(ti);
  if (!mine) looks.set(ti, (mine = new Map()));
  let one = mine.get(look);
  if (one) return one;
  mine.set(look, (one = { ...look }));
  let elements = [...mine.values()].reduce((n, l) => n + (l.read?.elements ?? 0), 0);
  for (const [of, old] of mine) {
    if (elements <= HOLD_ELEMENTS || old === one) break;
    elements -= old.read?.elements ?? 0;
    old.was = old.read && keptAs(old.read);
    old.read = undefined;
    mine.delete(of);
  }
  return one;
}

/** Where a look shows a text: nothing tells of one that is held no more whose page was not kept. */
const showsIn = (look: HeldLook, text: Sought): PictureBox[] =>
  look.read ? look.read.shows(text) : look.was && !look.was.hid ? [] : [EVERYWHERE];

/** The address and the document a stamp is of. */
const documentIn = (stamp: string | undefined): string | undefined =>
  /^[\s\S]*?\|\d+(?=\|)/.exec(stamp ?? '')?.[0];

/** A moment of a page: the looks around it, and what is known of its picture. */
interface Moment {
  before?: HeldLook;
  after?: HeldLook;
  /** The page's stamp then, and whether it was the same before the picture and after it. */
  stamp?: FeedStamp;
  still?: boolean;
  /** What was written and scrolled on the page by then, where nothing was as it was taken. */
  content?: string;
  /** What a style moved by itself just before the picture and just after it. */
  turns: Turns[];
  /** How often the page's log had been read once it was read for this picture. */
  logged?: number;
}

function momentOf(ti: TestInfo, page: Page): Moment {
  const m: Moment = { turns: [] };
  const last = looksAt(page, (look) => {
    m.after = held(ti, look);
  });
  m.before = last && held(ti, last);
  return m;
}

/** The look a picture was taken under: the same page, its boxes where they are in the picture, but for what a style moves. */
const under = ({ stamp, still, before, after }: Moment): HeldLook | undefined =>
  still ? [after, before].find((l) => l?.from === stamp!.any || l?.to === stamp!.any) : undefined;

/** Where a picture of a page's window at a moment shows a text (see the head of this file). */
function shownAt(page: Page, m: Moment, text: Sought): PictureBox[] {
  const same = under(m);
  if (same && ![...m.turns, ...same.turns].some((t) => turnsIn(t, text))) {
    const at = showsIn(same, text);
    // Nothing tells what turns in a closed shadow root, where it may stand.
    if (same.exact || !at.length) return at;
  }
  /** Whether it stood in a change between two moments, by the readings of the log from one to another. */
  const passed = (from: number, to: number, first = 0, last?: number) =>
    drainsOf(page)
      .slice(first, last)
      .some((d) => d.to >= from && d.from <= to && d.texts.some((t) => t === CUT || text.holds(t)));
  const mine = documentIn(m.stamp?.any);
  const of = (l: HeldLook | undefined) => (l && (!mine || documentIn(l.to) === mine) ? l : undefined);
  const [a, b] = [of(m.before), of(m.after)];
  const exact = m.stamp?.exact !== false && !!(a ?? b)?.exact;
  // Neither the page it shows nor what changed on it is known.
  if ((!a && !b) || !exact) return [EVERYWHERE];
  const was = a && showsIn(a, text);
  const then = b && showsIn(b, text);
  /** What a style moved by itself from the look before to the picture, and on to the look after it. */
  const upTo = [...(a?.turns ?? []), ...m.turns];
  const all = [...upTo, ...(b?.turns ?? [])];
  // Not there before, and in no change up to the picture, which nothing changed in as it was taken: it
  // came later, if at all, and then the log says so.
  if (m.still && was && !was.length && m.logged !== undefined && !passed(a!.at, Infinity, 0, m.logged))
    if (!turnedIn(upTo, text) && (!then?.length || passed(a!.at, Infinity, m.logged))) return [];
  if (passed(a?.at ?? 0, b?.at ?? Infinity) || turnedIn(all, text)) return [EVERYWHERE];
  if (!was?.length && !then?.length) return [];
  // At one place in both looks it stood there meanwhile, unless a script wrote or scrolled something both
  // before the picture and after it: that may have taken it away and back.
  const written = [a, m, b].flatMap((at) => at?.content ?? []);
  const untouched = new Set(written).size < written.length;
  return was && then && untouched && samePlaces(was, then) ? then : [EVERYWHERE];
}

const shownIn = (page: Page, m: Moment): Shown => ({
  boxes: (text) => shownAt(page, m, text),
  width: () => (under(m) ?? m.after ?? m.before)?.read?.drawn.viewport.width,
});

/** A picture Chrome sent of a page's window: of a moment that is over, whose stamp nobody asked. */
export const besideMoment = (ti: TestInfo, page: Page): Painted => ({
  masked: maskStamp(),
  shown: shownIn(page, momentOf(ti, page)),
});

/** How long a page is asked for its stamp beside a picture (ms): one that is busy answers when it is done. */
const ASK_MS = 1000;
const stampSoon = (page: Page): Promise<FeedStamp | undefined> =>
  Promise.race([
    pageStamp(page),
    new Promise<undefined>((done) => void setTimeout(done, ASK_MS, undefined).unref()),
  ]);

/** A picture of a page's window that is about to be taken: the page's stamp is asked now, and once it is `taken`. */
export async function besidePage(
  ti: TestInfo,
  page: Page,
): Promise<Painted & { taken(logged: boolean): Promise<void> }> {
  const masked = maskStamp();
  const m = momentOf(ti, page);
  m.stamp = await stampSoon(page);
  return {
    masked,
    shown: shownIn(page, m),
    /** `logged`: the page's changes up to it were read with it. */
    async taken(logged) {
      if (logged) m.logged = drainsOf(page).length;
      const then = await stampSoon(page);
      m.still = !!m.stamp && then?.any === m.stamp.any;
      if (then?.content === m.stamp?.content) m.content = then?.content;
      m.turns = [m.stamp?.turns, then?.turns];
    },
  };
}

/** A picture's name in the run: the hash of its bytes. */
export const pictureId = (png: Buffer): string => createHash('sha256').update(png).digest('hex').slice(0, 12);

const isPng = (bytes: Buffer): boolean => bytes[0] === 0x89;

/** A picture with boxes painted over; one that is no PNG, which nothing here can draw in, is covered whole. */
function pictureWithout(png: Buffer, boxes: PictureBox[], width?: number): Buffer {
  if (!isPng(png)) return encodePng({ width: 1, height: 1, data: new Uint8Array(COVER) });
  const image = decodePng(png);
  return paintedOver(image, boxes, width ? width / image.width : 1);
}

function paintAgain(p: Pictured, boxes: PictureBox[], width?: number): void {
  const was = p.picture();
  const now = pictureWithout(was, boxes, width);
  p.put(now);
  // The run log calls a picture by its bytes.
  recordEvent({ type: 'repainted', img: pictureId(was), hash: pictureId(now) });
}

/**
 * At the test's end, once it knows all its secrets and before any report reads its files: each picture
 * that shows one found since it was taken is painted over, and those still to be attached are.
 */
export async function finishPictures(ti: TestInfo): Promise<void> {
  const list = kept.get(ti) ?? [];
  kept.delete(ti);
  for (const p of list) {
    const late = screenMasks(p.masked);
    try {
      const boxes = late.length ? p.shown.boxes(sought(late)) : [];
      if (boxes.length) paintAgain(p, boxes, p.shown.width?.());
    } catch {
      // What cannot be told of a picture is taken to show.
      paintAgain(p, [EVERYWHERE]);
    }
    p.attach?.();
  }
  looks.delete(ti);
}
