// The checks (the action `ensure`, whatever mode word the line has), one doer for both adapters. A check reads only what the
// surface says a person sees of an element (`Seen`) and the values the kit resolves, waits by
// looking again until the claim holds or the step's time runs out, and fails saying what it saw.
// It fails softly where the mode word's meaning says so.
import { runNames } from '../data/index.ts';
import { type Description, categoryWord, seeksUnseen } from '../element-types/index.ts';
import {
  compare as compareValues,
  type Compared,
  goneSaid,
  isNotComparable,
  itemsHeld,
  listHolds,
  partSaid,
  severalFit,
  textOf,
  thereSaid,
  TypedValue,
  typesSaying,
  wayThat,
  WHY_GONE,
} from '../lexicon/index.ts';
import { PbError, valueSaid, valueShort } from '../registry/index.ts';
import { currentSettings } from '../settings/index.ts';
import { HOOD_NAME, isRowByWords, outlineCut } from '../snapshot/index.ts';
import { forUse, onlyReference, references, truthy } from '../template/index.ts';
import { nameAsked } from './slots.ts';
import { statusIs, stepStatus } from './background.ts';
import { type DoKit, defineDoer } from './doers.ts';
import { nameWasSaved } from './savedasked.ts';
import {
  type Joined,
  listOf,
  looksBack,
  said as stepSaid,
  type StepAction,
  type Target,
  targetLabel,
} from './grammar.ts';
import { carriesTag, profilesInForce, stepEngine, wordFormsOf } from './core.ts';
import { saidValue } from './itvalue.ts';
import { savedEach } from './loop.ts';
import type { OwnDialog, Seen, Surface } from './surface.ts';
import { isMany, quantityHolds } from './tally.ts';
import { itRemoved, itUntold } from './them.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** How long a check waits between looks. */
const GAP = 100;

/** A failure a check gives: an assertion, or time running out on one. */
function asserted(e: unknown): boolean {
  const code = (e as PbError).code;
  return (
    code === 'E_ASSERT' ||
    code === 'E_TIMEOUT' ||
    isNotComparable(e) ||
    !!(e as { matcherResult?: unknown }).matcherResult
  );
}

/** A check: it holds, or it fails (softly where its word says so: `false` is then its value). */
async function check(a: StepAction, k: DoKit): Promise<unknown> {
  try {
    await claim(a, k);
    return undefined;
  } catch (e) {
    if (asserted(e) && k.failSoftly(a, e as Error)) return false;
    throw e;
  }
}
defineDoer('ensure', check);

/**
 * Look until a test holds or the time runs out; true when it held. What shows may not be a value of
 * the type yet (a total still loading): that is looked at again too, and is the failure at the end.
 */
export async function lookUntil(k: DoKit, test: () => Promise<boolean>): Promise<boolean> {
  const end = Date.now() + k.timeout;
  for (;;) {
    const held = await test().catch((e) => {
      if ((isNotComparable(e) || e.code === 'E_AMBIGUOUS') && Date.now() < end) return false;
      throw e;
    });
    if (held) return true;
    if (Date.now() >= end) return false;
    await sleep(Math.min(GAP, Math.max(0, end - Date.now())));
  }
}

/**
 * Is a check about whether the thing is there or showing, where a missing thing is an answer: a
 * word of the grammar's presence group (a state, or the claim verb `exists`).
 */
export function aboutPresence(expect: string | undefined): boolean {
  return !!expect && (carriesTag('state', expect, 'presence') || carriesTag('claimverb', expect, 'presence'));
}

/** A comparing word in the form a person reads after "expected it to" (`be`, `contain`, `be less than`), the grammar's own. */
function heldWord(word: string): string {
  if (word === 'is') return 'be';
  // A verb of its own (`contains`), or a word that stands after `is` (`greater than`).
  const { defs, compiled } = stepEngine();
  const verb = defs.words.some((w) => w.kind === 'claimverb' && w.key === word);
  return verb ? (wordFormsOf(compiled).get(word)?.many ?? word) : `be ${word}`;
}

/** The refusal of a check of the past where nothing keeps how it was: a page of a test is asked as it stood (`tense.ts`). */
export const noPast = (a: StepAction): PbError =>
  new PbError('E_UNSUPPORTED', `"${stepSaid(a)}" looks back in a browser's timeline`);

/** A value as a check compares it: one kept with its kind by that kind, any other as an action uses it. */
const comparedAs = (v: unknown): unknown => (v instanceof TypedValue ? v : forUse(v));

