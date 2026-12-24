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
  /** The same by the kinds that name them, where one is a tag. */
  by?: readonly ValuesBy[];
}

/** A kind that value types are named by: one of them itself, or a tag (`@orderable`) with those that carry it. */
interface ValuesBy {
  kind: string;
  types: readonly string[];
}

/** Nothing at all: a slot filled with it stays the placeholder it is. */
const isNothing = (v: unknown): boolean =>
  v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

const isTag = (k: ValuesBy): boolean => k.kind.startsWith('@');

/** The kinds a slot or a definition takes, in words: `"none", a Button, a Link or a number`. */
const kindsSaid = ({ things = [], values = [], by, listed = [] }: OfKind): string => {
  const types = [
    ...things.map(withArticle),
    // A tag may stand for many types: the first few say which.
    ...(by ?? values.map((t) => ({ kind: t, types: [t] }))).map((k) => {
      const some = k.types.map(withArticle);
      return isTag(k)
        ? `what carries ${k.kind} (${some.slice(0, 3).join(', ')}${some.length > 3 ? ' and more' : ''})`
        : withArticle(k.kind);
    }),
  ];
  const few = types.length > 6 ? [...types.slice(0, 5), `another of ${types.length} kinds`] : types;
  const all = [...listed.map((w) => JSON.stringify(w)), ...few];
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

/** A kind a value fits: the type it is read as, none where it goes on as it came; and the kind in words. */
interface Fit {
  type?: string;
  said: string;
}

/** Whether a value type is a wider one of another: `data` is one of every type. */
const above = (a: string, b: string): boolean =>
  a !== b && (a === 'data' || lineOf(b).some((d) => d.name === a));

/**
 * The kinds of value a value fits, a wider one left out where it is one of a narrower. A tag is wider than
 * each type that carries it, and asks only whether the value is of one of them: where all it could be are
 * one type and its variants it is read as that type, else it goes on as it came. What has a type of its
 * own is of that one, and carries its tags alone.
 */
function fitting(
  v: unknown,
  { values = [], by = values.map((t) => ({ kind: t, types: [t] })) }: OfKind,
): Fit[] {
  const bare = handedOff(v);
  const own = typeof bare === 'string' ? undefined : typeOf(bare);
  const ofOwn = (t: string) => !own || t === own || (t !== 'data' && (above(t, own) || above(own, t)));
  const settled = !!own && values.some(ofOwn);
  // `data` takes any value.
  const is = (t: string) =>
    t === 'data' || (typeof bare === 'string' ? readValue(bare, t).ok : isOf(bare, t));
  const named = by.filter((k) => !isTag(k) && (!settled || ofOwn(k.kind)) && is(k.kind)).map((k) => k.kind);
  const tags = by.filter((k) => isTag(k) && !k.types.some((t) => named.includes(t)));
  const carry = [...new Set(tags.flatMap((k) => k.types))].filter((t) => ofOwn(t) && is(t));
  const fit: Fit[] = named
    .filter((t) => ![...named, ...carry].some((b) => above(t, b)))
    .map((type) => ({ type, said: withArticle(type) }));
  if (!carry.length) return fit;
  const widest = carry.filter((t) => !carry.some((b) => above(b, t)));
  const reads = widest.length === 1 && (!own || typeof bare === 'number');
  const said = tags.filter((k) => k.types.some((t) => carry.includes(t))).map((k) => k.kind);
  return [...fit, { ...(reads ? { type: widest[0] } : {}), said: `what carries ${said.join(' or ')}` }];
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
  const fit = asThing && things.length ? [] : fitting(v, slot);
  const named = things.length > 0 && text !== undefined;
  if (named && !fit.length) return { is: 'name', text };
  if (fit.length === 1 && !named) return { is: 'value', ...(fit[0].type ? { type: fit[0].type } : {}) };
  if (fit.length)
    throw new PbError(
      'E_AMBIGUOUS',
      `${slot.written} takes one of its kinds, and {{${ref}}} holds ${cameSaid(v)}, which is ${[...fit.map((f) => f.said), ...(named ? [`the name of ${kindsSaid({ things })}`] : [])].join(' and ')}`,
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
  by?: readonly ValuesBy[];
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
  const fit = there ? fitting(v, kinds) : [];
  const named = things.length > 0 && text && v !== '' && !!kinds.named;
  if (fit.length === 1 && !named)
    return fit[0].type && (text || typeof v === 'number') ? convert(v, fit[0].type) : v;
  if (named && !fit.length) return v;
  const one = values.length === 1 && text && !things.length ? values[0] : undefined;
  const r = one ? readValue(v, one) : undefined;
  const several = r && !r.ok && r.why ? ` (${r.why})` : '';
  const noThing = text && v !== '' && things.length > 0 && !named;
  const came = there ? `${noThing ? 'the text ' : ''}${cameSaid(v)}` : 'nothing';
  throw new PbError(
    'E_INPUT',
    `${says} ${kindsSaid(kinds)}, and this is ${came}${several}${fit.length ? ', which is more than one of them' : ''}`,
    {
      possibleCause:
        (one && whyNot(v, one)?.possibleCause) ??
        (noThing
          ? `this may be because a text names no thing by itself: its type says which it is (the ${holdsSecret(v) ? '"…"' : cameSaid(v)} ${things[0]})`
          : 'this may be because the kind it says is not the kind of value meant'),
    },
  );
}
