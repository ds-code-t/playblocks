// Masking in pictures: a masked value never shows in a stored picture. Where the page draws one (in
// its text, in a field's typed value, in a shadow root, in a frame) is read from outside, and those
// boxes are painted over on the stored picture; the page itself is never written. Masking works by
// value, not by where it was typed: a value submitted in one field and shown elsewhere later is
// covered there too. No OCR: text drawn on a canvas cannot be found.
//
// Every picture that is kept is taken with this cover (`setPictureCover`): a step's, the one of a
// failure, a kept page's pictures of its frames, a screen block's. What Chrome sends by itself as the
// page changes (the failure recording) is painted here (`keptSmall`), or taken anew. A desktop app's
// window is painted by its accessibility tree (`keptWindow`).
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Page, TestInfo } from '@playwright/test';
import {
  boxesShowing,
  covering,
  coverOver,
  EVERYWHERE,
  outside,
  paintedOver,
  type PictureBox,
  samePlaces,
  setPictureCover,
  type ShownNode,
  type SmallPicture,
  type Sought,
  type Unshown,
  useMaskedWords,
  windowOf,
} from '../driver-browser/index.ts';
import { recordEvent, RUNNERS_PICTURE } from '../records/index.ts';
import { decodePng, whereUnlike } from '../select/index.ts';
import { currentSettings } from '../settings/index.ts';
import { ATTR, behind, showsNow, type SNode, type Snapshot, useKeptWords } from '../snapshot/index.ts';
import {
  bareOf,
  edgesOf,
  fieldsTogether,
  halfTyped,
  type Hidden,
  holdsValue,
  knownApart,
  MASK,
  maskedStretches,
  maskStamp,
  maskText,
  screenMasks,
} from '../template/index.ts';
import { type ChangeEntry, feedOf, turnedIn, type Turns, turnsIn } from '../watch/index.ts';
import { pageStamp } from './capture.ts';

/** Where a text shows a masked value, one of `only` where they are given: from, and up to. */
const maskedParts = (text: string, only?: Hidden[]) =>
  maskedStretches(text, false, only).map(([from, to]): [number, number] => [from, to]);

const isOne = (a: ShownNode, b: ShownNode) => a.backend === b.backend && a.frame === b.frame;

/**
 * What a page's texts are looked through for: any of these values, a long one in groups or in capitals too, which
 * nobody may have heard the page say yet, and a part of one that a text shows so far.
 */
export const sought = (values: Hidden[]): Sought => {
  const edges = edgesOf(values);
  const apart = [...new Set(values.map((m) => bareOf(m.value)))].filter(knownApart);
  const inGroups = (text: string) => {
    const letters = apart.length && /\p{N}/u.test(text) ? bareOf(text) : '';
    return !!letters && apart.some((value) => letters.includes(value));
  };
  return {
    holds: (text) =>
      values.some((m) => holdsValue(text, m)) || inGroups(text) || edges(text, 'seen').length > 0,
    across: (texts) => maskedParts(texts, values),
    together: (fields) => fieldsTogether(fields, values).keys(),
  };
};

/** What a page's texts are looked through for: a masked value, or the letters of one typed at this moment. */
function hiding(): Sought | undefined {
  const masks = screenMasks();
  if (!masks.length) return undefined;
  const of = sought(masks);
  // A secret typed as the picture is taken: the letters that stand there so far.
  const half = halfTyped();
  return {
    ...of,
    holds: (text) => !!text && (of.holds(text) || half(text)),
    across: (texts) => maskedParts(texts),
  };
}

/** An element of an app's window as it was read, as far as a picture of the window asks. */
interface WindowPart {
  /** What it is called, what it holds, and the words in it. */
  name: string;
  value: string;
  text: string;
  /** Where it stands on the screen. */
  box?: PictureBox;
  /** It shows now: nothing need be opened to see it. */
  shows: boolean;
  /** The app says that it stands on the screen, and not where. */
  unplaced?: true;
  /** What it is in, by its place among them. */
  in?: number;
}

/** What an app's window held as it was read: a picture of it is painted over by this. */
export interface WindowLook {
  /** Where its top left corner stood on the screen. */
  corner: { x: number; y: number };
  parts: WindowPart[];
}

const by = (boxes: PictureBox[], dx: number, dy: number): PictureBox[] =>
  boxes.map((b) => ({ ...b, x: b.x + dx, y: b.y + dy }));