/** What a claim is held against: the value it compares with, and its text, which a failure says. */
interface Against {
  value: unknown;
  text: string;
}

/** What a written value is as a claim compares it, read once; a name that holds nothing is refused as in any slot, and one that nothing was saved as in a text too. */
function heldAgainst(written: string, asked: boolean | undefined, k: DoKit): Against {
  for (const r of references(written)) nameAsked(r.raw, asked);
  const got = k.value(written);
  if (got === undefined || got === null) {
    const text = k.text(written);
    return { value: text, text };
  }
  return { value: comparedAs(got), text: textOf(forUse(got)) };
}

async function claim(a: StepAction, k: DoKit): Promise<void> {
  const not = !!a.not;
  if (a.chain) return chain(a, k);
  if (asksStep(a.target)) return ofStep(a, a.target, k);
  if (looksBack(a)) throw noPast(a);
  switch (a.expect) {
    case 'saved':
      return nameWasSaved(a);
    case 'compare':
      return a.truth ? holdsTrue(a, k) : compare(a, k);
    case 'resolved': {
      // Every template written in the text is filled: only templates from the reading count, never
      // braces that came inside a value.
      const unfilled = k.unfilled(a.subject ?? '');
      if (!unfilled.length === not)
        throw new PbError(
          'E_ASSERT',
          not
            ? `"${a.subject}" is resolved`
            : `${unfilled.join(', ')} ${unfilled.length > 1 ? 'are' : 'is'} not filled`,
        );
      return;
    }
  }
  const t = a.target!;
  // `it` is the value the phrase before gave (`get "{{total}}" money, then ensure it is "$5"`).
  const op = 'it' in t ? comparedBy(a) : undefined;
  const given = op && saidValue(k.gave());
  if (given) return compare({ ...a, op }, k, given);
  const v = a.value === undefined ? undefined : heldAgainst(a.value, a.asked, k);
  const many = !('it' in t) && !listOf(t) && isMany(t as Description);
  const failed = await (many ? tally(a, t as Description, v, k) : one(a, t, v, k)).then(
    () => undefined,
    (e: Error) => e,
  );
  const none = many && (t as Description).quantity === 'no';
  if (failed ? asserted(failed) : not || none)
    await refuseCut(comparedBy(a) && v ? [v.text] : [], stepSaid(a), k);
  if (failed) throw failed;
}

/** Where a thing that was not found is after all; nothing where no page is open to ask, as for a line on stored data. */
export async function foundElsewhere(d: Description, k: Pick<DoKit, 'surface'>): Promise<string | undefined> {
  try {
    return await k.surface.elsewhere(d);
  } catch {
    return undefined;
  }
}

/**
 * Refuse a claim held against a text that an outline cut short (`…`), where the page has the whole of it:
 * nothing there says the cut one, so that a thing does not say it would hold with the words on the page.
 */
export async function refuseCut(texts: string[], line: string, k: Pick<DoKit, 'surface'>): Promise<void> {
  for (const text of texts.filter(outlineCut)) {
    const thing: Description = { exact: true, text, states: [], context: [], everywhere: true };
    const why = await foundElsewhere(thing, k);
    if (why) throw new PbError('E_INPUT', `${line}: its text is cut short`, { possibleCause: why });
  }
}

/** Whether a claim is asked of a step of the test: a type that runs and comes to an end is no element. */
const asksStep = (t: Target | undefined): t is Description =>
  !!t && !('it' in t) && !listOf(t) && !!t.category && carriesTag('type', t.category, 'runnable');

/**
 * A claim about a named step or a flow's run (`the "Upload" Step is passed`, `no Step is failed`):
 * the run's record of it answers, never the page. Looked at again until it holds, since a step may be
 * running in the background; one that has not run is no answer, except to whether it exists.
 */
