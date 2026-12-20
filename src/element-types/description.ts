// What the runner finds: a description of an element, as the grammar's reading of a thing binds
// it (`src/steps/bind.ts`), and its writer, which writes it back in the grammar's own words:
//   the 2nd "Save" Button
//   the last "View" Link in the "Orders" Table
//   the checked "Remember me" Checkbox
//   the Textbox near the "Email" Label        the Button containing "Sav"
// Nothing here reads text: a description in words is read by the grammar (`thingReader`).
import { isReference } from '../template/index.ts';
import { adverbDef, namePattern } from '../lexicon/index.ts';
import { categoryWord } from './categories.ts';

type Relation =
  | 'in'
  | 'near'
  | 'after'
  | 'before'
  | 'above'
  | 'below'
  | 'left of'
  | 'right of'
  /** "the Section containing the "Total" Text": the element holds a match. */
  | 'contains';

export interface Description {
  /** The element type (for example "Button"); undefined means any element (`Element`). */
  category?: string;
  /**
   * The type name is unknown and goes through the explicit fallback definition `Custom *`: logged,
   * outlined, never silent.
   */
  custom?: boolean;
  /** Visible text or accessible name. */
  text?: string;
  /** Exact text match (default) or contains ("containing"). */
  exact: boolean;
  /** Other text matches, by the comparing word (`starts with`, `ends with`), or a written pattern matching the whole name. */
  match?: 'starts with' | 'ends with' | 'regex';
  /**
   * The text is the identifier (what the type is found by) even though it is not the exact name:
   * `with the identifier containing "Case"`. Without this, text that is not
   * exact on a type that holds a value is compared with what the element holds.
   */
  byName?: boolean;
  /** Case-sensitive (otherwise any case). */
  caseSensitive?: boolean;
  /**
   * The comparing adverb its name is compared by (`with an identifier that loosely equals "save"`),
   * as the lexicon defines it; the default when none is written.
   */
  adverb?: string;
  /** A named selector (@key) standing for the whole element. */
  selector?: string;
  /** "every": each match. */
  every?: boolean;
  /**
   * How many: "any" (at least one; an action uses
   * one if there is one), "no" (none), or exactly a number.
   */
  quantity?: 'any' | 'no' | number;
  /** Written as a plural ("the Buttons"): more than one, as in plain English. */
  plural?: boolean;
  /** 1-based; -1 is last. */
  ordinal?: number;
  states: string[];
  /**
   * Context written right after the element: it filters only this
   * element. "between A and B" is kept as after A (marked between) and before B.
   */
  context: { rel: Relation; target: Description; between?: boolean }[];
  /**
   * A Group: the matches that share their closest container. 0 the Group, 1 the Parent of the
   * Group, 2 the Parent of that. Never found on its own: only as a context ("every Row in the 2nd
   * Group").
   */
  group?: 0 | 1 | 2;
  /** "the Item of ...": the highest wrapper of the match that still holds only that match. */
  item?: boolean;
  /** "the Parent of the Section" (1), or of its Parent (2): the container that takes in another. */
  parentLevel?: 1 | 2;
}

const ORD_TEXT = (n: number) =>
  n === -1
    ? 'last'
    : `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/** Quote text for a sentence: double quotes, with inner quotes and backslashes escaped. */
export const quote = (s: string): string => `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

/**
 * The type's word as the quantity reads: no Buttons, exactly 3 Buttons; any Button, every Button,
 * exactly 1 Button; a plain plural stays a plural.
 */
function typeWord(d: Description): string {
  const name = d.category ?? 'Element';
  const w = categoryWord(name);
  if (!w) return name;
  const many = d.every
    ? false
    : d.quantity === 'no'
      ? true
      : typeof d.quantity === 'number'
        ? d.quantity !== 1
        : d.quantity === 'any'
          ? false
          : !!d.plural;
  if (many === w.plural) return name;
  const word = many ? w.pluralWord : w.singular;
  // Each word starts with a capital, as a type is spelt.
  return word
    .split(' ')
    .map((x) => x[0].toUpperCase() + x.slice(1))
    .join(' ');
}

/** Write a description in the grammar's words: what the grammar reads back as the same description. */
export function formatDescription(d: Description): string {
  if (d.item) return `the Item of ${formatDescription({ ...d, item: undefined })}`;
  if (d.parentLevel)
    return `the Parent of ${formatDescription({ ...d, parentLevel: d.parentLevel === 2 ? 1 : undefined })}`;
  if (d.group) return `the Parent of ${formatDescription({ ...d, group: (d.group - 1) as 0 | 1 })}`;
  // A stored thing alone is its reference.
  if (
    d.text !== undefined &&
    d.text === d.text.trim() &&
    isReference(d.text) &&
    !d.category &&
    d.group === undefined &&
    !d.states.length &&
    !d.context.length &&
    d.ordinal === undefined &&
    !d.every &&
    d.quantity === undefined
  )
    return d.text;
  const lead = d.every
    ? 'every'
    : d.quantity === 'any' || d.quantity === 'no'
      ? d.quantity
      : typeof d.quantity === 'number'
        ? `exactly ${d.quantity}`
        : 'the';
  if (d.selector) return `${lead} @${d.selector}`;
  const parts = [lead];
  if (d.ordinal !== undefined) parts.push(ORD_TEXT(d.ordinal));
  // A state stands in front of the type; one that is denied stands after it.
  parts.push(...d.states.filter((x) => !x.startsWith('not ')));
  // A pattern goes in front of the type: `the /^Case/ Field`.
  const pattern = d.text !== undefined && !d.exact && d.match === 'regex';
  if (pattern) parts.push(`/${d.text}/`);
  if (d.text !== undefined && d.exact) parts.push(quote(d.text));
  parts.push(d.group === 0 ? 'Group' : typeWord(d));
  if (d.text !== undefined && !d.exact && !pattern) {
    const word =
      d.match === 'starts with' ? 'starting with' : d.match === 'ends with' ? 'ending with' : 'containing';
    parts.push(word, quote(d.text));
  }
  for (const x of d.states.filter((s) => s.startsWith('not ')))
    parts.push(d.plural || typeof d.quantity === 'number' || d.quantity === 'no' ? 'that are' : 'that is', x);
  d.context.forEach((c, k) => {
    const next = d.context[k + 1];
    if (c.between && next?.rel === 'before')
      parts.push('between', formatDescription(c.target), 'and', formatDescription(next.target));
    else if (c.rel === 'contains') parts.push('containing', formatDescription(c.target));
    else if (!(k && d.context[k - 1].between && c.rel === 'before'))
      parts.push(c.rel, formatDescription(c.target));
  });
  return parts.join(' ');
}

/** The comparing word a description's name is matched by: its own, else `equals` when exact, `contains` when not. */
export function nameWord(d: Pick<Description, 'match' | 'exact'>): string {
  return d.match === 'starts with' || d.match === 'ends with' ? d.match : d.exact ? 'equals' : 'contains';
}

/**
 * A pattern for a description's name as a browser reports it, by its comparing word and adverb; a
 * written pattern matches the whole name, in any case when the adverb counts none.
 */
export function namePatternOf(d: Pick<Description, 'match' | 'exact' | 'adverb'>, text: string): RegExp {
  if (d.match === 'regex')
    return new RegExp(`^(?:${text})$`, adverbDef(d.adverb).sees?.case === 'any' ? 'i' : '');
  return namePattern(text, d.adverb, nameWord(d));
}