/** What a window holds, by its tree. */
function lookAt(snap: Snapshot): WindowLook {
  const corner = snap.file.frame?.origin ?? { x: 0, y: 0 };
  const place = new Map(snap.nodes.map((n, i) => [n.ref, i]));
  const parts = snap.nodes.map((n): WindowPart => {
    const { name, text, box } = n;
    const around = n.parent === undefined ? undefined : place.get(n.parent);
    return {
      name,
      value: snap.heldValue(n) ?? '',
      text,
      ...(box ? { box: { x: box.x + corner.x, y: box.y + corner.y, width: box.w, height: box.h } } : {}),
      shows: showsNow(n),
      ...(n.el.hasAttribute(ATTR.unplaced) && !behind(n) ? { unplaced: true } : {}),
      ...(around === undefined ? {} : { in: around }),
    };
  });
  return { corner, parts };
}

/** Whether the middle of a box is in another. */
const middleIn = (a: PictureBox, b: PictureBox): boolean => {
  const [x, y] = [a.x + a.width / 2, a.y + a.height / 2];
  return x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height;
};

/**
 * Where on the screen a window shows what is sought: the innermost of its elements that do. One that holds it in
 * an element with no place, or one that is closed, draws it itself (a closed drop-down, a tab), and so does one
 * that is called so or holds it where the element in it stands beside it (an open drop-down over its list). Of one
 * that the app has on the screen without saying where, all of what is next round it: it stands in that.
 */
function windowBoxes({ parts }: WindowLook, sought: Sought): PictureBox[] {
  const holds = (text: string) => !!text && sought.holds(text);
  const together = new Set(sought.together?.(parts.map((p) => p.value)));
  const own = new Set(parts.filter((p, i) => holds(p.name) || holds(p.value) || together.has(i)));
  const all = parts.filter((p) => own.has(p) || holds(p.text));
  /** What an element is in, from the nearest on. */
  const round = (p: WindowPart): WindowPart[] => {
    const out: WindowPart[] = [];
    for (let at = p.in; at !== undefined; at = parts[at].in) out.push(parts[at]);
    return out;
  };
  const outer = new Set<WindowPart>();
  for (const p of all) {
    const { box, shows } = p;
    if (!box || !shows) continue;
    for (const r of round(p)) if (!own.has(r) || (r.box && middleIn(box, r.box))) outer.add(r);
  }
  const somewhere = all.flatMap((p) => {
    const next = p.box || !p.unplaced ? undefined : round(p).find((r) => r.box);
    return next?.box ? [next.box] : [];
  });
  return [...all.flatMap((p) => (p.box && !outer.has(p) ? [p.box] : [])), ...somewhere];
}

/** What an app's window is pictured through: its tree, and its pixels. */
interface AppWindow {
  snap(): Promise<Snapshot>;
  driver: { screenshot(): Promise<Buffer> };
}

/** What tells where a picture of an app's window shows a text. */
interface WindowMoment {
  /** The window just before the picture and just after it; none where nothing is ever hidden in pictures. */
  looks: WindowLook[];
  /** What was drawn otherwise a moment later, in the picture's own pixels: a box round all of it. */
  stirred?: PictureBox;
}

/** A picture of an app's window as it may be kept. */
interface WindowPicture extends WindowMoment {
  png: Buffer;
  /** Something was painted over in it. */
  covered: boolean;
  /** Which masks were known just before it was taken (`maskStamp`): it is painted over for these. */
  masked: number;
  /** The window as it was read after it; none where nothing is ever hidden in pictures. */
  after?: Snapshot;
}

/** What differs between two pictures of a window: a box round all of it, nothing where they are the same. */
function stirredIn(was: Buffer, then: Buffer): PictureBox | undefined {
  if (was.equals(then)) return undefined;
  const [a, b] = [decodePng(was), decodePng(then)];
  return a.width === b.width && a.height === b.height ? whereUnlike(a, b) : EVERYWHERE;
}

/** Boxes on the screen, set into a picture of the window that was cut there where it stood at a look, with what stirred. */
const setInto = ({ corner }: WindowLook, boxes: PictureBox[], stirred?: PictureBox): PictureBox[] =>
  boxes.length ? [...by(boxes, -corner.x, -corner.y), ...(stirred ? [stirred] : [])] : [];