async function ofStep(a: StepAction, d: Description, k: DoKit): Promise<void> {
  const not = !!a.not;
  const many = isMany(d);
  const exists = a.expect === 'exists';
  const cannot = (why: string) =>
    new PbError('E_UNSUPPORTED', `${stepSaid(a)}: ${why}`, {
      possibleCause:
        'this may be because a check asks the record of a step, by its name, how it stands now: ensure the "Upload" Step is passed',
    });
  if (d.text === undefined && !many) throw cannot('the step has no name here');
  if (!d.exact || d.context.length || d.ordinal !== undefined)
    throw cannot('a step is found by its whole name, not by a place or a part of it');
  for (const state of [...d.states, ...(exists ? [] : [a.expect ?? ''])])
    if (statusIs('', state) === undefined)
      throw cannot('a step is running, finished, passed or failed, and has nothing else to ask of it');
  const names = d.text === undefined ? undefined : [k.text(d.text)];
  let ran: string[] = [];
  let ok: string[] = [];
  const held = await lookUntil(k, async () => {
    ran = (names ?? runNames()).filter((n) => {
      const s = stepStatus(n);
      return s !== '' && d.states.every((state) => statusIs(s, state));
    });
    ok = ran.filter((n) => (exists || statusIs(stepStatus(n), a.expect!)) !== not);
    if (many) return quantityHolds(d, ran.length, ok.length);
    return exists ? !!ran.length !== not : ok.length > 0;
  });
  if (held) return;
  if (many) throw new PbError('E_ASSERT', `${stepSaid(a)}: it holds for ${ok.length} of ${ran.length} steps`);
  const name = names![0];
  if (!ran.length)
    throw new PbError('E_NOT_FOUND', `${stepSaid(a)}: nothing named "${name}" has run`, {
      possibleCause:
        'this may be because the step has another name, or has not started yet (a step is named with { name: "Upload" }; a flow has its own name)',
    });
  throw new PbError('E_ASSERT', `the "${name}" Step is ${stepStatus(name)}; expected ${stepSaid(a)}`);
}

/**
 * `ensure A and B`, `ensure A or B`: each a condition, looked at again until the chain holds. Whether a name was
 * saved is told once, as where it is asked alone: looked at again, the time that goes by would answer it.
 */
async function chain(a: StepAction, k: DoKit): Promise<void> {
  const ch = a.chain!;
  const once = ch.items.map((item) => item.cond?.expect === 'saved');
  const told: boolean[] = [];
  let seen: boolean[] = [];
  let looks = 0;
  const holds = () => (ch.by === 'or' ? seen.some(Boolean) : seen.every(Boolean));
  // No look tells more where none is asked again, or where one of those that all have to hold does not.
  const settled = () => once.every(Boolean) || (ch.by === 'and' && told.includes(false));
  await lookUntil(k, async () => {
    looks++;
    seen = [];
    for (const [i, item] of ch.items.entries()) {
      const now = told[i] ?? (await k.holds({ word: a.word, ...item } as StepAction));
      if (once[i]) told[i] = now;
      seen.push(now);
    }
    return holds() || settled();
  });
  if (holds()) return;
  const text = stepSaid(a).replace(/^\S+\s+/, '');
  const failed = seen.filter((h) => !h).length;
  throw new PbError(
    'E_ASSERT',
    `${text}: ${ch.by === 'or' ? 'none of them held' : `${failed} of ${ch.items.length} did not hold`}${looks > 1 ? ` after ${k.timeout} ms` : ''}`,
  );
}

/** A side of a comparison as the step writes it: a number written without quotes is a number, not its text. */
const written = (a: StepAction, side: 'subject' | 'value', v: unknown): unknown =>
  a.numbers?.includes(side) && typeof v === 'string' ? Number(v) : v;

/** How many of several values a failure says. */
const SAID_ITEMS = 10;
/** How many of those that decided it, where not all are said. */
const SAID_DECIDED = 3;

/** Several values as a failure says them, the first of many: `("a", or "b")`, `none of ("a", "b")`. */
function joinedSaid({ by, how }: Joined, values: unknown[]): string {
  const items = values.slice(0, SAID_ITEMS).map((v) => valueSaid(v));
  if (values.length > SAID_ITEMS) items.push(`… ${values.length} items`);
  if (!how) return `(${items.join(by === 'or' ? ', or ' : ', and ')})`;
  // Rows of the how-many table, by the words a step writes in front of a list.
  const word = { no: 'none', every: 'all' }[how.word] ?? how.word;
  return `${word}${how.n === undefined ? '' : ` ${how.n}`} of (${items.join(', ')})`;
}

/**
 * What decided a check of so many values that not all are said: those it holds for where it had to hold for
 * fewer, those it does not where it had to for all; else those it holds for, too few of them.
 */
