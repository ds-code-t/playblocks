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
/** The words that look inside a thing for another. */
const HOLDS = new Set(['contains', 'with']);

const placesOnly = (word: string): boolean =>
  !comparesValues(word) && !ORDERS_TOO.has(word) && !HOLDS.has(word);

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
      return placesOnly(c.word) || ((ORDERS_TOO.has(c.word) || HOLDS.has(c.word)) && isThing(c.object));
    default:
      return c.kind !== 'valued';
  }
}

/** The references of a line, as the evaluator reads it, that stand where a thing does. */
export function referencesToThings(line: {
  check?: { subject: Operand; claim: Claim; stood?: true };
  /** What an action is on, or a loop goes through; its own words are values where a line only reads them (`read`). */
  query?: Operand;
  to?: Operand;
  read?: boolean;
}): Value[] {
  const out: Value[] = [];
  const operand = (o: Operand | undefined, asThing: boolean): void => {
    if (o?.kind === 'value') {
      if (asThing && o.quote === 'template' && !o.vtype) out.push(o);
    } else if (o?.kind === 'list') for (const x of o.items) operand(x, asThing);
    else if (o?.kind === 'of') operand(o.inside, false);
    else if (o?.kind === 'sum') for (const x of [o.of, ...o.adds.map((a) => a.by)]) operand(x, false);
    else if (o?.kind === 'found') {
      operand(o.inside, false);
      if (o.that) said(o.that, false);
    } else if (o?.kind === 'thing') {
      for (const f of o.filters) said(f, true);
      if (o.test) said(o.test, false);
    }
  };
  const said = (c: Claim | Filter, described: boolean): void => {
    if (c.kind === 'all' || c.kind === 'any') for (const x of c.items) said(x, described);
    else if (c.kind === 'same') operand(c.object, true);
    else if (c.kind === 'couple') {
      operand(c.object, placesThing(c.word, described));
      operand(c.and, placesThing(c.word, described));
    }
  };
  if (line.check) {
    operand(line.check.subject, line.check.stood || asksThing(line.check.claim));
    said(line.check.claim, false);
  }
  operand(line.query, !line.read);
  operand(line.to, true);
  return out;
}