/**
 * The one way an app's window is pictured to be kept: its tree is read just before and just after, and
 * what shows a masked value is painted over as on a page. A window may glide while it is pictured, so
 * where the two reads differ on that, it is pictured again, and one that never stands still loses the
 * whole way between them (`covering`). Its tree is slow to read, and says at once where a thing ends its way:
 * what goes and comes back between two reads, or is still drawn on its way, is in neither. So the window is
 * pictured once more after them, and what differs is covered with the value. `read` is its tree where it was
 * read a moment ago.
 */
export async function keptWindow(app: AppWindow, read?: Snapshot): Promise<WindowPicture> {
  if (!masking())
    return { png: await app.driver.screenshot(), covered: false, masked: maskStamp(), looks: [] };
  const asked: { look: WindowLook; masked: number; snap: Snapshot }[] = [];
  const cover = async (): Promise<Unshown> => {
    const snap = (!asked.length && read) || (await app.snap());
    const look = lookAt(snap);
    asked.push({ look, masked: maskStamp(), snap });
    const sought = hiding();
    return { boxes: sought ? windowBoxes(look, sought) : [], passed: false };
  };
  const [png, shown] = await covering({ cover }, () => app.driver.screenshot());
  // One that has closed since is told of by nobody.
  const stirred = await app.driver.screenshot().then(
    (then) => stirredIn(png, then),
    () => EVERYWHERE,
  );
  const [before, after] = asked.slice(-2);
  const boxes = setInto(before.look, shown, stirred);
  return {
    png: boxes.length ? paintedOver(decodePng(png), boxes, 1) : png,
    covered: boxes.length > 0,
    masked: before.masked,
    looks: [before.look, after.look],
    after: after.snap,
    ...(stirred ? { stirred } : {}),
  };
}

type Box = NonNullable<SNode['box']>;
/** Two boxes as one round both. */
const roundBoth = (a: Box, b: Box): Box => {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
};
const NOTHING: PictureBox = { x: 0, y: 0, width: 0, height: 0 };
/** So often an element that moves is pictured again. */
const TRIES = 3;

/**
 * A picture of an app's window for the sake of one element, and where in it that stands, as the window was `read`
 * a moment ago. Where it moved meanwhile, or anything was drawn otherwise a moment later (it may be on its way still
 * where the tree has it at its end), it is pictured again; of one that never stands still all of its way is given,
 * so that the whole of it is in there.
 */
export async function keptPart(
  app: AppWindow,
  read: Snapshot,
  ref: string,
): Promise<{ pic: WindowPicture; box?: Box }> {
  for (let tries = 1, was = read; ; tries++) {
    const pic = await keptWindow(app, was);
    const then = pic.after ?? (await app.snap());
    const [from, to] = [was, then].map((snap) => snap.byRef.get(ref)?.box);
    if (!from || !to) return { pic, box: from ?? to };
    const box = roundBoth(from, to);
    const still = box.w === from.w && box.h === from.h;
    // Of a window that is no more, or of another size, nothing says what stirred.
    const stirred = pic.stirred === EVERYWHERE ? undefined : pic.stirred;
    if ((still && !stirred) || pic.stirred === EVERYWHERE || tries === TRIES) {
      const { x, y, width: w, height: h } = stirred ?? NOTHING;
      const there = x < box.x + box.w && box.x < x + w && y < box.y + box.h && box.y < y + h;
      return { pic, box: there ? roundBoth(box, { x, y, w, h }) : box };
    }
    was = then;
  }
}

/**
 * Where a picture of an app's window shows what is sought, by the window before the picture and after it: the
 * way between the two where it moved, and the whole picture where it came or went meanwhile.
 */
export function windowShows({ looks, stirred }: WindowMoment, sought: Sought): PictureBox[] {
  const [was = [], then = []] = looks.map((look) => windowBoxes(look, sought));
  if (was.length !== then.length) return [EVERYWHERE];
  if (!was.length) return [];
  const still = samePlaces(was, then);
  const boxes = still ? then : coverOver([was, then].map((boxes) => ({ boxes, passed: false })));
  return setInto(looks[0], boxes, stirred);
}

/**
 * What the page's change log says of masked values since a moment: whether one came, went or changed, and whether
 * one came and was gone again, which no look at the page sees, nor where it was; with `standing`, one that stood
 * there at that moment and is gone too.
 */