function decidedSaid(list: Joined, values: unknown[], each: boolean[], not: boolean): string {
  if (values.length <= SAID_ITEMS) return '';
  /** Whether the check would hold, did so many of them. */
  const would = (n: number): boolean =>
    listHolds(
      list,
      each.map((_, i) => i < n),
    ) !== not;
  const needsAll = would(values.length) && !would(values.length - 1);
  const those = values.filter((_, i) => each[i] !== needsAll).map((v) => valueShort(v));
  if (!those.length) return '';
  const more = those.length - SAID_DECIDED;
  const said = `${those.slice(0, SAID_DECIDED).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
  return `; it ${needsAll ? 'does not hold' : 'holds'} for ${said}`;
}

/** The words that hold a value against another, of which a failure says where the two part. */
const PARTS = new Set(['is', 'equals', 'contains', 'starts with']);
/**
 * What a comparison the evaluator made tells of its failure, beside the value: where the two part, or where what was
 * not to be there stands; of many it was held against, which of them decided it.
 */
export function comparedSaid({ word, have, wants, each, list, how, not = false }: Compared): string {
  if (list && (list.how || wants.length > 1)) return decidedSaid(list, wants, each, not);
  return wants.length === 1 && PARTS.has(word) ? whereSaid(word, not, have, wants[0], how) : '';
}

/** The word a claim compares what a thing says by; undefined for a claim of anything else (a state, whether it is there). */
function comparedBy(a: StepAction): string | undefined {
  return a.expect === 'contains' ? 'contains' : a.expect === 'shows' ? 'is' : undefined;
}

/** A value by itself (`ensure {{done}}`): what a condition asks of one. */
function holdsTrue(a: StepAction, k: DoKit): void {
  const v = k.value(a.subject ?? '');
  if (truthy(v)) return;
  const is = v === undefined || v === null ? 'nothing' : valueSaid(forUse(v));
  throw new PbError('E_ASSERT', `${stepSaid(a)}: it is ${is}, which is not true`);
}

/**
 * How a check compares, as the evaluator does: by the adverb its line writes, else the one the `comparison`
 * setting names, each meaning what the thing's type and the profiles in force say it means.
 */
const comparesBy = (a: StepAction, type?: string) => ({
  adverb: a.compare ?? currentSettings().comparison,
  at: { ...(type ? { type } : {}), profiles: profilesInForce() },
  ...(a.value && !a.valueList ? { called: a.value } : {}),
});

/** Two values compared (`"{{total}}" is greater than 5`), or one with a list of them. */
function compare(a: StepAction, k: DoKit, given?: { value: unknown }): void {
  for (const r of given ? [] : references(a.subject)) nameAsked(r.raw, a.asked);
  const left = comparedAs(given ? given.value : k.value(a.subject ?? ''));
  // A list of values (5 is greater than (6, 5, or 4)): each compared, joined by and or or. After a word
  // that says how many of them, a name is all that was saved under it, and one that holds a list its items.
  const rights = (a.valueList?.values ?? [a.value ?? '']).flatMap((x) => {
    const ref = a.valueList?.how && onlyReference(x);
    const items = a.valueList?.how && ((ref && savedEach(ref)) ?? itemsHeld(k.value(x)));
    return items ? items.map(comparedAs) : [heldAgainst(x, a.asked, k).value];
  });
  const by = comparesBy(a);
  let because: (() => string) | undefined;
  const each = rights.map((r) =>
    compareValues(a.op ?? 'is', written(a, 'subject', left), written(a, 'value', r), {
      ...by,
      margin: a.margin,
      because: (why) => {
        because ??= why;
      },
    }),
  );
  const ok = a.valueList ? listHolds(a.valueList, each) : each[0];
  if (ok !== !!a.not) return;
  // Of one asked how it ends, the end is said.
  const ends = a.op === 'ends with';
  const margin = a.margin === undefined ? '' : ` within ${a.margin}`;
  const shown = a.valueList
    ? `${joinedSaid(a.valueList, rights)}${margin}${decidedSaid(a.valueList, rights, each, !!a.not)}`
    : `${valueSaid(rights[0], ends)}${margin}`;
  const why = a.valueList || ends ? '' : whereSaid(a.op ?? 'is', !!a.not, left, rights[0], by);
  throw new PbError(
    'E_ASSERT',
    `expected ${valueSaid(left, ends)} ${a.not ? 'not ' : ''}to ${heldWord(a.op ?? 'is')} ${shown}${
      because && !a.not ? ` (${because()})` : why
    }`,
  );
}

/** Where in two values the failure lies, where what it says of them does not show it. */
function whereSaid(
  word: string | undefined,
  not: boolean,
  ...held: [have: unknown, want: unknown, by: Compared['how']]
): string {
  if (!not) return word ? partSaid(...held) : '';
  return word === 'contains' ? thereSaid(...held) : '';
}

/** The type a claim names its thing by, for a type's own way of telling a state; none for a kept thing, which is what it is, as `it` is. */
function typeOf(t: Target): string | undefined {
  return 'it' in t || listOf(t) || (t as Description).held ? undefined : (t as Description).category;
}

/** Does a text hold the claim of what something says (before `not`)? */
const saysIt = (text: string, a: StepAction, v: Against | undefined, type?: string): boolean =>
  compareValues(comparedBy(a)!, text, written(a, 'value', v?.value ?? ''), comparesBy(a, type));

const trimmed = (v: unknown): unknown => (typeof v === 'string' ? v.trim() : v);

/** What an element holds as a word compares it, with no spaces round a text; nothing where there is no element. */
const heldOn = (seen: Seen | undefined, word: string, type?: string): unknown =>
  trimmed(seen?.holds(word, type));

/** Of the ways a claim of an element's words is asked of it (`says` of a `Seen`), the one that holds it (before `not`). */
function wayOn(seen: Seen, a: StepAction, v: Against | undefined, type?: string) {
  const word = comparedBy(a)!;
  // A text of a line may stand between spaces that nothing shows; what is kept as a kind is as it was read.
  const value = v?.value ?? '';
  const trim = typeof value === 'string' && (word === 'is' || seen.held !== undefined);
  const want = written(a, 'value', trim ? value.trim() : value);
  const by = comparesBy(a, type);
  return wayThat(seen.says(word, type).map(trimmed), (have) => compareValues(word, have, want, by));
}

/** Does what a person sees of an element hold the claim (before `not`)? */
async function holdsOn(seen: Seen, a: StepAction, v: Against | undefined, type?: string): Promise<boolean> {
  if (a.expect === 'exists') return true;
  return comparedBy(a) ? !!wayOn(seen, a, v, type) : seen.state(a.expect!, type);
}

/** The words a failure says of it: what it holds, or the words on it, those of a box in its label. */
const wordsOf = (seen: Seen, type?: string): unknown =>
  seen.held ?? seen.holds('contains', type) ?? seen.text;

/**
 * Whether a description is of a dialog with nothing that tells one on the page from another (`the Dialog`,
 * `a Dialog`, `no Dialog`), but for the first or the last place, which one has. Where the page shows none, the
 * browser's own (an alert, a question) is what it names, for a claim of what a dialog says.
 */
export const isAnyDialog = (d: Description): boolean =>
  d.category === 'Dialog' &&
  d.text === undefined &&
  Math.abs(d.ordinal ?? 1) === 1 &&
  !d.elsewhere &&
  !d.states.length &&
  !d.context.length;

/** What the browser's own last dialog said, while that stands. */
export const stillSaid = (own: OwnDialog | undefined): string | undefined =>
  own?.over ? undefined : own?.said;

/** The same where a claim asks it of a thing the page shows none of. */
const browserSaid = (a: StepAction, t: Target, s: Surface): string | undefined =>
  comparedBy(a) && !('it' in t) && !listOf(t) && isAnyDialog(t) ? stillSaid(s.page?.dialog?.()) : undefined;

/** Why no Dialog, or no Alert, is there, where the browser has had a dialog of its own. */
export function hadDialog(type: string | undefined, k: Pick<DoKit, 'surface'>): string | undefined {
  const own = type === 'Dialog' || type === 'Alert' ? k.surface.page?.dialog?.() : undefined;
  if (!own || (type === 'Dialog' && !own.over)) return undefined;
  const why = type === 'Alert' ? 'is a Dialog' : 'is over: a phrase since then has done something else';
  return `the browser's own, which said ${valueShort(own.said)}, ${why}`;
}

