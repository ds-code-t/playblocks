// Tense on checks, as one option beside negation:
//   present  is visible, is "x"                     (now)
//   past     was visible, was "x"                   (at some moment since the last block; it may
//                                                    still be so now)
// Negation combines with both: was not visible (at no moment since the last block). The time window
// is a third option: "since the last block" by default; "in the last 5 seconds" reaches as far back
// as the change log keeps.
//
// The change log: what appeared, changed or went away on a page, kept by the change feed's one
// observer (src/watch/index.ts), so a check can ask about the past, even about a toast that showed
// for a moment between two steps.
//
// A check of the past is the check itself, asked of the page as it stood at each moment of its time
// (`heldSince`): what a thing is, where it stands and what is claimed of it are told as they are now.
import type { Page } from '@playwright/test';
import type { Driver } from '../driver/index.ts';
import {
  type Description,
  getCategory,
  seeksUnseen,
  stateShows,
  thingLabel,
  typeTags,
} from '../element-types/index.ts';
import { type ChangeEntry, feedOf, type HolderName, lettersOf } from '../watch/index.ts';
import { PbError, reaches } from '../registry/index.ts';
import { applyOverrides, Snapshot, sourceLevel } from '../snapshot/index.ts';
import { reachOf } from '../settings/index.ts';
import { MASK } from '../template/index.ts';
import { placeWordIn } from './bind.ts';
import { withThresholds } from './capture.ts';
import { aboutPresence } from './checks.ts';
import { type DriverHost, type DriverState, finder } from './finder.ts';
import { listOf, said, type StepAction, type Target } from './grammar.ts';
import { HeldNode, heldThing, heldTogether, placesOf, type PlaceWords } from './held.ts';
import { passable } from './loop.ts';
import { phraseOnDriver } from './ondriver.ts';

export type Tense = 'past';

/** Keep the change log on a page (on the document it shows now, and on each one after it). */
export async function recordChanges(page: Page | undefined): Promise<void> {
  if (!page || typeof page.context !== 'function') return;
  // The change feed's observer is an isolated script: kept only where the steps' level reaches it
  // (below it a check about the past is refused by the one rule).
  if (!reaches(reachOf('steps').level, sourceLevel('feed-observer'))) return;
  try {
    await feedOf(page).keep('log');
  } catch {
    // A page that is gone, or no browser's page at all: there is no past to ask about.
  }
}

/** The page's change log since a moment. */
export async function changesSince(page: Page, since: number): Promise<ChangeEntry[]> {
  return feedOf(page).changes(since);
}

/**
 * What a claim about the past asks of each moment, and whether it must hold at none: `was not visible`
 * says so, and so does `no "Error" Text was visible`, which is no claim that there was a moment without.
 */
export function atSomeMoment(a: StepAction): { some: StepAction; none: boolean } {
  const some: StepAction = { ...a, not: false };
  const list = listOf(a.target);
  const d = a.target as Description | undefined;
  const check = a.lex?.check;
  const { subject } = check ?? {};
  let no = false;
  if (list?.quantifier === 'none') {
    no = true;
    some.target = { ...(a.target as object), list: { ...list, quantifier: 'any' } } as unknown as Target;
  } else if (d?.quantity === 'no') {
    no = true;
    some.target = { ...d, quantity: 'any' };
  } else if (subject?.kind === 'thing' && subject.quant === 'no') {
    no = true;
    some.lex = { ...a.lex, check: { ...check!, subject: { ...subject, quant: 'any' } } };
  } else if (subject?.kind === 'list' && /^(?:no|none)$/.test(subject.how?.word ?? '')) {
    no = true;
    some.lex = { ...a.lex, check: { ...check!, subject: { ...subject, how: { word: 'any' } } } };
  }
  return { some, none: !!a.not !== no };
}

/** How long a check of the past asks the page of moment after moment (ms), a page that never stands still. */
const ASKED_MS = 10_000;

/** A thing, and those it is placed by. */
const placedIn = (d: Description): Description[] => [d, ...d.context.flatMap((c) => placedIn(c.target))];

/** The states told by what an element says itself or stands in, never by what it holds. */
const ITS_OWN = new Set(
  'checked unchecked selected unselected enabled disabled expanded collapsed pressed unpressed required optional focused editable read-only current busy inert'.split(
    ' ',
  ),
);

/**
 * Whether the answer to a claim about a thing hangs on where the words that name it stand, and on the
 * controls: that it shows, a state of its own as it is shipped, and what a text or a field says. Any other
 * may hang on whatever the page holds.
 */