async function cameOrWent(
  page: Page,
  since: number,
  standing = false,
): Promise<{ passed: boolean; unseen: boolean }> {
  // Of a field that held one once no entry says what it holds.
  const told = (e?: ChangeEntry) =>
    [e?.text, e?.name, e?.value].some((said) => said?.includes(MASK)) ||
    (e?.value === '[redacted]' && !e.dots);
  const feed = feedOf(page);
  const passed = (await feed.changes(since)).some(told);
  if (!passed && !standing) return NONE;
  const unseen = (await feed.passed(since, standing)).some((e) => told(e.was) && !told(e.now));
  return { passed, unseen };
}
const NONE = { passed: false, unseen: false };

/** Where each page's masked values stood a moment ago: one on its way may be read twice at one place. */
const trails = new WeakMap<Page, { at: number; boxes: PictureBox[] }[]>();
const TRAIL_MS = 1000;

/** Whether the masked values a page shows moved within the last moments; where they stand now is noted. */
function moving(page: Page, at: number, boxes: PictureBox[]): boolean {
  const trail = (trails.get(page) ?? []).filter((t) => at - t.at < TRAIL_MS);
  trails.set(page, [...trail, { at, boxes }]);
  return trail.some((t) => t.boxes.length === boxes.length && !samePlaces(t.boxes, boxes));
}

/**
 * Where what shows a masked value stood in the frames since a moment, where that is not one place alone: a
 * script, a style, a drawing or a `<marquee>` may take it away and back between two asks. These nodes are
 * looked at from now on; in a frame, or where something is zoomed, nothing tells which part of the picture one
 * that moved was in. One that is not drawn at either ask stood somewhere all the same where a style showed it
 * between them. `sure`: each of those drawn was looked at all that time.
 */
async function strayed(
  page: Page,
  nodes: ShownNode[],
  since: number,
): Promise<{ been: PictureBox[]; sure: boolean }> {
  const ago = Date.now() - since;
  const trails = await feedOf(page).trails(nodes, since);
  const sure = nodes.every((n, i) => n.away || (trails[i]?.ago ?? 0) >= ago);
  const been = trails.flatMap((trail, i) => {
    const { out, away } = nodes[i];
    if (!trail?.round || (trail.still && !away)) return [];
    if (!out) return [EVERYWHERE];
    const [left, top, right, bottom] = trail.round;
    return [
      {
        x: left - out.left,
        y: top - out.top,
        width: right - left + out.left + out.right,
        height: bottom - top + out.top + out.bottom,
      },
    ];
  });
  return { been, sure };
}

/** So many of the nodes that show a masked value are looked at frame by frame. */
const TRAILS = 50;

/**
 * A picture's cover for masked values (`shot`'s `cover`, asked before the picture and after it):
 * where they show now, whether one came, went or changed since it was asked before, or moved just now, and
 * where one stood meanwhile. An ask reads the page again when its change feed says something changed since the
 * last read, and always while a value shows or stands in what a style moves, which it may with nothing
 * changing; `shown` is how many boxes the last read found, and `nodes` what shows them. Of a picture that nobody
 * asked for, and that may be older than the ask before, it is told when it was `taken`: of one older than the first
 * ask of all nothing tells where a value stood in it. A closed shadow root is followed from the first ask that finds
 * it: until then what came and went there was told nobody (`unheard`).
 */
