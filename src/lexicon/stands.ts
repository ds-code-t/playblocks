// Where a reference that names an element ({{order}}, a loop's member) stands for the element itself,
// and where for the value it gives. The element: what a place word puts something by (`in {{order}}`,
// `below {{order}}`), and what a claim only a thing answers is made of (`{{order}} is visible`, `is a
// Row`, `is in the "Open" Table`). Everywhere else its value, as any reference gives. One answer for the
// evaluator and for the runner, which asks what elements a line is on before it runs.
import { comparesValues } from './compare.ts';
import { asksTruth } from './data.ts';
import type { Claim, Filter, Operand, Value } from './tree.ts';

/** A value type is written in lowercase, an element type with a capital (a rule of the grammar). */
export const isKindOfValue = (type: string): boolean => /^[a-z]/.test(type);

/** A state a value has too, asked of what is read where a type word reads the thing. */
export const ofValues = (state: string): boolean =>
  state === 'empty' || state === 'blank' || asksTruth(state);

/** The place words that also put values in an order (dates, times). */
const ORDERS_TOO = new Set(['before', 'after', 'between']);
/** Whether a word looks inside a thing for another, or in its words for a value. */
export const looksInside = (word: string): boolean => word === 'contains' || word === 'with';

const placesOnly = (word: string): boolean =>
  !comparesValues(word) && !ORDERS_TOO.has(word) && !looksInside(word);

/**
 * Whether a word says where a thing is to what follows it. `before`, `after` and `between` do in a
 * description (`the Button after {{order}}`); a check of them compares what its two sides hold.
 */
export const placesThing = (word: string, described: boolean): boolean =>
  placesOnly(word) || (described && ORDERS_TOO.has(word));

const isThing = (o: Operand): boolean =>
  (o.kind === 'thing' && !o.vtype) || (o.kind === 'list' && o.items.some(isThing));

/** Whether a claim is made of a thing itself, not of a value: its place, a state only elements have, what it is, a thing in it. */
export function asksThing(c: Claim): boolean {
  switch (c.kind) {
    case 'all':
    case 'any':
      return c.items.some(asksThing);
    case 'state':
      return !ofValues(c.state);
    case 'type':
      return !isKindOfValue(c.type);
    case 'couple':
      return placesOnly(c.word) || ((ORDERS_TOO.has(c.word) || looksInside(c.word)) && isThing(c.object));
    default:
      return c.kind !== 'valued';
  }
}

/** Whether a claim is that something is inside its thing, and what of it a reference says. */
const heldInside = (c: Claim | Filter): Operand[] =>
  c.kind === 'all' || c.kind === 'any'
    ? (c.items as (Claim | Filter)[]).flatMap(heldInside)
    : c.kind === 'couple' && looksInside(c.word)
      ? c.object.kind === 'list'
        ? c.object.items
        : [c.object]
      : [];

/**
 * The references of a line, as the evaluator reads it, that stand where a thing does. What a thing contains
 * is a thing where the reference names one (`names`), and then so is what contains it.
 */
export function referencesToThings(line: {
  check?: { subject: Operand; claim: Claim; stood?: true };
  /** What an action is on, or a loop goes through; its own words are values where a line only reads them (`read`). */
  query?: Operand;
  to?: Operand;
  read?: boolean;
  names: (v: Value) => boolean;
}): Value[] {
  const out: Value[] = [];
  const bare = (o: Operand): o is Value => o.kind === 'value' && o.quote === 'template' && !o.vtype;
  const named = (o: Operand): boolean => bare(o) && line.names(o);
  const operand = (o: Operand | undefined, asThing: boolean): void => {
    if (o?.kind === 'value') {
      if (asThing && bare(o)) out.push(o);
    } else if (o?.kind === 'list') for (const x of o.items) operand(x, asThing);
    else if (o?.kind === 'of') operand(o.inside, false);
    else if (o?.kind === 'sum') for (const x of [o.of, ...o.adds.map((a) => a.by)]) operand(x, false);
    else if (o?.kind === 'found') {
      operand(o.inside, false);
      if (o.that) said(o.that, false, false);
    } else if (o?.kind === 'thing') {
      for (const f of o.filters) said(f, true, true);
      if (o.test) said(o.test, false, true);
    }
  };
  /** `ofThing`: what it is said of is a thing, and no value. */
  const said = (c: Claim | Filter, described: boolean, ofThing: boolean): void => {
    if (c.kind === 'all' || c.kind === 'any') for (const x of c.items) said(x, described, ofThing);
    else if (c.kind === 'same') operand(c.object, true);
    else if (c.kind === 'couple') {
      const places = placesThing(c.word, described);
      // What a thing contains is a value where the reference names none.
      if (ofThing && looksInside(c.word)) for (const x of heldInside(c)) operand(x, named(x));
      else operand(c.object, places);
      operand(c.and, places);
    }
  };
  if (line.check) {
    const { subject, claim, stood } = line.check;
    // Of how things stood, what is read off a name is read off the thing it names.
    const whose = (o: Operand): Operand =>
      o.kind === 'list'
        ? { ...o, items: o.items.map(whose) }
        : o.kind === 'value'
          ? { ...o, vtype: undefined, via: undefined }
          : o;
    const ofThing = stood || isThing(subject) || subject.kind === 'it' || named(subject);
    operand(
      stood ? whose(subject) : subject,
      stood || asksThing(claim) || (named(subject) && heldInside(claim).some(named)),
    );
    said(claim, false, ofThing);
  }
  operand(line.query, !line.read);
  operand(line.to, true);
  return out;
}