function hangsOnWords(a: StepAction, { category }: Description): boolean {
  if (aboutPresence(a.expect)) return true;
  if (a.value === undefined) return ITS_OWN.has(a.expect ?? '') && !stateShows(a.expect!, category);
  return (
    !!getCategory(category ?? '')?.textOnly ||
    typeTags(category).some((tag) => tag === 'typeable' || tag === 'choosable')
  );
}

/**
 * The places a check of the past looks in, taken before anything is looked for now. One nothing was found in
 * yet is asked by its words of each moment (`in the 2nd Row, …`: the row that was the 2nd then).
 */
export const placesAsked = (at: DriverState) => placesOf(at).map((x) => [x, x.open] as const);

/** Where a check of the past is asked: the page, the place its line looks in, and how a phrase there runs. */
interface AskedOf {
  page: Page;
  place: DriverState;
  /** What `it` is, for a claim that says so of what it asks. */
  it: readonly HeldNode[];
  /** The elements that say where, each with its words where they say which it is (`placesAsked`). */
  places: ReturnType<typeof placesAsked>;
  run: Pick<NonNullable<Parameters<typeof phraseOnDriver>[2]>, 'kit' | 'mode' | 'scope' | 'elsewhere'>;
  /** A text with its references filled. */
  text(t: string): string;
  /** Whether it must hold at no moment. */
  none: boolean;
  /** An element held, as the past page knows it; undefined where it is gone from the page. */
  nameOf(held: HeldNode): Promise<HolderName | undefined>;
  /** Whether no person can see what the claim names now, and not because something lies over it. */
  unseen(): Promise<boolean>;
}

/**
 * Whether a claim held at some moment since then: the claim itself, asked of the page as it stood at each
 * moment something changed that it can hang on. The words of its things say what that is: where they stand
 * as they stood, so does the answer. Styles say what showed; what stood unchanged all along is as the page
 * shows it now, unless it lies under something, which may have come since.
 */
export async function heldSince(a: StepAction, since: number, p: AskedOf): Promise<boolean> {
  const place = placeWordIn([p.place.with, p.place.apart]);
  if (place)
    throw new PbError('E_UNSUPPORTED', `${said(a)}: cannot tell what was \`${place}\` it then`, {
      possibleCause:
        'this may be because nothing keeps where things stood; `in`, `before` and `after` are told',
    });
  const past = await feedOf(p.page).past(since);
  const moments = past?.moments(since) ?? [];
  if (!past || !moments.length)
    throw new PbError('E_STATE', `${said(a)}: nothing tells how the page stood since ${clock(since)}`, {
      possibleCause: 'this may be because the page was closed, or its log was not kept at the level in force',
    });
  const target = a.target && !('it' in a.target) && !listOf(a.target) ? (a.target as Description) : undefined;
  const things = [...(target ? placedIn(target) : []), ...p.it.map((x) => heldThing(x))];
  // An element held stands where it stood: found again by its likeness, it could be another there.
  const held = new Map<HeldNode, string>();
  for (const d of things) {
    if (!(d.held instanceof HeldNode)) continue;
    const name = await p.nameOf(d.held);
    const ref = name && past.refOf(name);
    if (!ref)
      throw new PbError('E_STATE', `${said(a)}: cannot tell where ${thingLabel(d)} stood`, {
        possibleCause: 'this may be because it is gone from the page, or stands in a frame of another site',
      });
    held.set(d.held, ref);
  }
  const placed: Placed[] = [];
  for (const [place, open] of p.places) {
    const name = open ? undefined : await p.nameOf(place);
    placed.push({ place, open, ref: name && past.refOf(name) });
  }
  const words = [
    ...things.map((d) => (d.text === undefined || d.match === 'regex' ? '' : p.text(d.text))),
    // The first words of a place with no name of its own are not all it says.
    ...placed.map(({ place: { words: w } }) => (w.endsWith('…') ? '' : w)),
  ];
  const byWords = !!target && hangsOnWords(a, target) && words.every((w) => lettersOf(w));
  const named = !!target && !!lettersOf(words[0]!) && !seeksUnseen(a.expect ?? '');
  // Only the words of a text name it: a control may be called by a label that stands elsewhere.
  const ofText = things.every((d) => getCategory(d.category ?? '')?.textOnly);
  // What has stood unchanged up to now is as out of sight as the page shows it now; a cover may have come since.
  const last = past.like(moments.at(-1)!, words);
  const asNow = byWords && aboutPresence(a.expect) && last.found.some(Boolean) && (await p.unseen());
  const asked = new Set<string>();
  let doubt: unknown;
  const end = Date.now() + ASKED_MS;
  for (const t of moments) {
    const like = past.like(t, words);
    // What the claim names is not on the page at all.
    if (named && !like.found[0]) continue;
    const controls = ofText ? '' : like.controls;
    if (asNow && t >= last.since && like.as === last.as && (ofText || controls === last.controls)) continue;
    const on = byWords ? [like.as, like.beside, controls].join('\n') : past.at(t);
    if (asked.has(on)) continue;
    asked.add(on);
    if (Date.now() > end) {
      throw new PbError(
        'E_STATE',
        `${said(a)}: cannot tell: the page changed too often since ${clock(since)} to look at each moment`,
        {
          possibleCause:
            'this may be because something on it changes all the time; a thing named by its words, or a shorter time, leaves less to look at',
        },
      );
    }
    try {
      if (await holdsOn(past.at(t), a, p, held, placed)) return true;
    } catch (e) {
      if ((e as PbError).code !== 'E_AMBIGUOUS') throw e;
      // Two that fit both showed: none was seen is not so. Any other claim leaves open which is meant.
      if (p.none && aboutPresence(a.expect)) return true;
      doubt ??= e;
    }
  }
  if (doubt) throw doubt;
  if (past.from > since)
    throw new PbError(
      'E_STATE',
      `${said(a)}: cannot tell: the page changed so much that only what it showed since ${clock(past.from)} is kept`,
      {
        possibleCause:
          'this may be because it draws much of itself anew all the time; a shorter time is told',
      },
    );
  return false;
}

