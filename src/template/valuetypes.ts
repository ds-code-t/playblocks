// The data side's value types: `raw`, `mask` and `key`. A value type
// follows a value and says how to read it (`"{{x}}" raw`, `"secret" mask`, `{{order}} number`); value
// types convert outside the braces. The grammar's own types (number, integer, count, ...) live in the
// lexicon module (`convert`); these are the ones that need the data and template modules.
import { NamedElement } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { asMask, asRaw } from './tagged.ts';

/**
 * A key: the name after `as` (`for every Row as "order":`), a value of type `key`. `it` and `them`
 * pass over it (the grammar tags `key` as `metadata`), so a back reference never lands on a name.
 */
export class KeyName {
  readonly name: string;
  constructor(name: string) {
    const n = name.trim();
    if (!n || /[.[\]{}]/.test(n))
      throw new PbError('E_INPUT', `"${name}" is not a key: a key is a plain name`, {
        possibleCause: 'this may be because a name holds a dot, a bracket or braces, which a key cannot',
      });
    this.name = n;
  }
  toString(): string {
    return this.name;
  }
  toJSON(): string {
    return this.name;
  }
}

export const isKey = (v: unknown): v is KeyName => v instanceof KeyName;

/** The value type a value carries with it at run time (a key), or undefined for a plain value. */
export function carriedType(v: unknown): string | undefined {
  return v instanceof KeyName ? 'key' : undefined;
}

/** `key` as a value type: a plain name. */
export function asKey(v: unknown): KeyName {
  return v instanceof KeyName ? v : new KeyName(String(v ?? ''));
}

/** The value types handled here. */
const DATA_VALUE_TYPES = ['raw', 'mask', 'key'] as const;
type DataValueType = (typeof DATA_VALUE_TYPES)[number];

/** Whether a value type is one of these (any other is the lexicon's). */
export const isDataValueType = (type: string): type is DataValueType =>
  (DATA_VALUE_TYPES as readonly string[]).includes(type);

/**
 * Read a value as one of the data value types: `raw` wraps it so nothing inside ever resolves, `mask`
 * stores it under a key and gives the key's wrapper, `key` makes it a name. A named element is read
 * as its default value first, as every value type reads it.
 */
export function convertDataType(v: unknown, type: DataValueType): unknown {
  const x = v instanceof NamedElement ? v.value : v;
  if (type === 'raw') return asRaw(x);
  if (type === 'mask') return asMask(x);
  return asKey(x);
}
