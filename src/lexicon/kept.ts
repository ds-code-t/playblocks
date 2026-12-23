// What is kept as more than the text it is written as: a value read as a type (a date, an amount of
// money), which keeps its type, its original and its plain form, and an element kept under a name (the
// data module's). Where a text, a number or a true or false is wanted, one stands for that; everywhere
// else it is itself, with its parts by name (`{{due.month}}`, `{{row.label}}`).

/** What a kept value gives where nothing is known of kinds: a text, a number, true or false. */
const STANDS = Symbol('stands for');
/** Why nobody can tell what that is, where it is so. */
const UNTOLD = Symbol('untold');

export abstract class Kept {
  /** What it stands for where a value of no kind is wanted; undefined when it holds none. */
  abstract [STANDS](): unknown;
  [UNTOLD](): string | undefined {
    return undefined;
  }

  toString(): string {
    const v = this[STANDS]();
    return v === undefined || v === null ? '' : String(v);
  }
  /** In a service call's body, a file or a log it is what it stands for. */
  toJSON(): unknown {
    return this[STANDS]();
  }
}

/** What a value stands for where nothing is known of kinds: a kept one its text or value, any other itself. */
export const standsFor = (v: unknown): unknown => (v instanceof Kept ? v[STANDS]() : v);

/** Why nobody can tell what a value stands for, where that is so: asked for it, it stops the step. */
export const whyUntold = (v: unknown): string | undefined => (v instanceof Kept ? v[UNTOLD]() : undefined);
/** What a log or a reply says of a value: what it stands for, or why nobody can tell. */
export const toldFor = (v: unknown): unknown => whyUntold(v) ?? standsFor(v);

/** How a kept thing outside this module says what it stands for (a kept element, its value). */
export abstract class KeptThing extends Kept {
  /** Its value: what `{{order}}` gives; undefined when it has none. */
  protected abstract holds(): unknown;
  /** Why nobody can tell its value, where that is so. */
  protected abstract untold(): string | undefined;
  [STANDS](): unknown {
    return this.holds();
  }
  override [UNTOLD](): string | undefined {
    return this.untold();
  }
}

/** What a value was read as. */
export interface ReadAs {
  /** The value type. */
  type: string;
  /** The value exactly as it came in, never changed. */
  original: unknown;
  /** Its plain form, on the type's own scale: what it is compared, converted and added by. */
  plain: unknown;
}

/** The writing a value was read by: the type whose it is, and its named groups. */
export interface Matched {
  level: string;
  groups: Record<string, string | undefined>;
}

/** What a typed value is made of: what it was read as, by which writing, and how it is written. */
interface Facts extends ReadAs, Matched {
  text: string;
}
const facts = new WeakMap<TypedValue, Facts>();

/**
 * A value read as a value type: `type`, `original` and `plain`, and each of the type's members by its
 * name, worked out when it is read. A member with one of those three names is the one that is read.
 */
export class TypedValue extends Kept {
  declare readonly type: string;
  /** Shown to what walks a value: the text it came as. */
  declare readonly original: unknown;
  declare readonly plain: unknown;

  constructor(of: Facts, members: Record<string, () => unknown>) {
    super();
    facts.set(this, of);
    const own = { type: () => of.type, original: () => of.original, plain: () => of.plain };
    for (const [name, get] of Object.entries({ ...own, ...members }))
      Object.defineProperty(this, name, { get, enumerable: name === 'original', configurable: true });
  }

  [STANDS](): unknown {
    return facts.get(this)!.text;
  }
}

/** What a typed value is made of; undefined for any other value. */
export const readAsOf = (v: unknown): Facts | undefined =>
  v instanceof TypedValue ? facts.get(v) : undefined;

// Keys, values and lists are JavaScript's own, whose parts are their keys: what was read as JSON, YAML
// or XML is kept beside them, out of the way of every key.
const WRITTEN = Symbol('written as');

/** Say what keys, values and lists were read as: the type (`yaml`) and the text they came as. */
export function writtenBy<T extends object>(v: T, read: { type: string; original: unknown }): T {
  Object.defineProperty(v, WRITTEN, { value: read, enumerable: false, configurable: true, writable: true });
  return v;
}

/** What keys, values and lists were read as, when a step said so. */
export const writtenByOf = (v: unknown): { type: string; original: unknown } | undefined =>
  v !== null && typeof v === 'object' ? (v as { [WRITTEN]?: ReadAs })[WRITTEN] : undefined;

/** A copy of keys, values or a list, said to be read as the one it was made from was. */
export function writtenAlike<T>(copy: T, from: unknown): T {
  const read = writtenByOf(from);
  return read && copy !== null && typeof copy === 'object' ? writtenBy(copy as T & object, read) : copy;
}