/** The failure of a claim of what the browser's own last dialog said. */
function dialogFailure(said: string, a: StepAction, v: Against | undefined, type?: string): PbError {
  const holds = saysIt(said, a, v, type);
  const where = whereSaid(comparedBy(a), holds, said, v?.text, comparesBy(a, type));
  return new PbError('E_ASSERT', `the last dialog said ${valueSaid(said)}${where}`);
}

/** A claim about one element: looked at again until it holds; a missing one fails saying so. */
async function one(a: StepAction, t: Target, v: Against | undefined, k: DoKit): Promise<void> {
  const s = k.surface;
  const not = !!a.not;
  // `invisible` and `hidden` look for what is present but not shown, so they look in full.
  const mode = a.expect && !not && seeksUnseen(a.expect) ? 'full' : undefined;
  const presence = aboutPresence(a.expect);
  const type = typeOf(t);
  // `it` has no type in the line: what it is matters where a type says the comparing word its own way.
  const word = 'it' in t ? comparedBy(a) : undefined;
  const saying = word ? typesSaying(word, profilesInForce()) : [];
  // Nothing there is an answer for a check of whether it is there or shown. A claim that it is not
  // shown holds (`hidden`, `invisible`, `not visible`, `not present`), as Playwright's toBeHidden
  // does; one that it is (`not hidden`) does not. Else it is looked for again.
  const absent = presence && seeksUnseen(a.expect as string) !== not;
  let last: Seen | undefined;
  let found = false;
  let several = 0;
  let gone = 0;
  let dialog: string | undefined;
  const ok = await lookUntil(k, async () => {
    const hits = await s.now(a, t, mode);
    dialog = hits.length ? undefined : browserSaid(a, t, s);
    if (dialog !== undefined) return saysIt(dialog, a, v, type) !== not;
    several = hits.length > 1 && !('it' in t) && !listOf(t) ? hits.length : 0;
    last = undefined;
    // `the` is the one meant, so two that fit answer nothing: they are looked at again, since a page
    // that changes may show both for a moment. That it is not there, or not shown, is so when none is.
    if (several && !absent) return false;
    gone = 0;
    let unseen = 0;
    // `it` is all the phrase before was on: the claim is of each of them.
    for (const hit of several || 'it' in t ? hits : hits.slice(0, 1)) {
      const seen = await s.told(hit);
      if (!seen) {
        unseen++;
        continue;
      }
      found = true;
      last = seen;
      const kind = saying.length ? seen.isA(saying) : type;
      if ((await holdsOn(seen, a, v, kind)) === not) return false;
    }
    if (absent && 'it' in t) {
      const n = await s.mayBe(hits);
      if (n) throw itUntold(n);
    }
    if (absent || !last) return absent;
    // One of them that is gone answers as it would alone: that it is not there, or not shown, and no more.
    if ('it' in t) gone = unseen + (await s.gone(hits));
    return !gone;
  });
  if (ok) return;
  if (dialog !== undefined) throw dialogFailure(dialog, a, v, type);
  if (several && !absent) throw severalFit(several, targetLabel(t), `${stepSaid(a)}: `);
  if (gone)
    throw new PbError(presence ? 'E_ASSERT' : 'E_STALE_REF', `${stepSaid(a)}: ${goneSaid(gone, 2)}`, {
      possibleCause: WHY_GONE,
    });
  if ((!found || (!last && 'it' in t)) && !presence) throw await missing(a, t, s, k);
  const showing = a.expect === 'visible' || a.expect === 'displayed';
  // Not there for a person at all: why, from what is there when hidden things count too.
  if (!found && showing && !not) {
    const [hit] = await s.now(a, t, 'full').catch(() => []);
    last = hit ? await s.told(hit) : undefined;
  }
  // Why it is not shown, said beside what was expected.
  const extra = showing && !not ? await last?.why() : undefined;
  const elsewhere = last ? undefined : await s.elsewhere(t).catch(() => undefined);
  throw failure(a, t, v, last, extra, elsewhere);
}

