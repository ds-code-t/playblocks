// A phrase on a name, as one that says what the name stands for. What asks about a given name whose thing is
// not there is bound from the thing, as a line that names it itself is, so both are told alike; what is on a
// name that holds several things is on each of them, as `them` is.
import { type Claim, type Operand, readsMember, type Value } from '../lexicon/index.ts';
import { onlyReference, referenceRoots } from '../template/index.ts';
import { checkOn } from './bind.ts';
import { type StepAction, word } from './grammar.ts';
import { phraseStrings } from './itvalue.ts';
import { readsValue } from './lexrun.ts';
import { namedIn, referenceOf, thingsHeld } from './named.ts';

/** What a condition on a name alone (`if {{x}}`) asks of the thing it names: whether it is there. */
const TRUTHS: Record<NonNullable<StepAction['truth']>, Claim> = {
  itself: { kind: 'exists' },
  true: { kind: 'exists' },
  value: { kind: 'exists' },
  resolved: { kind: 'exists' },
  false: { kind: 'exists', not: true },
  novalue: { kind: 'exists', not: true },
};

/** A value a phrase is written with, as the evaluator reads one. */
function valueIn(a: StepAction, text = ''): Value {
  const ref = onlyReference(text);
  const [vtype, ...via] = a.readAs?.find((r) => r.written === text)?.types.toReversed() ?? [];
  return {
    kind: 'value',
    ...(ref === undefined
      ? { quote: a.numbers?.includes('value') ? 'number' : 'double', text }
      : { quote: 'template', text: ref }),
    ...(vtype ? { vtype } : {}),
    ...(via.length ? { via: via.reverse() } : {}),
    ...(a.compare ? { modifier: a.compare } : {}),
  };
}

/** What a phrase asks of what: a value's truth, a plain comparison of two values, or what the evaluator checks. */
function askedBy(a: StepAction): { subject: Operand; claim: Claim } | undefined {
  if (a.lex) return a.lex.check;
  const value = (text?: string): Value => valueIn(a, text);
  if (a.truth) return { subject: value(a.subject ?? a.value), claim: TRUTHS[a.truth] };
  if (a.expect !== 'compare' || !a.op) return undefined;
  const { by, how, values } = a.valueList ?? {};
  const object: Operand = by
    ? { kind: 'list', by, items: values!.map(value), ...(how ? { how } : {}) }
    : value(a.value);
  const is = a.op === 'is' ? { is: true as const } : {};
  const word = a.op === 'is' ? 'equals' : a.op;
  return {
    subject: value(a.subject),
    claim: { kind: 'couple', word, object, ...is, ...(a.not ? { not: true } : {}) },
  };
}

/** What a check says itself by, beside how it is done. */
const SAID = [
  'lex',
  'target',
  'expect',
  'subject',
  'op',
  'value',
  'valueList',
  'compare',
  'numbers',
  'not',
  'truth',
];

const plain = (a: StepAction): StepAction => {
  const kept = Object.entries(a).filter(([k]) => !SAID.includes(k));
  return { ...Object.fromEntries(kept), word: word('ensure') };
};

/** The name that stands on its own in a check or a condition (`if {{x}}`). */
export const nameAlone = (a: StepAction): string | undefined =>
  a.truth === 'itself' ? onlyReference(a.subject ?? a.value ?? '') : undefined;

/** A name on its own that stands for a thing, asked whether that is there. */
export const whetherThere = (a: StepAction, name: string): StepAction =>
  checkOn(plain(a), { kind: 'value', quote: 'template', text: name }, TRUTHS.itself);

/**
 * What asks about a given name, asking of the thing it names (`of`) instead; `alone`: of nothing beside it.
 * Undefined where the name stands in what describes another thing, or with more said of it than a thing takes.
 */
export function inOwnWords(
  a: StepAction,
  name: string,
  of: Operand,
): { a: StepAction; alone: boolean } | undefined {
  const asked = askedBy(a);
  if (!asked) return undefined;
  const named = (o: Operand): o is Value => o.kind === 'value' && o.quote === 'template' && o.text === name;
  /** The thing, read as the line reads the name (`{{x}}'s label`). */
  const own = (v: Value): Operand => {
    const { kind: _, quote: __, text: ___, ...read } = v;
    return of.kind === 'thing' ? { ...of, ...read } : of;
  };
  const put = (o: Operand): Operand =>
    named(o) ? own(o) : o.kind === 'list' ? { ...o, items: o.items.map(put) } : o;
  const subject = put(asked.subject);
  if (phraseStrings([subject, asked.claim]).flatMap(referenceRoots).includes(name)) return undefined;
  return { a: checkOn(plain(a), subject, asked.claim), alone: named(asked.subject) };
}

/** What a past check of a thing asks, `not` aside, of what a name holds in its place. */
function stoodOf(a: StepAction, subject: Value): NonNullable<StepAction['lex']>['check'] {
  const object = valueIn(a, a.value);
  const claim: Claim =
    a.expect === 'exists'
      ? { kind: 'exists' }
      : a.expect === 'shows'
        ? { kind: 'couple', word: 'equals', object, is: true }
        : a.expect === 'contains'
          ? { kind: 'couple', word: 'contains', object }
          : { kind: 'state', state: a.expect! };
  return { subject, claim, stood: true };
}

/** A reference as the evaluator reads one, where it holds a list of kept things. */
function holdsThings(ref: string | undefined): Value | undefined {
  if (ref === undefined) return undefined;
  const v: Value = { kind: 'value', quote: 'template', text: ref };
  return thingsHeld(v) && v;
}

/** Whether a phrase reads a member of a kept thing (`"XL" is any of {{size}}'s options`). */
const readsOffThing = (a: StepAction): boolean =>
  !!a.readAs?.some(({ written, types, slot }) => {
    const ref = !slot && readsMember(types[0]) ? onlyReference(written) : undefined;
    return !!(namedIn(ref) ?? holdsThings(ref));
  });

/**
 * A phrase on a name that holds a list of kept things (`click {{rows}}`, `{{rows}} are "Open"`), as the
 * evaluator reads it, which is on each of them, and a comparison with what is read off a kept thing;
 * undefined for any other.
 */
export function onEachHeld(a: StepAction): StepAction | undefined {
  const on = a.word === word('in') ? undefined : holdsThings(referenceOf(a.target));
  if (on && a.tense) return { ...plain(a), ...(a.not ? { not: true } : {}), lex: { check: stoodOf(a, on) } };
  if (on) return { ...a, target: undefined, lex: { query: on } };
  if (a.expect === 'compare' && (holdsThings(onlyReference(a.subject ?? '')) || readsOffThing(a))) {
    const { subject, claim } = askedBy(a)!;
    return checkOn(plain(a), subject, claim);
  }
  const reads = readsValue(a) && a.readAs?.some((r) => r.written === a.value && !r.slot && r.types.length);
  if (!reads || !holdsThings(onlyReference(a.value ?? ''))) return undefined;
  return { ...a, value: undefined, lex: { query: valueIn(a, a.value) } };
}
