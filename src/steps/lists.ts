// A phrase over a list of things (`the "A" Button and the "B" Button`, `any of (…)`), and waiting
// for one of several things to show: one way on a page and in an app. Where it runs says how one
// thing is looked for; the list's own rules are here.
import { getCategory } from '../element-types/index.ts';
import { severalFit } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { isCheck, listOf, said, type StepAction, type Target, targetLabel, word } from './grammar.ts';
import { isMany } from './tally.ts';

/** What `it` is where a phrase runs: on a page an element held for input, in an app a query. */
export interface ItPlace<I = unknown> {
  /** What `it` is now. */
  it(): I | undefined;
  /** One of several from here on: it is held by what tells it alone, with no frame of its own. */
  among(it: I): void;
  /** `it` is all of these, in turn. */
  itIs(all: I[]): void;
  /** What makes `it` again what it is now. */
  asNow(): () => void;
}

/** Follows a phrase done on several, one after the other: after it, `it` is all it was done on. */
export function together<I>(p: ItPlace<I>): { front(): void; turn(): void; end(): void } {
  const all: I[] = [];
  let was = p.it();
  const before = was;
  const back = p.asNow();
  return {
    /** The next begins: `it` in a phrase is what the phrase in front was on, for all it names. */
    front() {
      back();
      was = before;
    },
    /** One of them is done. One that found nothing left `it` as it was. */
    turn() {
      const now = p.it();
      if (now === undefined || now === was) return;
      if (all.length) p.among(all.at(-1)!);
      all.push((was = now));
    },
    end() {
      if (all.length) p.itIs(all);
    },
  };
}

/** Do something on each of several, in turn: `it` is all of them after it. It gives back what the last one gave. */
export async function onEach<T>(
  a: StepAction,
  items: readonly T[],
  p: ItPlace,
  one: (x: T) => Promise<unknown>,
): Promise<unknown> {
  const them = together(p);
  let last: unknown;
  for (const x of items) {
    await a.turn?.next();
    them.front();
    last = await one(x);
    them.turn();
  }
  them.end();
  return last;
}

/** What a list needs of where the phrase runs. */
export interface ListPlace extends ItPlace {
  /** How long the phrase waits and looks (ms). */
  readonly timeout: number;
  /** Run the phrase, on one of the things. */
  one(a: StepAction): Promise<unknown>;
  /** Does a claim about one of the things hold now (one look)? */
  holds(claim: StepAction): Promise<boolean>;
  /**
   * The first of the things that is as awaited now, by its place in the list: one that shows to a person,
   * kept as `it`, or one that is to be gone and shows nowhere. With `every`, the last, once all of them are:
   * `it` is each that shows.
   */
  first(ts: Awaited[], every?: boolean): Promise<number | undefined>;
  /** Whether a failure of this phrase is soft here, and if so record it. */
  failSoftly(a: StepAction, err: Error): boolean;
}

/**
 * One look at the things a wait is for, in turn (`ListPlace.first`): `shows` says whether one shows to a
 * person now, and with `keep` makes what shows `it`, each of a set it names.
 */
export async function firstShown<I>(
  ts: Awaited[],
  every: boolean,
  p: ItPlace<I>,
  shows: (thing: Target, keep: boolean) => Promise<boolean>,
): Promise<number | undefined> {
  const them = together(p);
  for (const [i, { thing, gone }] of ts.entries()) {
    const there = await shows(thing, !gone);
    them.turn();
    if (there === gone && every) return undefined;
    if (there !== gone && !every) return i;
  }
  if (every) them.end();
  return every ? ts.length - 1 : undefined;
}

/** Of a thing that `the` says is one, several that show are no answer to which is waited for. */
export function oneMeant(thing: Target, shown: number): void {
  if (shown > 1 && !('it' in thing) && !isMany(thing)) throw severalFit(shown, targetLabel(thing));
}

/** A thing looked for until it shows, or, `gone`, until it shows nowhere. */
export interface Awaited {
  thing: Target;
  gone: boolean;
}

const GAP = 100;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Look until a test gives something or the time runs out. */
export async function until<T>(timeout: number, look: () => Promise<T | undefined>): Promise<T | undefined> {
  const end = Date.now() + timeout;
  for (;;) {
    const got = await look();
    if (got !== undefined) return got;
    if (Date.now() >= end) return undefined;
    await sleep(Math.min(GAP, Math.max(0, end - Date.now())));
  }
}

/**
 * Wait until one of these is as awaited, the first by its place in the list (its place is given back);
 * with `every`, until all of them are. Time running out fails, naming what it waited for.
 */