export function maskCover(
  page: Page,
  on: boolean,
): {
  cover: (taken?: number) => Promise<Unshown>;
  shown: () => number;
  nodes: () => ShownNode[];
  unheard: () => boolean;
} {
  let unheard = false;
  let last:
    | { at: number; stamp: string | undefined; boxes: PictureBox[]; nodes: ShownNode[]; turns: Turns[] }
    | undefined;
  return {
    shown: () => last?.boxes.length ?? 0,
    nodes: () => last?.nodes ?? [],
    unheard: () => unheard,
    cover: async (taken = Infinity) => {
      if (!on || !hiding()) return { boxes: [], passed: false };
      const at = Date.now();
      // The stamp is taken before the read: a change in between only makes the next ask read again. With
      // it comes what a page's own script made of a secret, so what is looked for is asked after it.
      const now = await pageStamp(page).catch(() => undefined);
      const stamp = now?.any;
      const changed = !!last && (stamp === undefined || stamp !== last.stamp);
      const older = !last && taken < at;
      const { passed, unseen } =
        changed || older ? await cameOrWent(page, last?.at ?? taken, older).catch(() => NONE) : NONE;
      const sought = hiding();
      if (!sought) return { boxes: [], passed: false };
      const turns = turnsIn(now?.turns, sought);
      const read =
        !last || changed || turns || last.boxes.length ? await boxesShowing(page, sought) : undefined;
      const { boxes, nodes } = read ?? last!;
      const fresh =
        !!read?.closed.length && (await feedOf(page).newRoots({ open: false, closed: read.closed }));
      unheard ||= fresh;
      const then = last?.nodes ?? [];
      const both = [...then, ...nodes.slice(0, TRAILS).filter((n) => !then.some((t) => isOne(t, n)))];
      const since = Math.min(last?.at ?? at, taken);
      const { been, sure } = await strayed(page, both, since).catch(() => ({
        been: [EVERYWHERE],
        sure: true,
      }));
      const before = !sure && taken < Infinity;
      // What a style moves may end its way as it is read: which way it is on is asked again after it.
      const after = turns ? await pageStamp(page).catch(() => undefined) : now;
      const seen = [now?.turns, after?.turns];
      const turned =
        unseen ||
        (older && (passed || turns || boxes.length > 0)) ||
        turnedIn([...(last?.turns ?? []), ...seen], sought);
      const how = {
        ...(turned ? { turned } : {}),
        ...(last && been.length ? { been, ...(before ? { before } : {}) } : {}),
      };
      last = { at, stamp, boxes, nodes: nodes.slice(0, TRAILS), turns: seen };
      return { boxes, passed: moving(page, at, boxes) || passed || fresh, ...how };
    },
  };
}

/** Whether pictures hide masked values (the setting); one taken outside a step hides them. */
export function masking(): boolean {
  try {
    return currentSettings().maskScreenshots;
  } catch {
    return true;
  }
}

/** Whether a masked value may show in a picture of a page now. */
export const mayShowMasked = (): boolean => masking() && screenMasks().length > 0;

/** When each page was last pictured for a step, or whoever else waits for its picture, and where a masked value showed. */
const pictured = new WeakMap<Page, { at: number; boxes: PictureBox[] }[]>();

/** The cover of a picture somebody waits for (`maskCover`): what it was asked is noted. */
export function pictureCover(page: Page, on: boolean): ReturnType<typeof maskCover> {
  const masks = maskCover(page, on);
  return {
    ...masks,
    cover: async () => {
      const at = Date.now();
      const said = await masks.cover();
      pictured.set(page, [...(pictured.get(page) ?? []).slice(-20), { at, boxes: said.boxes }]);
      return said;
    },
  };
}

// Asked at each picture, also before any value is masked: a secret may be typed while it is taken.
setPictureCover((page) => (masking() ? pictureCover(page, true).cover : undefined));

// A kept page is masked by value: a masked text is written in it as the page holds it, not in the
// letters a style draws.
useMaskedWords(
  (text) => maskText(text) !== text,
  (text) => maskedParts(text),
);
useKeptWords(maskText);

/** A picture of one grey dot, in the place of one that may show a masked value and was not taken here. */
const DOT = 'data:image/gif;base64,R0lGODlhAQABAIAAAICAgAAAACH5BAAAAAAALAAAAAABAAEAAAICRAEAOw==';

/**
 * A report another program wrote of a page (Lighthouse), as it may be kept: known secrets masked in its
 * text, and its pictures of the page left out while one may show in them, since none was covered.
 */
export const keptReport = (html: string): string =>
  maskText(mayShowMasked() ? html.replace(/data:image\/(?:png|jpeg|webp);base64,[\w+/=]+/g, DOT) : html);

const smallCovers = new WeakMap<Page, { cover: ReturnType<typeof maskCover>['cover']; before: Unshown }>();

/** How long before it came Chrome may have taken a small picture (ms). */
const COMING = 100;

/**
 * A small picture Chrome sent of a page as it changed, as it may be kept: painted over where a masked
 * value shows now or did at the picture before, and along its way between the two.
 */
export async function keptSmall(page: Page, p: SmallPicture): Promise<Buffer> {
  if (!mayShowMasked()) return p.png;
  let c = smallCovers.get(page);
  if (!c)
    smallCovers.set(page, (c = { cover: maskCover(page, true).cover, before: { boxes: [], passed: false } }));
  const now = await c.cover(p.at - COMING);
  const boxes = coverOver([c.before, now]);
  c.before = { boxes: now.boxes, passed: false };
  return boxes.length ? paintedOver(p.image, boxes, p.scale) : p.png;
}

/** How long before its file the runner's picture may have been taken (ms). */
const PICTURED = 500;

