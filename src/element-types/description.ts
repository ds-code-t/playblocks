// What the runner finds: a description of an element, as the grammar's reading of a thing binds
// it (`src/steps/bind.ts`), and its writer, which writes it back in the grammar's own words:
//   the 2nd "Save" Button
//   the last "View" Link in the "Orders" Table
//   the checked "Remember me" Checkbox
//   the Textbox near the "Email" Label        the Button containing "Sav"
// Nothing here reads text: a description in words is read by the grammar (`thingReader`).
import { adverbDef, namePattern } from '../lexicon/index.ts';

type Relation =
  | 'in'
  /** Belonging, as the type on its right defines it (its `of` part). */
  | 'of'
  | 'near'
  | 'after'
  | 'before'
  | 'above'
  | 'below'
  | 'left of'
  | 'right of'
  /** "the Section containing the "Total" Text": the element holds a match. */
  | 'contains';

/** Elements held by their identity: which of them a frame has, wherever it drew them since. */
export interface Held {
  in(frame: object): readonly unknown[];
}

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
   * The comparing adverb its name is compared by (`whose name loosely equals "save"`),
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
  /** How far off that number may be (`exactly 3 Rows within 1`). */
  within?: number;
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
  /** Another surface it says it is on, while a line is read: the phrase is led there before anything looks for it. */
  elsewhere?: readonly object[];
  /** Looked for all over the place its line started in (`in the Default Context`), outside its Main Area too. */
  everywhere?: boolean;
  /** "the Item of ...": the highest wrapper of the match that still holds only that match. */
  item?: boolean;
  /**
   * The elements themselves, found before: what a phrase before left as `it`, one kept under a name.
   * The rest of the description only says in a message which they are.
   */
  held?: Held;
  /**
   * What else is asked of each element, before the innermost of those one in another is taken: what the
   * evaluator reads of its words (`(the Text containing "Total") text`).
   */
  so?(n: object): boolean;
}

/**
 * A thing named in a message, as an outline names an element: its type and its name (`Button
 * "Save"`), its pick, its states and where it is. Never a line of the grammar: what a step says is
 * its reading's, written by the grammar.
 */
export function thingLabel(d: Description): string {
  if (d.item) return `item of ${thingLabel({ ...d, item: undefined })}`;
  if (d.group) return `parent of ${thingLabel({ ...d, group: (d.group - 1) as 0 | 1 })}`;
  const type = d.selector ? `@${d.selector}` : d.group === 0 ? 'Group' : (d.category ?? 'Element');
  let out = `${d.every ? 'every ' : ''}${type}`;
  if (d.text !== undefined)
    out += d.exact ? ` "${d.text}"` : ` ${d.match === 'regex' ? `/${d.text}/` : `~"${d.text}"`}`;
  if (d.ordinal !== undefined) out += ` #${d.ordinal < 0 ? `${-d.ordinal} from last` : d.ordinal}`;
  if (d.states.length) out += ` (${d.states.join(', ')})`;
  for (const c of d.context) out += `, ${c.rel} ${thingLabel(c.target)}`;
  if (d.everywhere) out += ', in Default Context';
  return out;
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