/** A place the line looks in, on the page as it stood: by its words, or the element by its ref there. */
interface Placed {
  place: HeldNode;
  open?: PlaceWords;
  ref?: string;
}

/** Whether a claim holds on a page as it stood. */
async function holdsOn(
  html: string,
  a: StepAction,
  p: AskedOf,
  held: Map<HeldNode, string>,
  placed: Placed[],
): Promise<boolean> {
  const viewport = p.page.viewportSize() ?? { width: 1280, height: 720 };
  const snap = new Snapshot(
    withThresholds(applyOverrides({ v: 1, kind: 'browser', viewport, html, meta: { url: p.page.url() } })),
  );
  for (const [x, ref] of held) x.standsIn(snap, snap.byRef.get(ref));
  for (const { place, open, ref } of placed)
    place.placedIn(snap, ref ? snap.byRef.get(ref) : undefined, open);
  const host: DriverHost = {
    // Nothing is done there, and nothing of it is live.
    driver: { kind: 'browser' } as Driver,
    kind: 'browser',
    cwd: process.cwd(),
    last: snap,
    snap: async () => snap,
    input: () => Promise.reject(new PbError('E_STATE', 'nothing is done on a page as it stood')),
  };
  const state: DriverState = { ...p.place, prev: p.it.length ? heldTogether(p.it) : undefined };
  try {
    await phraseOnDriver(host, a, { ...p.run, timeout: 0, state });
    return true;
  } catch (e) {
    if (!passable(e) || (e as PbError).code === 'E_AMBIGUOUS') throw e;
  }
  // What a secret field held is told to nobody, so neither is that it held something else.
  if (a.value !== undefined && a.target && !listOf(a.target)) {
    const find = finder(host, { mode: p.run.mode ?? 'human', timeout: 0, state: () => state, fill: p.text });
    if ((await find.now(a, a.target)).some((n) => n.value === MASK))
      throw new PbError('E_STATE', `${said(a)}: cannot tell: what a secret field held is not kept`);
  }
  return false;
}

/** A moment, as a failure says it. */
export const clock = (t: number): string => new Date(t).toISOString().slice(11, 23);

/**
 * Block starts per test: the time window "since the last block" begins when the step before the
 * current one started (or the current one, when it is the first).
 */
const starts = new WeakMap<object, number[]>();

export function noteBlockStart(test: object | undefined): void {
  if (!test) return;
  const l = starts.get(test) ?? [];
  l.push(Date.now());
  if (l.length > 50) l.splice(0, l.length - 50);
  starts.set(test, l);
}

export function lastBlockStart(test: object | undefined): number {
  const l = (test && starts.get(test)) || [];
  return l.at(-2) ?? l.at(-1) ?? Date.now();
}