/** The failure of a claim about one element, saying what it saw. */
function failure(
  a: StepAction,
  t: Target,
  against: Against | undefined,
  seen: Seen | undefined,
  why?: string,
  elsewhere?: string,
): PbError {
  const not = !!a.not;
  const what = targetLabel(t);
  const v = against?.text;
  const vs = valueSaid(v);
  // What it says though it is not to is said as it is read there (`42 kg`, a unit drawn by a style).
  const way = not && seen && comparedBy(a) ? wayOn(seen, a, against, typeOf(t))?.have : undefined;
  /** Where in what it says or holds the failure lies. */
  const where = (is: unknown): string => whereSaid(comparedBy(a), not, is, v, comparesBy(a, typeOf(t)));
  switch (a.expect) {
    case 'contains':
      if (seen?.held !== undefined)
        return new PbError(
          'E_ASSERT',
          `${what} holds ${valueSaid(seen.held)}; expected it ${not ? 'not ' : ''}to ${heldWord('contains')} ${vs}${where(seen.held)}`,
          {
            possibleCause:
              'this may be because a comparison reads what the element holds (what is typed in a field, the option chosen in a dropdown); its label is read as a member (its possessive and "label")',
          },
        );
      break;
    case 'shows': {
      const is = way ?? heldOn(seen, 'is', typeOf(t)) ?? '';
      return new PbError('E_ASSERT', `${what} is ${valueSaid(is)}${not ? '' : `, not ${vs}${where(is)}`}`);
    }
    case 'exists':
      break;
    default:
      return new PbError(
        'E_ASSERT',
        `${what} is ${not ? '' : 'not '}${a.expect}${why ? `: ${why}` : ''}`,
        seen ? undefined : { possibleCause: elsewhere ?? 'it may not be on the page' },
      );
  }
  const says = way ?? (seen && wordsOf(seen, typeOf(t)));
  const shows = seen?.held === undefined ? 'shows' : 'holds';
  return new PbError(
    'E_ASSERT',
    `expected ${stepSaid(a)}${seen ? `, but it ${shows} ${valueSaid(says)}${where(says)}` : ', but nothing matches it'}`,
    elsewhere ? { possibleCause: elsewhere } : undefined,
  );
}

