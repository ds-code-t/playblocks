// What asks about a given name whose thing is not there, in that thing's own words: a check or a condition is
// bound from the thing as a line that names it itself is, so both are told alike.
import type { Claim, Operand, Value } from '../lexicon/index.ts';
import { onlyReference, referenceRoots } from '../template/index.ts';
import { checkOn } from './bind.ts';
import { type StepAction, word } from './grammar.ts';
import { phraseStrings } from './itvalue.ts';

/** What a condition on a name alone (`if {{x}}`) asks of the thing it names: whether it is there. */
const TRUTHS: Record<NonNullable<StepAction['truth']>, Claim> = {
  itself: { kind: 'exists' },
  true: { kind: 'exists' },
  value: { kind: 'exists' },
  resolved: { kind: 'exists' },
  false: { kind: 'exists', not: true },
  novalue: { kind: 'exists', not: true },
};

/** What a phrase asks of what: a value's truth, a plain comparison of two values, or what the evaluator checks. */
function askedBy(a: StepAction): { subject: Operand; claim: Claim } | undefined {
  if (a.lex) return a.lex.check;
  const value = (text = ''): Value => {
    const ref = onlyReference(text);
    const [vtype] = a.readAs?.find((r) => r.written === text)?.types ?? [];
    return {
      kind: 'value',
      ...(ref === undefined
        ? { quote: a.numbers?.includes('value') ? 'number' : 'double', text }
        : { quote: 'template', text: ref }),
      ...(vtype ? { vtype } : {}),
      ...(a.compare ? { modifier: a.compare } : {}),
    };
  };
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
const SAID = ['lex', 'expect', 'subject', 'op', 'value', 'valueList', 'compare', 'numbers', 'not', 'truth'];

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
