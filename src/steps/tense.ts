// Tense on checks, as one option beside negation:
//   present  is visible, is "x"                     (now)
//   past     was visible, was "x"                   (at some moment since the last block; it may
//                                                    still be so now)
// Negation combines with both: was not visible (at no moment since the last block; of several, none of
// them at any). The time window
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
import { isNotComparable, isPluralAlone, leavesOpen, type Operand } from '../lexicon/index.ts';
import { feedOf, type HolderName, lettersOf, type PlacedEntry, type Sought } from '../watch/index.ts';
import { PbError, reaches } from '../registry/index.ts';
import { applyOverrides, holdRead, Snapshot, type SNode, sourceLevel } from '../snapshot/index.ts';
import { reachOf } from '../settings/index.ts';
import { MASK } from '../template/index.ts';
import { placeWordIn } from './bind.ts';
import { withThresholds } from './capture.ts';
import { aboutPresence } from './checks.ts';
import { type DriverHost, type DriverState, finder } from './finder.ts';
import { listOf, said, type StepAction } from './grammar.ts';
import { HeldNode, heldThing, heldTogether, placesOf, type PlaceWords } from './held.ts';
import { passable } from './loop.ts';
import { phraseOnDriver } from './ondriver.ts';
import { StoodAs } from './stoodas.ts';
import { isMany } from './tally.ts';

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

/** The page's change log since a moment, with the words round each change. */
export async function changesSince(page: Page, since: number): Promise<PlacedEntry[]> {
  return feedOf(page).changes(since);
}

/**
 * What a claim about the past asks of each moment, and whether it must hold at none: `was not visible`
 * says so, and so does `no "Error" Text was visible`, which is no claim that there was a moment without. Of
 * several, each is said not to have been so (`every Row did not contain "Late"`), and so that none of them was.
 */
export function atSomeMoment(a: StepAction): { some: StepAction; none: boolean } {
  const some: StepAction = { ...a, not: false };
  const d = a.target as Description | undefined;
  const check = a.lex?.check;
  const { subject } = check ?? {};
  const ofAll = (word: string | undefined): boolean => !!a.not && (word === 'every' || word === 'all');
  let no = false;
  if (d?.quantity === 'no' || (a.not && d && !('it' in d) && saysAll(d))) {
    no = d.quantity === 'no';
    some.target = { ...d, every: false, quantity: 'any' };
  } else if (check) {
    const on = (of: Operand) => {
      some.lex = { ...a.lex, check: { ...check, subject: of } };
    };
    if (subject?.kind === 'thing') {
      no = subject.quant === 'no';
      if (no || ofAll(subject.quant) || (a.not && isPluralAlone(subject))) on({ ...subject, quant: 'any' });
    } else if (subject?.kind === 'list') {
      const word = subject.how?.word;
      no = word === 'no' || word === 'none';
      if (no || ofAll(word ?? (subject.by === 'and' ? 'every' : undefined)))
        on({ ...subject, how: { word: 'any' } });
    } else if (subject?.kind === 'it' && a.not)
      on({ kind: 'thing', states: [], filters: [], among: subject, quant: 'any' });
  }
  return { some, none: !!a.not !== no };
}

/** Whether a description is of all there are of something (`every Row`, `the Rows`). */
const saysAll = (d: Description): boolean => !!d.every || (isMany(d) && d.quantity === undefined);

/**
 * The checks of a list whose things say `no` themselves (`no "Error" Text and no Warning was visible`), one of
 * each: at no moment is said of each alone, where a moment without the one is no answer about the other.
 */
export function eachStood(a: StepAction): { by: 'and' | 'or'; items: StepAction[] } | undefined {
  const check = a.lex?.check;
  const list = check?.subject;
  if (list?.kind !== 'list' || list.how) return undefined;
  if (!list.items.some((x) => x.kind === 'thing' && x.quant === 'no')) return undefined;
  return {
    by: list.by,
    items: list.items.map((subject) => ({ ...a, lex: { ...a.lex, check: { ...check!, subject } } })),
  };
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
  /** The kept things the evaluator is asked of, by their references. */
  kept: ReadonlyMap<string, HeldNode>;
  /** The elements that say where, each with its words where they say which it is (`placesAsked`). */
  places: ReturnType<typeof placesAsked>;
  run: Pick<NonNullable<Parameters<typeof phraseOnDriver>[2]>, 'kit' | 'mode' | 'scope' | 'elsewhere'>;
  /** A text with its references filled. */
  text(t: string): string;
  /** Whether it must hold at no moment. */
  none: boolean;
  /**
   * What the past page knows an element held by, and of one that is gone when it was there still; undefined where
   * nothing tells.
   */
  known(held: HeldNode): Promise<{ name: HolderName; at?: number } | undefined>;
  /** Whether no person can see what the claim names now, and not because something lies over it. */
  unseen(): Promise<boolean>;
  /** Whether what it compares could be compared at any moment, and why not where it could not. */
  compared: { once: boolean; not?: PbError };
}

