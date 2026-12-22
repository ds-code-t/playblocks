// A phrase over a list of things (`the "A" Button and the "B" Button`, `any of (…)`), and waiting
// for one of several things to show: one way on a page and in an app. Where it runs says how one
// thing is looked for; the list's own rules are here.
import { PbError } from '../registry/index.ts';
import { isCheck, listOf, said, type StepAction, type Target, targetLabel, word } from './grammar.ts';

/** What a list needs of where the phrase runs. */
export interface ListPlace {
  /** How long the phrase waits and looks (ms). */
  readonly timeout: number;
  /** Run the phrase, on one of the things. */
  one(a: StepAction): Promise<unknown>;
  /** Does a claim about one of the things hold now (one look)? */
  holds(claim: StepAction): Promise<boolean>;
  /** The first of the things that shows to a person now, kept as `it`; gone, the first that shows nowhere. */
  first(ts: Target[], gone: boolean): Promise<number | undefined>;
  /** Whether a failure of this phrase is soft here, and if so record it. */
  failSoftly(a: StepAction, err: Error): boolean;
}

const GAP = 100;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Look until a test gives something or the time runs out. */
async function until<T>(timeout: number, look: () => Promise<T | undefined>): Promise<T | undefined> {
  const end = Date.now() + timeout;
  for (;;) {
    const got = await look();
    if (got !== undefined) return got;
    if (Date.now() >= end) return undefined;
    await sleep(Math.min(GAP, Math.max(0, end - Date.now())));
  }
}

/**
 * Wait until one of these things shows to a person, the first by its place in the list (its place
 * is given back); gone, until one of them shows nowhere. Time running out fails, naming what it
 * waited for.
 */
export async function waitShown(
  ts: Target[],
  p: Pick<ListPlace, 'first'>,
  gone: boolean,
  timeout: number,
): Promise<number> {
  const i = await until(timeout, () => p.first(ts, gone));
  if (i !== undefined) return i;
  throw new PbError(
    'E_TIMEOUT',
    `${ts.map((t) => targetLabel(t)).join(' or ')} ${gone ? 'is still there' : 'did not appear'}: timed out after ${timeout} ms`,
  );
}

/** What a wait looks for: its thing, each of a list, or what the type Loading finds. */
export function waitedFor(a: StepAction): { things: Target[]; gone: boolean } {
  if (a.loading)
    return {
      things: [{ category: 'Loading', exact: false, every: true, states: [], context: [] } as Target],
      gone: true,
    };
  return { things: listOf(a.target)?.items ?? [a.target!], gone: !!a.gone };
}

/** Run a phrase whose target is a list: on each thing, on one that is ready, or a check of none. */
export async function overList(a: StepAction, p: ListPlace): Promise<unknown> {
  const { quantifier, items } = listOf(a.target)!;
  const of = (t: Target): StepAction => ({ ...a, target: t });
  const claim = (t: Target): StepAction => ({ ...of(t), word: word('ensure'), ifItFails: undefined });
  if (quantifier === 'all') {
    let r: unknown;
    for (const t of items) r = await p.one(of(t));
    return r;
  }
  // None of: a check holds when it holds for no item; an action cannot do "none".
  if (quantifier === 'none' && !isCheck(a))
    throw new PbError('E_INPUT', `"none of (...)" goes with a check, not with ${a.word}`, {
      possibleCause:
        'this may be because "none of" is for checks (ensure none of (the "A" Link and the "B" Button) are visible); an action needs something to act on',
    });
  if (isCheck(a)) {
    let holding: Target[] = [];
    const ok = await until(p.timeout, async () => {
      holding = [];
      for (const t of items) {
        if (!(await p.holds(claim(t)))) continue;
        // Any (or): one that holds is enough.
        if (quantifier === 'any') return true;
        holding.push(t);
      }
      return quantifier === 'none' && !holding.length ? true : undefined;
    });
    if (ok) return true;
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
    i = await waitShown(items, p, false, p.timeout);
  } catch (e) {
    throw Object.assign(new PbError('E_NOT_FOUND', `none of the ${items.length} items passed: ${said(a)}`), {
      cause: e,
    });
  }
  return p.one(of(items[i]));
}