/** Whether a page's document is younger than a moment: what it showed then is not known. */
async function openedSince(page: Page, since: number): Promise<boolean> {
  const cdp = await outside(page);
  if (!cdp) return true;
  await cdp.send('Performance.enable');
  const { metrics } = await cdp.send('Performance.getMetrics');
  const at = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
  return (at('Timestamp') - at('NavigationStart')) * 1000 < Date.now() - since;
}

/**
 * Paint over in a picture the runner took of a page what shows there; undefined where it is another page's.
 * `written` is when its file was: it was taken a moment before, and after the last picture of the page that
 * a step waited for.
 */
async function paintedAs(png: Buffer, page: Page, written: number): Promise<Buffer | undefined> {
  const looked = pictured.get(page)?.findLast(({ at }) => at < written);
  const since = Math.max(written - PICTURED, looked?.at ?? 0);
  const image = decodePng(png);
  const w = await windowOf(page);
  /** Its pixels for one CSS pixel, where it has the shape of this. */
  const scaleTo = (width: number, height: number) => {
    const px = image.width / width;
    return Math.abs(image.height - height * px) <= 2 * px ? px : undefined;
  };
  const whole = scaleTo(w.width, w.height) === undefined;
  const px = scaleTo(w.width, w.height) ?? scaleTo(w.pageWidth, w.pageHeight);
  if (px === undefined) return undefined;
  // What a page writes letter by letter is found to be a secret by its log, read first.
  const { passed, unseen } = await cameOrWent(page, since, true);
  const { cover, nodes, unheard } = maskCover(page, true);
  const asked = [await cover(), await cover()];
  // Where it stood in the picture before, it may be no more: something of the test's end may have cleared a field.
  const stands = (box: PictureBox) => asked.some((a) => a.boxes.some((b) => samePlaces([b], [box])));
  const left = looked?.boxes.filter((box) => !stands(box)) ?? [];
  if (left.length) asked.push({ boxes: left, passed: false });
  if (passed || (await openedSince(page, since))) asked.push({ boxes: [], passed: true });
  // Which way a style moved it when that picture was taken, nobody asked. Nor is it known where one stood that
  // something may have moved since, unless it was looked at from then on, nor what came and went in a closed
  // shadow root that nobody followed.
  const sought = hiding();
  const { been, sure } = await strayed(page, nodes(), since);
  if (
    unseen ||
    unheard() ||
    (sought && turnsIn((await pageStamp(page))?.turns, sought)) ||
    // One that a script moved by an animation of its own may be back by now, and nothing says that it was away.
    (sought && turnsIn(await feedOf(page).ranSince(since), sought)) ||
    (!sure && (await feedOf(page).changedSince(since)))
  )
    asked.push({ boxes: [], passed: true, turned: true });
  else if (been.length) asked.push({ boxes: [], passed: false, been });
  const [dx, dy] = whole ? [w.scroll.x, w.scroll.y] : [0, 0];
  const boxes = coverOver(asked).map((b) => ({ ...b, x: b.x + dx, y: b.y + dy }));
  return boxes.length ? paintedOver(image, boxes, 1 / px) : png;
}

/**
 * The pictures Playwright took of a test's pages as it ended (`use: { screenshot }`), painted over where
 * a masked value shows, before any report is told of them. Which page each is of is not said, so each
 * loses what shows on any page of its shape. The reporter is told which were looked at, and whether one
 * that comes later may show such a value: that of a browser the test closed itself, when nothing tells
 * any more what showed in it.
 */
export async function coverRunnersPictures(info: TestInfo, pages: Page[]): Promise<void> {
  const taken = info.attachments.flatMap(({ name, path }) =>
    name === 'screenshot' && path && RUNNERS_PICTURE.test(path) ? [path] : [],
  );
  const hides = mayShowMasked();
  for (const path of hides ? taken : []) {
    const written = statSync(path).mtimeMs;
    const was = readFileSync(path);
    let png: Buffer = was;
    let known = false;
    for (const page of pages) {
      const painted = await paintedAs(png, page, written).catch(() => undefined);
      if (painted) [png, known] = [painted, true];
    }
    if (!known) png = paintedOver(decodePng(was), [EVERYWHERE], 1);
    if (png !== was) writeFileSync(path, png);
  }
  if (hides || taken.length)
    recordEvent({ type: 'covered', pictures: taken.map((path) => basename(path)), hides });
}
