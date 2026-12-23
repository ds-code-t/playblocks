// What fills a slot (`'Button/number: {{x}}'`), checked against the kinds the line gives it. Exactly one
// must fit: a text is read as each value type, or is the name of a thing; anything else must be of the
// kind already, or a variant of it. The same is asked of a value a definition takes or gives back.
import { PbError, valueShort, withArticle } from '../registry/index.ts';
import { convert, handedOff, holdsSecret, isOf, readValue, textOf, typeOf, whyNot } from './reading.ts';
import { lineOf } from './valuetypes.ts';

/** A slot of a line, with the kinds of what may fill it. */
export interface Slot {
  /** The slot as the line writes it, its quotes included. */
  written: string;
  /** The element types a thing that fills it may be. */
  things?: string[];
  /** The value types a value that fills it may be. */
  values?: string[];
}

/** Nothing at all: a slot filled with it stays the placeholder it is. */
const isNothing = (v: unknown): boolean =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

/** The kinds a slot takes, in words: `a Button, a Link or a number`. */
const kindsSaid = ({ things = [], values = [] }: Slot): string => {
  const all = [...things, ...values].map(withArticle);
  // A tag may stand for many types: the first few say which.
  if (all.length > 6) return `${all.slice(0, 5).join(', ')} or another of ${all.length} kinds`;
  return all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all.at(-1)}` : (all[0] ?? 'anything');
};
/** What came, in words, a masked value as the text that stands for it. */
export const cameSaid = (v: unknown): string => {
  if (holdsSecret(v)) return 'a masked value';
  const type = typeof v === 'string' ? undefined : typeOf(v);
  return `${type ? `the ${type} ` : ''}${valueShort(typeof v === 'object' && v !== null ? textOf(v) : v)}`;
};

/** The refusal of a slot that nothing fills, as it stands in the line. */
export const notFilled = (slot: Slot, ref: string): PbError =>
  new PbError('E_TEMPLATE', `${slot.written} is not filled: {{${ref}}} holds nothing`, {
    possibleCause: `this may be because nothing saved it before this step; a text that may be empty is written "{{${ref}}}"`,
  });

/** The refusal of what is none of a slot's kinds: `came` says it in words, as a thing does its type. */
export const noneOfSlot = (slot: Slot, ref: string, came: string, cause?: string): PbError =>
  new PbError('E_INPUT', `${slot.written} takes ${kindsSaid(slot)}, and {{${ref}}} holds ${came}`, {
    possibleCause: cause ?? `this may be because another value was saved under {{${ref}}}`,
  });

/** Those of the value types a value is one of, a wider one left out where it is one of a narrower. */
function fitting(v: unknown, types: readonly string[]): string[] {
  const bare = handedOff(v);
  // `data` takes any value.
  const fit = types.filter(
    (t) => t === 'data' || (typeof bare === 'string' ? readValue(bare, t).ok : isOf(bare, t)),
  );
  const above = (a: string, b: string): boolean =>
    a !== b && (a === 'data' || lineOf(b).some((d) => d.name === a));
  return fit.filter((a) => !fit.some((b) => above(a, b)));
}

/** What a slot is filled with: a value of one of its value types, the name of a thing, or a value of any kind. */
type Filled = { is: 'value'; type?: string } | { is: 'name'; text: string };

/**
 * What fills a slot, when it is no element: of which of its kinds it is. `asThing`: the slot stands where
 * the line takes only a thing, so a text is the name of one, whatever else it might be read as.
 */
export function fillsSlot(v: unknown, slot: Slot, ref: string, asThing = false): Filled {
  if (isNothing(v)) throw notFilled(slot, ref);
  const { things = [], values = [] } = slot;
  if (!things.length && !values.length) return { is: 'value' };
  const text = typeof handedOff(v) === 'string' ? String(handedOff(v)) : undefined;
  const fit = asThing && things.length ? [] : fitting(v, values);
  const named = things.length > 0 && text !== undefined;
  if (named && !fit.length) return { is: 'name', text };
  if (fit.length === 1 && !named) return { is: 'value', type: fit[0] };
  if (fit.length)
    throw new PbError(
      'E_AMBIGUOUS',
      `${slot.written} takes one of its kinds, and {{${ref}}} holds ${cameSaid(v)}, which is ${[...fit.map(withArticle), ...(named ? [`the name of ${kindsSaid({ ...slot, values: [] })}`] : [])].join(' and ')}`,
      {
        possibleCause:
          'this may be because a plain text says no kind of its own: name one kind in the slot, or save the value as what it is ("5" number)',
      },
    );
  const why = values.length === 1 && text !== undefined && !named ? whyNot(v, values[0]) : undefined;
  throw noneOfSlot(slot, ref, cameSaid(v), why?.possibleCause);
}

/** The kinds a definition names for a value it takes or gives back, as a line's slot names them. */
export interface OfKind {
  things?: readonly string[];
  values?: readonly string[];
  /** The words written out, one of which it is. */
  listed?: readonly string[];
  /** It may be nothing. */
  none?: boolean;
  /** A text may be the name of a thing: what a definition gives, which a line reads as the kind it says. */
  named?: boolean;
}

/**
 * A value a definition takes or gives back, as one of the kinds it says: a text and a bare number are read
 * as it, and anything else is of it already; a type is a thing, and no text is one. `says` starts the refusal
 * (`$fee gives`).
 */
export function asKind(v: unknown, kinds: OfKind, says: string): unknown {
  const { things = [], values = [], listed = [] } = kinds;
  if ((v === undefined || v === null || v === '') && kinds.none) return v;
  const text = typeof v === 'string';
  if (text && listed.includes(v)) return v;
  const there = v !== undefined && v !== null;
  const fit = there ? fitting(v, values) : [];
  const named = things.length > 0 && text && v !== '' && !!kinds.named;
  if (fit.length === 1 && !named) return text || typeof v === 'number' ? convert(v, fit[0]) : v;
  if (named && !fit.length) return v;
  const one = values.length === 1 && text && !things.length ? values[0] : undefined;
  const r = one ? readValue(v, one) : undefined;
  const several = r && !r.ok && r.why ? ` (${r.why})` : '';
  const all = [...listed.map((w) => JSON.stringify(w)), ...[...things, ...values].map(withArticle)];
  const takes = all.length > 1 ? `${all.slice(0, -1).join(', ')} or ${all.at(-1)}` : all[0];
  const noThing = text && v !== '' && things.length > 0 && !named;
  const came = there ? `${noThing ? 'the text ' : ''}${cameSaid(v)}` : 'nothing';
  throw new PbError(
    'E_INPUT',
    `${says} ${takes}, and this is ${came}${several}${fit.length ? ', which is more than one of them' : ''}`,
    {
      possibleCause:
        (one && whyNot(v, one)?.possibleCause) ??
        (noThing
          ? `this may be because a text names no thing by itself: its type says which it is (the ${holdsSecret(v) ? '"…"' : cameSaid(v)} ${things[0]})`
          : 'this may be because the kind it says is not the kind of value meant'),
    },
  );
}