async function awaited(
  ts: Awaited[],
  p: Pick<ListPlace, 'first'>,
  timeout: number,
  every = false,
): Promise<number> {
  // A page that changes may show two for a moment where one is meant.
  let several: PbError | undefined;
  const i = await until(timeout, () => {
    several = undefined;
    return p.first(ts, every).catch((e: PbError) => {
      if (e.code !== 'E_AMBIGUOUS') throw e;
      several = e;
      return undefined;
    });
  });
  if (i !== undefined) return i;
  if (several) throw several;
  // Of several that all had to be, those that are not.
  const missing: Awaited[] = [];
  if (every) for (const t of ts) if ((await p.first([t])) === undefined) missing.push(t);
  const left = missing.length ? missing : ts;
  const how = (gone: boolean) => (gone ? 'is still there' : 'did not appear');
  const label = ({ thing }: Awaited) => targetLabel(thing);
  const [{ gone }] = left as [Awaited];
  const said = left.every((t) => t.gone === gone)
    ? `${left.map(label).join(every ? ' and ' : ' or ')} ${how(gone)}`
    : left.map((t) => `${label(t)} ${how(t.gone)}`).join(every ? ' and ' : ' or ');
  throw new PbError('E_TIMEOUT', `${said}: timed out after ${timeout} ms`);
}

/** Wait until one of these things shows to a person, the first by its place in the list (its place is given back). */
export const waitShown = (ts: Target[], p: Pick<ListPlace, 'first'>, timeout: number): Promise<number> =>
  awaited(
    ts.map((thing) => ({ thing, gone: false })),
    p,
    timeout,
  );

/** Whether waiting for a thing of this type means until it is gone, as its definition says (the Loading). */
export const awaitedGone = (type: string | undefined): boolean =>
  !!type && getCategory(type)?.waitFor === 'gone';

/**
 * Do a wait for a thing, or for one or all of several: until each is there, or is gone where its type or
 * the line (`no "Saving" Toast`) says so. A wait that ends as something is gone found nothing to call `it`:
 * it gives back true.
 */
export async function waitForThings(
  a: StepAction,
  p: Pick<ListPlace, 'first'>,
  timeout: number,
): Promise<true | undefined> {
  const list = listOf(a.target);
  const none = !!a.gone || list?.quantifier === 'none';
  const ts = (list?.items ?? [a.target!]).map((thing) => ({
    thing,
    gone: none || (!('it' in thing) && awaitedGone(thing.category)),
  }));
  const every = !!list && list.quantifier !== 'any';
  const i = await awaited(ts, p, a.timeout ?? timeout, every);
  return (every ? ts.every((t) => t.gone) : ts[i]!.gone) || undefined;
}

/** Run a phrase whose target is a list: on each thing, on one that is ready, or a check of none. */
export async function overList(a: StepAction, p: ListPlace): Promise<unknown> {
  const { quantifier, items } = listOf(a.target)!;
  const of = (t: Target): StepAction => ({ ...a, target: t });
  const claim = (t: Target): StepAction => ({ ...of(t), word: word('ensure'), ifItFails: undefined });
  if (quantifier === 'all') return onEach(a, items, p, (t) => p.one(of(t)));
  // None of: a check holds when it holds for no item; an action cannot do "none".
  if (quantifier === 'none' && !isCheck(a))
    throw new PbError('E_INPUT', `"none of (...)" goes with a check, not with ${a.word}`, {
      possibleCause:
        'this may be because "none of" is for checks (ensure none of (the "A" Link and the "B" Button) are visible); an action needs something to act on',
    });
  if (isCheck(a)) {
    let holding: Target[] = [];
    let several: PbError | undefined;
    const ok = await until(p.timeout, async () => {
      holding = [];
      several = undefined;
      for (const t of items) {
        // Any (or): one that holds is enough, wherever it stands: which of several another names matters no more.
        const holds = await p.holds(claim(t)).catch((e: PbError) => {
          if (quantifier !== 'any' || e.code !== 'E_AMBIGUOUS') throw e;
          several ??= e;
          return false;
        });
        if (!holds) continue;
        if (quantifier === 'any') return true;
        holding.push(t);
      }
      return quantifier === 'none' && !holding.length ? true : undefined;
    });
    if (ok) return true;
    if (several) throw several;
    const err = new PbError(
      'E_ASSERT',
      quantifier === 'none'
        ? `${said(a)}: it holds for ${holding.map((t) => targetLabel(t)).join(', ')}`
        : `none of the ${items.length} items passed: ${said(a)}`,
    );
    if (p.failSoftly(a, err)) return false;
    throw err;
  }
  // Any (or): every item is watched at once; the first one ready is used.
  let i: number;
  try {
    i = await waitShown(items, p, p.timeout);
  } catch (e) {
    throw Object.assign(new PbError('E_NOT_FOUND', `none of the ${items.length} items passed: ${said(a)}`), {
      cause: e,
    });
  }
  return p.one(of(items[i]));
}
