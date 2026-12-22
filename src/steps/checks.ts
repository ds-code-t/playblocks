// The checks (the action `ensure`, whatever mode word the line has), one doer for both adapters. A check reads only what the
// surface says a person sees of an element (`Seen`) and the values the kit resolves, waits by
// looking again until the claim holds or the step's time runs out, and fails saying what it saw.
// It fails softly where the mode word's meaning says so.
import { finishedSteps } from '../data/index.ts';
import { type Description, categoryWord, seeksUnseen } from '../element-types/index.ts';
import {
  compare as compareValues,
  isNotComparable,
  listHolds,
  severalFit,
  textMatches,
} from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { HOOD_NAME } from '../snapshot/index.ts';
import { forUse } from '../template/index.ts';
import { statusIs, stepStatus } from './background.ts';
import { type DoKit, defineDoer } from './doers.ts';
import {
  type Joined,
  listOf,
  said as stepSaid,
  type StepAction,
  type Target,
  targetLabel,
  type TextsAsked,
} from './grammar.ts';
import { carriesTag, stepEngine, wordFormsOf } from './core.ts';
import type { Seen, Surface } from './surface.ts';
import { isMany, quantityHolds } from './tally.ts';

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
      if (isNotComparable(e) && Date.now() < end) return false;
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
function aboutPresence(expect: string | undefined): boolean {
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

async function claim(a: StepAction, k: DoKit): Promise<void> {
  const not = !!a.not;
  const v = a.value !== undefined ? k.text(a.value) : undefined;
  if (a.chain) return chain(a, k);
  if (asksStep(a.target)) return ofStep(a, a.target, k);
  if (a.tense) {
    if (!k.past) throw new PbError('E_UNSUPPORTED', `"${stepSaid(a)}" looks back in a browser's timeline`);
    return k.past(a);
  }
  switch (a.expect) {
    case 'compare':
      return compare(a, k);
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
    case 'title':
    case 'url': {
      const s = k.surface;
      let have = '';
      const ok = await lookUntil(k, async () => {
        const w = await s.where();
        have = a.expect === 'title' ? w.title : w.url;
        return compareValues(a.op ?? 'is', have, written(a, 'value', v ?? ''), { adverb: a.compare }) !== not;
      });
      if (!ok) throw new PbError('E_ASSERT', `the ${a.expect} is "${have}"`);
      return;
    }
    case 'dialog': {
      const s = k.surface;
      const read = s.page?.dialog;
      if (!read) throw new PbError('E_UNSUPPORTED', 'dialog checks run only in a browser');
      let have = '';
      const ok = await lookUntil(k, async () => {
        have = read() ?? '';
        return compareValues(a.op === 'contains' ? 'contains' : 'is', have, v ?? '') !== not;
      });
      if (!ok) throw new PbError('E_ASSERT', `the last dialog said "${have}"`);
      return;
    }
  }
  const t = a.target!;
  if (!('it' in t) && !listOf(t) && isMany(t as Description)) return tally(a, t as Description, v, k);
  return one(a, t, v, k);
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
    ran = (names ?? finishedSteps()).filter((n) => {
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

/** `ensure A and B`, `ensure A or B`: each a condition, looked at again until the chain holds. */
async function chain(a: StepAction, k: DoKit): Promise<void> {
  const ch = a.chain!;
  let seen: boolean[] = [];
  const ok = await lookUntil(k, async () => {
    seen = [];
    for (const item of ch.items) seen.push(await k.holds({ word: a.word, ...item } as StepAction));
    return ch.by === 'or' ? seen.some(Boolean) : seen.every(Boolean);
  });
  if (ok) return;
  const text = stepSaid(a).replace(/^\S+\s+/, '');
  const failed = ch.items.filter((_x, i) => !seen[i]).length;
  throw new PbError(
    'E_ASSERT',
    `${text}: ${ch.by === 'or' ? 'none of them held' : `${failed} of ${ch.items.length} did not hold`} after ${k.timeout} ms`,
  );
}

/** A side of a comparison as the step writes it: a number written without quotes is a number, not its text. */
const written = (a: StepAction, side: 'subject' | 'value', v: unknown): unknown =>
  a.numbers?.includes(side) && typeof v === 'string' ? Number(v) : v;

/** Several values as a failure says them: `("a", or "b")`, `none of ("a", "b")`. */
function joinedSaid({ by, how }: Joined, items: string[]): string {
  if (!how) return `(${items.join(by === 'or' ? ', or ' : ', and ')})`;
  // Rows of the how-many table, by the words a step writes in front of a list.
  const word = { no: 'none', every: 'all' }[how.word] ?? how.word;
  return `${word}${how.n === undefined ? '' : ` ${how.n}`} of (${items.join(', ')})`;
}

/** Two values compared (`"{{total}}" is greater than 5`), or one with a list of them. */
function compare(a: StepAction, k: DoKit): void {
  const left = forUse(k.value(a.subject ?? ''));
  const right = forUse(k.value(a.value ?? ''));
  // A list of values (5 is greater than (6, 5, or 4)): each compared, joined by and or or.
  const rights = a.valueList ? a.valueList.values.map((x) => forUse(k.value(x))) : [right];
  const each = rights.map((r) =>
    compareValues(a.op ?? 'is', written(a, 'subject', left), written(a, 'value', r), {
      adverb: a.compare,
      margin: a.margin,
    }),
  );
  const ok = a.valueList ? listHolds(a.valueList, each) : each[0];
  if (ok !== !!a.not) return;
  const shown = a.valueList
    ? joinedSaid(
        a.valueList,
        rights.map((r) => JSON.stringify(r)),
      )
    : JSON.stringify(right);
  throw new PbError(
    'E_ASSERT',
    `expected ${JSON.stringify(left)} ${a.not ? 'not ' : ''}to ${heldWord(a.op ?? 'is')} ${shown}`,
  );
}

/** The type a claim's thing names, for a type's own way of telling a state. */
function typeOf(t: Target): string | undefined {
  return 'it' in t || listOf(t) ? undefined : (t as Description).category;
}

/** Is a text what is asked: written so, seen by the adverb, or of the pattern. */
const isAsked = (have: string, want: string | { pattern: string }, adverb?: string): boolean =>
  typeof want === 'string'
    ? textMatches(have, want, adverb)
    : compareValues('is', have, new RegExp(want.pattern), { adverb });

/**
 * Do a dropdown's options meet what is asked: to be these texts, all of them in this order, or to
 * hold them, in any? Several joined by `and` are one list; any other joining asks each on its own.
 */
function offers(
  have: string[],
  { are, asked }: NonNullable<StepAction['options']>,
  adverb?: string,
): boolean {
  if (typeof asked === 'string' || 'pattern' in asked)
    return are
      ? have.length === 1 && isAsked(have[0], asked, adverb)
      : have.some((h) => isAsked(h, asked, adverb));
  const { items } = asked;
  if (are && asked.by === 'and' && !asked.how) {
    const all = inOrder(asked);
    return all.length === have.length && all.every((w, i) => isAsked(have[i], w, adverb));
  }
  return listHolds(
    asked,
    items.map((x) => offers(have, { are, asked: x }, adverb)),
  );
}

/** Texts joined by `and`, one after the other. */
function inOrder(asked: TextsAsked): (string | { pattern: string })[] {
  if (typeof asked === 'string' || 'pattern' in asked) return [asked];
  if (asked.by === 'or' || asked.how)
    throw new PbError('E_INPUT', 'one list of options is given in order, with no choice inside it', {
      possibleCause: 'this may be because the choice goes outside: ("Red" and "Blue") or ("Red" and "Green")',
    });
  return asked.items.flatMap(inOrder);
}

/** What is asked with its references filled: one that holds a list is its texts, joined by `and`. */
function filled(asked: TextsAsked, k: DoKit): TextsAsked {
  if (typeof asked === 'string') {
    const v = k.value(asked);
    return Array.isArray(v) ? { by: 'and', items: v.map((x) => String(forUse(x))) } : k.text(asked);
  }
  return 'pattern' in asked ? asked : { ...asked, items: asked.items.map((x) => filled(x, k)) };
}

/** What is asked of the options, in a failure's words. */
const askedSaid = (asked: TextsAsked): string =>
  typeof asked === 'string'
    ? JSON.stringify(asked)
    : 'pattern' in asked
      ? `/${asked.pattern}/`
      : joinedSaid(asked, asked.items.map(askedSaid));

/** Does what a person sees of an element hold the claim (before `not`)? */
async function holdsOn(seen: Seen, a: StepAction, v: string | undefined, type?: string): Promise<boolean> {
  const adverb = a.compare;
  switch (a.expect) {
    case 'exists':
      return true;
    case 'contains':
      return compareValues(
        'contains',
        seen.held?.trim() ?? seen.text,
        (seen.held !== undefined ? v?.trim() : v) ?? '',
        {
          adverb,
        },
      );
    case 'text':
      return compareValues(
        a.op ?? 'is',
        seen.held?.trim() ?? seen.text,
        written(a, 'value', (seen.held !== undefined ? v?.trim() : v) ?? ''),
        {
          adverb,
        },
      );
    case 'value':
      return compareValues('is', seen.value ?? '', written(a, 'value', v ?? ''), { adverb });
    // is "x": a field's value, a dropdown's chosen options, else its text.
    case 'shows':
      return compareValues('is', (seen.held ?? seen.text).trim(), written(a, 'value', (v ?? '').trim()), {
        adverb,
      });
    case 'attribute': {
      // The markup's attribute: a starting value, not what a person sees now.
      const have = await seen.attribute(a.attr ?? '');
      return have !== null && (v === undefined || textMatches(have, v, adverb ?? 'precisely'));
    }
    case 'marker': {
      const m = await seen.markers(a.marker ?? 'error');
      return v !== undefined
        ? m.words.some((w) => textMatches(w, v, adverb) || w.includes(v))
        : m.words.length > 0 || m.invalid;
    }
    case 'options': {
      return offers(await seen.options(), a.options!, adverb);
    }
    default:
      return seen.state(a.expect!, type);
  }
}

/** What a person sees of it, in a few words, for a failure. */
function said(seen: Seen): string {
  return seen.held !== undefined ? `it holds "${seen.held}"` : `it shows "${seen.text.trim().slice(0, 80)}"`;
}

/** A claim about one element: looked at again until it holds; a missing one fails saying so. */
async function one(a: StepAction, t: Target, v: string | undefined, k: DoKit): Promise<void> {
  const s = k.surface;
  const not = !!a.not;
  // `invisible` and `hidden` look for what is present but not shown, so they look in full.
  const mode = a.expect && !not && seeksUnseen(a.expect) ? 'full' : k.mode;
  const presence = aboutPresence(a.expect);
  const type = typeOf(t);
  const asked = a.options ? { ...a, options: { ...a.options, asked: filled(a.options.asked, k) } } : a;
  // Nothing there is an answer for a check of whether it is there or shown. A claim that it is not
  // shown holds (`hidden`, `invisible`, `not visible`, `not present`), as Playwright's toBeHidden
  // does; one that it is (`not hidden`) does not. Else it is looked for again.
  const absent = presence && seeksUnseen(a.expect as string) !== not;
  let last: Seen | undefined;
  let found = false;
  let several = 0;
  const ok = await lookUntil(k, async () => {
    const hits = await s.now(a, t, mode);
    several = hits.length > 1 && !('it' in t) && !listOf(t) ? hits.length : 0;
    last = undefined;
    // `the` is the one meant, so two that fit answer nothing: they are looked at again, since a page
    // that changes may show both for a moment. That it is not there, or not shown, is so when none is.
    if (several && !absent) return false;
    for (const hit of several ? hits : hits.slice(0, 1)) {
      const seen = await s.seen(hit);
      if (!seen) continue;
      found = true;
      last = seen;
      if ((await holdsOn(seen, asked, v, type)) === not) return false;
    }
    return last !== undefined || absent;
  });
  if (ok) return;
  if (several && !absent) throw severalFit(several, targetLabel(t), `${stepSaid(a)}: `);
  if (!found && !presence) throw await missing(a, t, s, k);
  const showing = a.expect === 'visible' || a.expect === 'displayed';
  // Not there for a person at all: why, from what is there when hidden things count too.
  if (!found && showing && !not) {
    const [hit] = await s.now(a, t, 'full').catch(() => []);
    last = hit ? await s.seen(hit) : undefined;
  }
  // What it has, said beside what was expected: a dropdown's options, why it is not shown.
  const extra =
    a.expect === 'options'
      ? `it has ${JSON.stringify(await last?.options().catch(() => []))}`
      : showing && !not
        ? await last?.why()
        : undefined;
  const elsewhere = last ? undefined : await s.elsewhere(t).catch(() => undefined);
  throw failure(asked, t, v, last, extra, elsewhere);
}

/** The failure of a claim about one element, saying what it saw. */
function failure(
  a: StepAction,
  t: Target,
  v: string | undefined,
  seen: Seen | undefined,
  why?: string,
  elsewhere?: string,
): PbError {
  const not = !!a.not;
  const what = targetLabel(t);
  const vs = JSON.stringify(v);
  switch (a.expect) {
    case 'contains':
    case 'text':
      if (seen?.held !== undefined)
        return new PbError(
          'E_ASSERT',
          `${what} holds ${JSON.stringify(seen.held)}; expected it ${not ? 'not ' : ''}to ${heldWord(a.expect === 'contains' ? 'contains' : (a.op ?? 'is'))} ${vs}`,
          {
            possibleCause:
              'this may be because a comparison reads what the element holds (what is typed in a field, the option chosen in a dropdown); its label is read by the name in front of the type, or by "labelled"',
          },
        );
      break;
    case 'shows':
      return new PbError(
        'E_ASSERT',
        `${what} is ${JSON.stringify((seen?.held ?? seen?.text ?? '').trim())}${not ? '' : `, not ${vs}`}`,
      );
    case 'attribute':
      return new PbError(
        'E_ASSERT',
        `${what} does not have the ${a.attr} attribute${v !== undefined ? ` ${vs}` : ''}${not ? ' (expected none)' : ''}`,
        {
          possibleCause:
            a.attr === 'value' || a.attr === 'checked'
              ? `this may be because the ${a.attr} attribute is only the starting value, not what a person sees now ("has value" or "is checked" reads that)`
              : undefined,
        },
      );
    case 'marker': {
      const kind = a.marker ?? 'error';
      return new PbError(
        'E_ASSERT',
        `${what} ${not ? 'has' : 'has no'} ${kind}${v !== undefined ? ` ${vs}` : ''}`,
        {
          possibleCause: `this may be because no marker is linked by aria-errormessage or aria-describedby or drawn next to the field, or this app's markers look different (an element type named ${kind === 'error' ? 'Error' : kind === 'warning' ? 'Warning' : 'Info'} sets how they look)`,
        },
      );
    }
    case 'options':
      return new PbError(
        'E_ASSERT',
        `${what} ${not ? 'has' : 'does not have'} ${a.options?.are ? 'exactly ' : ''}the options ${askedSaid(a.options!.asked)}${why ? `; ${why}` : ''}`,
        {
          possibleCause: a.options?.are
            ? 'this may be because "exactly" also requires no other options and the same order'
            : undefined,
        },
      );
    case 'value':
    case 'exists':
      break;
    default:
      return new PbError(
        'E_ASSERT',
        `${what} is ${not ? '' : 'not '}${a.expect}${why ? `: ${why}` : ''}`,
        seen ? undefined : { possibleCause: elsewhere ?? 'it may not be on the page' },
      );
  }
  return new PbError(
    'E_ASSERT',
    `expected ${stepSaid(a)}${seen ? `, but ${said(seen)}` : ', but nothing matches it'}`,
    elsewhere ? { possibleCause: elsewhere } : undefined,
  );
}

/** Nothing a claim names is there: say so, never with another element's state. */
async function missing(a: StepAction, t: Target, s: Surface, k: DoKit): Promise<PbError> {
  // `it` is the element the step before acted on: never found again by position or likeness.
  if ('it' in t)
    return new PbError('E_STALE_REF', `${stepSaid(a)}: it was removed`, {
      possibleCause:
        'this may be because the page removed or redrew it, and neither its ids nor the texts of its row point to an element now; a step that names it again finds it fresh',
    });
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
          'this may be because nothing on the page matches the description yet'),
    },
  );
}

/** A claim about several elements (`every Checkbox is checked`): each told, tallied by the one rule. */
async function tally(a: StepAction, d: Description, v: string | undefined, k: DoKit): Promise<void> {
  const s = k.surface;
  const not = !!a.not;
  let n = 0;
  let ok: unknown[] = [];
  const held = await lookUntil(k, async () => {
    const hits = await s.now(a, d);
    n = hits.length;
    ok = [];
    for (const hit of hits) {
      const seen = await s.seen(hit);
      if (seen && (await holdsOn(seen, a, v, d.category)) !== not) ok.push(hit);
    }
    // every needs something to check: a page that has not drawn its checkboxes yet must not pass
    // "every Checkbox is checked".
    return quantityHolds(d, n, ok.length);
  });
  // What it found holding is `it` and `them` for the phrase after.
  if (held) return s.them(ok);
  const kind = categoryWord(d.category ?? '')?.singular ?? 'element';
  throw new PbError(
    'E_ASSERT',
    d.every && n === 0
      ? `${stepSaid(a)}: no ${kind} was found, and every needs at least one`
      : `${stepSaid(a)}: it holds for ${ok.length} of ${n} ${d.category ?? 'elements'}`,
    d.every && n === 0
      ? {
          possibleCause: `this may be because the check needs at least one; when none is fine, the check is what must not be there (ensure no ${kind} is not ...)`,
        }
      : undefined,
  );
}