/**
 * Whether a claim held at some moment since then: the claim itself, asked of the page as it stood at each
 * moment something changed that it can hang on. The words of its things say what that is: where they stand
 * as they stood, so does the answer. Styles say what showed; what stood unchanged all along is as the page
 * shows it now, unless it lies under something, which may have come since. A moment whose value is plainly none
 * of the type it is read as (`Loading` as a number) is passed over, and the check stops where every one is.
 */
export async function heldSince(a: StepAction, since: number, p: AskedOf): Promise<boolean> {
  const place = placeWordIn([p.place.with, p.place.apart]);
  if (place)
    throw new PbError('E_UNSUPPORTED', `${said(a)}: cannot tell what was \`${place}\` it then`, {
      possibleCause:
        'this may be because nothing keeps where things stood; `in`, `before` and `after` are told',
    });
  const target = a.target && !('it' in a.target) && !listOf(a.target) ? (a.target as Description) : undefined;
  const things = [
    ...(target ? placedIn(target) : []),
    ...[...p.it, ...p.kept.values()].map((x) => heldThing(x)),
  ];
  const known = new Map<HeldNode, Awaited<ReturnType<AskedOf['known']>>>();
  for (const { held } of things)
    if (held instanceof HeldNode && !known.has(held)) known.set(held, await p.known(held));
  for (const [thing, open] of p.places) if (!open) known.set(thing, await p.known(thing));
  // One that is gone may have gone, or been drawn anew, before the time that is asked of.
  const past = await feedOf(p.page).past(Math.min(since, ...[...known.values()].map((x) => x?.at ?? since)));
  const moments = past?.moments(since) ?? [];
  if (!past || !moments.length)
    throw new PbError('E_STATE', `${said(a)}: nothing tells how the page stood since ${clock(since)}`, {
      possibleCause: 'this may be because the page was closed, or its log was not kept at the level in force',
    });
  const held = new Map<unknown, Asked>();
  for (const d of things) {
    if (!(d.held instanceof HeldNode)) continue;
    const is = known.get(d.held);
    const ref = is && past.refOf(is.name);
    const until = is?.at === undefined ? Infinity : past.lastOf(is.name);
    if (!ref || until === undefined)
      throw new PbError('E_STATE', `${said(a)}: cannot tell where ${thingLabel(d)} stood`, {
        possibleCause:
          'this may be because it is gone and the page has changed too much since, or it stands in a frame of another site',
      });
    held.set(d.held, { thing: d.held, ref, until });
  }
  const placed: Asked[] = p.places.map(([thing, open]) => {
    const is = known.get(thing);
    return { thing, open: open ?? 'gone', ref: is && past.refOf(is.name), until: Infinity };
  });
  // An element held is told by itself: what it says now is not what it said then.
  const sought: Sought[] = [
    ...things.map((d) => {
      const ref = held.get(d.held)?.ref;
      if (ref) return { ref };
      return d.text === undefined || d.pattern ? '' : p.text(d.text);
    }),
    // The first words of a place with no name of its own are not all it says.
    ...placed.map(({ thing: { words: w }, ref }) => (ref ? { ref } : w.endsWith('…') ? '' : w)),
  ];
  const says = (x: Sought) => typeof x !== 'string' || !!lettersOf(x);
  const byWords = !!target && hangsOnWords(a, target) && sought.every(says);
  const named = !!target && typeof sought[0] === 'string' && says(sought[0]) && !seeksUnseen(a.expect ?? '');
  // Only the words of a text name it: a control may be called by a label that stands elsewhere.
  const ofText = things.every((d) => getCategory(d.category ?? '')?.textOnly);
  // What has stood unchanged up to now is as out of sight as the page shows it now; a cover may have come since.
  const last = past.like(moments.at(-1)!, sought);
  const asNow = byWords && aboutPresence(a.expect) && last.found.some(Boolean) && (await p.unseen());
  const pageAt = (t: number) => asStood(past.at(t), p.page);
  let latest: Snapshot | undefined;
  const now = () => (latest ??= pageAt(moments.at(-1)!));
  const whenOf = new WeakMap<Snapshot, number>();
  const standing = (t: number) => {
    const snap = t === moments.at(-1) ? now() : pageAt(t);
    whenOf.set(snap, t);
    return snap;
  };
  /** The pages between one of them and the last one that has an element, each as it stood: none twice that is alike. */
  function* between(snap: Snapshot, until: number): Iterable<Snapshot> {
    let was = '';
    const last = moments.findLastIndex((t) => t <= until);
    for (const t of moments.slice(moments.indexOf(whenOf.get(snap)!) + 1, Math.max(last, 0))) {
      const html = past!.at(t);
      if (html !== was) yield asStood(html, p.page);
      was = html;
      if (Date.now() > end) return;
    }
  }
  const stoodAs = new Map<number, StoodAs>();
  /** The pages up to a moment, for what stood on the page of then. */
  const pagesTo = (until: number): StoodAs => {
    let were = stoodAs.get(until);
    if (!were) {
      let then: Snapshot | undefined;
      const page = until === Infinity ? now : () => (then ??= pageAt(until));
      were = new StoodAs(
        page,
        (snap) => between(snap, until),
        (snap) => whenOf.get(snap)! > until,
      );
      stoodAs.set(until, were);
    }
    return were;
  };
  const stood = [...held.values(), ...placed].map(
    ({ until, ...x }): Stood => ({ ...x, were: pagesTo(until) }),
  );
  const asked = new Set<string>();
  /** The moments when the claim holds of one that could have been the one that is held. */
  const unsure: number[] = [];
  let doubt: unknown;
  const end = Date.now() + ASKED_MS;
  for (const t of moments) {
    const like = past.like(t, sought);
    // What the claim names is not on the page at all.
    if (named && !like.found[0]) continue;
    const controls = ofText ? '' : like.controls;
    if (asNow && t >= last.since && like.as === last.as && (ofText || controls === last.controls)) continue;
    // One the page has drawn anew since is told by whatever stands round it.
    const there = sought.every((x, k) => typeof x === 'string' || like.found[k]);
    const on = byWords && there ? [like.as, like.beside, controls].join('\n') : past.at(t);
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
    const snap = standing(t);
    const missing = stood.flatMap((x) => standsThen(x, snap) ?? []);
    try {
      if (await holdsOn(snap, a, p)) {
        // It holds of the one its words point to then, which may have stood beside it since: that is another.
        const others = stood.filter(({ thing, ref, were }) => {
          const [at] = ref ? thing.in(snap) : [];
          return !!at && were.isAnother(snap, at, ref!);
        });
        for (const { thing } of others) thing.standsIn(snap, []);
        if (!others.length || (await holdsOn(snap, a, p))) return true;
      }
      if (
        missing.length &&
        (p.place.apart?.length || (await mayHold(a, missing, snap, (x) => holdsOn(snap, x, p))))
      )
        unsure.push(t);
    } catch (e) {
      if ((e as PbError).code !== 'E_AMBIGUOUS' && !isNotComparable(e)) throw e;
      // Two that fit both showed: none was seen is not so. Any other claim leaves open which is meant.
      if (p.none && aboutPresence(a.expect)) return true;
      doubt ??= e;
    }
  }
  if (doubt) throw doubt;
  // Where nobody can tell which it was, and the claim holds of one it could have been, nobody can say no.
  for (const t of unsure) {
    const snap = standing(t);
    const missing = stood.flatMap((x) => standsThen(x, snap) ?? []);
    const which = await inDoubt(missing, snap, end, () => holdsOn(snap, a, p));
    if (which === 'it') return true;
    if (which)
      throw new PbError('E_STATE', `${said(a)}: cannot tell which was ${which} at ${clock(t)}`, {
        possibleCause:
          'this may be because the page drew it anew since, with nothing that tells it from others (no id, no row key, no words that stayed as they were)',
      });
  }
  if (p.compared.not && !p.compared.once) throw p.compared.not;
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

/** An element held, or a place the line looks in, as the page as it stood knows it. */
interface Asked {
  thing: HeldNode;
  /** Its ref there. */
  ref?: string;
  /** Of a place: the words that say which it is, or that none do any more. */
  open?: PlaceWords | 'gone';
  /** The last moment it stood there: `Infinity` of one that does still. */
  until: number;
}

/** The same, with the pages it is looked for in. */
interface Stood extends Omit<Asked, 'until'> {
  were: StoodAs;
}

/** One nothing tells on a page of then, and the elements there it could have been. */
interface Missing extends Pick<Stood, 'thing' | 'were'> {
  ref: string;
  perhaps: SNode[];
}

/** Say where one held stood on a page of then; one that nothing tells, with those it could have been. */
function standsThen({ thing, ref, open, were }: Stood, snap: Snapshot): Missing | undefined {
  const { told, perhaps } = ref ? were.on(snap, ref, thing.known) : { told: undefined, perhaps: [] };
  if (open) thing.placedIn(snap, told, open === 'gone' ? undefined : open);
  else thing.standsIn(snap, told ? [told] : []);
  return ref && perhaps.length && !thing.in(snap).length ? { thing, ref, were, perhaps } : undefined;
}

/** Whether a claim holds of any of several, asked in one go. */
const heldOfAny = (holds: Promise<boolean>): Promise<boolean> =>
  holds.catch((e) => {
    if ((e as PbError).code === 'E_AMBIGUOUS' || isNotComparable(e)) return true;
    throw e;
  });

/**
 * The claim of any thing so described: where that does not hold of several together, no claim of one, of some or
 * of every one holds of any of them. None where that does not follow.
 */
function ofAny(a: StepAction): StepAction | undefined {
  if (!a.target || 'it' in a.target || listOf(a.target)) return undefined;
  const d = a.target as Description;
  const inside = ({ context, group, item }: Description): boolean =>
    group === undefined &&
    !item &&
    context.every((c) => c.rel === 'in' && c.target.ordinal === undefined && inside(c.target));
  if (d.quantity === 0 || !inside(d)) return undefined;
  return { ...a, target: { ...d, ordinal: undefined, every: false, quantity: 'any' } };
}

/** Whether the claim may hold, told of all at once that the ones nothing tells could have been; true where that does not say. */
async function mayHold(
  a: StepAction,
  missing: Missing[],
  snap: Snapshot,
  holds: (a: StepAction) => Promise<boolean>,
): Promise<boolean> {
  const any = ofAny(a);
  if (!any) return true;
  for (const { thing, perhaps } of missing) thing.standsIn(snap, perhaps);
  return heldOfAny(holds(any));
}

/**
 * What one is called of which nobody can say that the claim did not hold, since nothing tells which it was and
 * the claim holds of one it could have been; `it` where that one turns out to be it.
 */
async function inDoubt(
  missing: Missing[],
  snap: Snapshot,
  end: number,
  holds: () => Promise<boolean>,
): Promise<string | undefined> {
  const [first, more] = missing;
  if (!first) return undefined;
  const { thing, ref, were, perhaps } = first;
  const called = thingLabel({ ...heldThing(thing), ...thing.called() });
  // Which of several stood for which is no question that ends.
  if (more) return called;
  let doubt = false;
  for (const node of perhaps) {
    if (Date.now() > end) return called;
    thing.standsIn(snap, [node]);
    const its = (await heldOfAny(holds())) ? were.became(snap, node, ref) : false;
    if (its) return 'it';
    doubt ||= its === undefined;
  }
  return doubt ? called : undefined;
}

/** A page as it stood, as a read of it gives one: what its elements say is whole, as a step's own read has it. */
const asStood = (html: string, page: Page): Snapshot => {
  const viewport = page.viewportSize() ?? { width: 1280, height: 720 };
  const file = withThresholds(
    applyOverrides({ v: 1, kind: 'browser', viewport, html, meta: { url: page.url() } }),
  );
  return new Snapshot(holdRead(file, { values: new Map(), drawn: new Map() }));
};

/** Whether a claim holds on a page as it stood; what could not be compared there is noted (`compared`). */
async function holdsOn(snap: Snapshot, a: StepAction, p: AskedOf): Promise<boolean> {
  const host: DriverHost = {
    // Nothing is done there, and nothing of it is live.
    driver: { kind: 'browser' } as Driver,
    kind: 'browser',
    cwd: process.cwd(),
    last: snap,
    snap: async () => snap,
    input: () => Promise.reject(new PbError('E_STATE', 'nothing is done on a page as it stood')),
    past: true,
  };
  const state: DriverState = { ...p.place, prev: p.it.length ? heldTogether(p.it) : undefined };
  try {
    await phraseOnDriver(host, a, { ...p.run, timeout: 0, state, stood: p.kept });
    p.compared.once = true;
    return true;
  } catch (e) {
    const { code } = e as PbError;
    if (isNotComparable(e) && !leavesOpen(e)) {
      p.compared.not ??= e as PbError;
      return false;
    }
    if (!passable(e) || code === 'E_AMBIGUOUS') throw e;
    // That nothing is there compares nothing, but where whether it is there is what is asked.
    const claim = a.lex?.check?.claim;
    p.compared.once ||=
      code !== 'E_NOT_FOUND' ||
      claim?.kind === 'exists' ||
      aboutPresence(claim?.kind === 'state' ? claim.state : a.expect);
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