/** Nothing a claim names is there: say so, never with another element's state. */
export async function missing(a: StepAction, t: Target, s: Surface, k: DoKit): Promise<PbError> {
  if ('it' in t) return itRemoved(a);
  const d = t as Description;
  // In human mode, a name only a screen reader hears names nothing.
  const hiddenName = k.mode === 'human' && (await s.now(a, t, 'full').catch(() => [])).length > 0;
  return new PbError(
    'E_NOT_FOUND',
    `${stepSaid(a)}: no ${d.category ?? 'element'}${d.text !== undefined ? ` is called "${d.text}"` : ' was found'}${
      hiddenName ? ' that a person can see (the name is only under the hood)' : ''
    }`,
    {
      possibleCause: hiddenName
        ? HOOD_NAME
        : ((await s.elsewhere(t).catch(() => undefined)) ??
          `this may be because ${hadDialog(d.category, k) ?? 'nothing on the page matches the description yet'}`),
    },
  );
}

/** A claim about several elements (`every Checkbox is checked`): each told, tallied by the one rule. */
async function tally(a: StepAction, d: Description, v: Against | undefined, k: DoKit): Promise<void> {
  const s = k.surface;
  const not = !!a.not;
  let n = 0;
  let ok: unknown[] = [];
  let dialog: string | undefined;
  const held = await lookUntil(k, async () => {
    const hits = await s.now(a, d);
    n = hits.length;
    ok = [];
    dialog = n ? undefined : browserSaid(a, d, s);
    if (dialog !== undefined) return quantityHolds(d, 1, saysIt(dialog, a, v, d.category) === not ? 0 : 1);
    // What the Rows of a page that marks none say is asked as `the Row containing …` is, which nothing tells.
    const says = { ...d, text: v?.text, exact: false };
    if (!n && a.expect === 'contains' && d.text === undefined && isRowByWords(says)) await s.now(a, says);
    for (const hit of hits) {
      const seen = await s.told(hit);
      if (seen && (await holdsOn(seen, a, v, d.category)) !== not) ok.push(hit);
    }
    // every needs something to check: a page that has not drawn its checkboxes yet must not pass
    // "every Checkbox is checked".
    return quantityHolds(d, n, ok.length);
  });
  // What it found holding is `it` and `them` for the phrase after.
  if (held) return s.them(ok);
  if (dialog !== undefined) throw dialogFailure(dialog, a, v, d.category);
  const kind = categoryWord(d.category ?? '')?.singular ?? 'element';
  throw new PbError(
    'E_ASSERT',
    d.every && n === 0
      ? `${stepSaid(a)}: no ${kind} was found, and every needs at least one`
      : `${stepSaid(a)}: it holds for ${ok.length} of ${n} ${d.category ?? 'elements'}`,
    d.every && n === 0
      ? {
          possibleCause:
            (await s.elsewhere(d).catch(() => undefined)) ??
            `this may be because the check needs at least one; when none is fine, the check is what must not be there (ensure no ${kind} is not ...)`,
        }
      : undefined,
  );
}
