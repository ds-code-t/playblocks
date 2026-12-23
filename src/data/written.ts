// A value that leaves the process (the run's store, another machine, a large value's file, a step kept
// for the run) and comes back as what it was. What is kept as more than its text is written with its
// type: `{ "$type": "date", "$original": "12/10/2026", "$plain": 20432 }`, its plain form with it, so
// another locale never changes what it means. A data file types a value the same way, with no plain
// form: `{ "$type": "number", "$original": "{{order.total}}" }`.
import { randomUUID } from 'node:crypto';
import { Kept, keptAs, readAsOf, writtenAlike, writtenByOf } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { type ElementKey, NamedElement, thingKept } from './element.ts';

/** A value written with its type. A type with a capital is an element's. */
export interface WrittenValue {
  $type: string;
  $original: unknown;
  $plain?: unknown;
  /** An element's parts, by name: what each was when it was kept. */
  $parts?: Record<string, unknown>;
  /** What an element is found again by, as the process that wrote it knows it (`keysOf`). */
  $held?: string;
}

const PARTS = new Set(['$type', '$original', '$plain', '$parts', '$held']);

/**
 * What the elements written here are found again by, each kept for as long as where it is (its page), so that
 * one read back there is itself, in the next test too where two share a page. Another worker has its parts alone.
 */
const keysOf = new WeakMap<object, Set<ElementKey>>();
const keyNamed = new Map<string, WeakRef<ElementKey>>();
const nameOfKey = new WeakMap<ElementKey, string>();
const forgotten = new FinalizationRegistry<string>((name) => keyNamed.delete(name));
function keyWritten(key: ElementKey): string {
  let name = nameOfKey.get(key);
  if (name) return name;
  name = randomUUID();
  nameOfKey.set(key, name);
  keyNamed.set(name, new WeakRef(key));
  forgotten.register(key, name);
  const there = keysOf.get(key.where) ?? new Set();
  keysOf.set(key.where, there.add(key));
  return name;
}

/** The value type of a pattern, whose plain form is its flags. */
const PATTERN = 'regex';

/** Whether plain data is a value written with its type: those keys and no other. */
export function isWrittenValue(v: unknown): v is WrittenValue {
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return false;
  if (typeof (v as WrittenValue).$type !== 'string' || !('$original' in v)) return false;
  return Object.keys(v).every((k) => PARTS.has(k));
}

const isPlain = (v: object): boolean =>
  Array.isArray(v) || [Object.prototype, null].includes(Object.getPrototypeOf(v));

/** Stop a save of what holds itself: a live object (a page, a response), or data that points back into itself. */
export function refuseRing(name: string, value: unknown): void {
  const above = new Set<object>();
  const done = new Set<object>();
  const visit = (v: unknown, path: string): void => {
    if (v === null || typeof v !== 'object' || done.has(v) || v instanceof Kept || ArrayBuffer.isView(v))
      return;
    if (above.has(v))
      throw new PbError('E_INPUT', `"${name}" cannot be kept: ${path} holds the value it is in`, {
        possibleCause:
          'this may be because it is a live object (a page, a locator, a response), not data: what is read of it can be saved',
      });
    above.add(v);
    for (const [k, x] of Object.entries(v)) visit(x, `${path}.${k}`);
    above.delete(v);
    done.add(v);
  };
  visit(value, name);
}

/** Whether a value is, or holds somewhere, one that `is` says is it. */
function holds(v: unknown, is: (v: object) => boolean, seen = new Set<object>()): boolean {
  if (v === null || typeof v !== 'object' || seen.has(v)) return false;
  if (is(v)) return true;
  if (!isPlain(v)) return false;
  seen.add(v);
  return Object.values(v).some((x) => holds(x, is, seen));
}

/** Whether a value holds an element kept, which is found again only in the process that found it. */
export const holdsElement = (v: unknown): boolean => holds(v, (x) => x instanceof NamedElement);

const isMore = (v: object): boolean => v instanceof Kept || !!writtenByOf(v);
/** A pattern is JavaScript's own, and JSON has no way of writing it. */
const isSaidMore = (v: object): boolean => isMore(v) || v instanceof RegExp;

/**
 * What a value was read as, or found as, and how it came: the type and the original its record says
 * beside it. Undefined for a value nothing says that of.
 */
export function cameAs(v: unknown): { type: string; original: unknown } | undefined {
  if (v instanceof RegExp) return { type: PATTERN, original: String(v) };
  const said = v instanceof NamedElement ? v : (readAsOf(v) ?? writtenByOf(v));
  return said && { type: said.type, original: said.original };
}

/** A value's parts each made anew, what the value was read as kept with them. */
function each(v: object, make: (x: unknown) => unknown): unknown {
  if (Array.isArray(v)) return writtenAlike(v.map(make), v);
  return writtenAlike(Object.fromEntries(Object.entries(v).map(([k, x]) => [k, make(x)])), v);
}

/**
 * A copy of a value, so that changing it never changes the one it was made from. What is kept as more than its
 * text never changes, and stays itself, as a function in it does and a live object.
 */
export function copyKept<T>(v: T): T {
  if (v === null || typeof v !== 'object' || v instanceof Kept) return v;
  if (holds(v, isMore)) return each(v, copyKept) as T;
  try {
    return structuredClone(v);
  } catch {
    return isPlain(v) ? (each(v, copyKept) as T) : v;
  }
}

/** Whether a plain form is the same once it has been written as JSON and read. */
const survives = (v: unknown): boolean => {
  try {
    const text = JSON.stringify(v);
    return text !== undefined && JSON.stringify(JSON.parse(text)) === text && !(v instanceof Date);
  } catch {
    return false;
  }
};

/** A value as it is written where it leaves the process: plain data, the same value where it is nothing more. */
export function writeKept(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof NamedElement) {
    const { type, description, value, key, parts } = thingKept(v);
    const held = writeKept(parts()) as Record<string, unknown>;
    return {
      $type: type,
      $original: description,
      $plain: writeKept(value),
      $parts: held,
      ...(key ? { $held: keyWritten(key) } : {}),
    } satisfies WrittenValue;
  }
  if (v instanceof RegExp)
    return { $type: PATTERN, $original: v.source, $plain: v.flags } satisfies WrittenValue;
  const typed = readAsOf(v);
  if (typed)
    return {
      $type: typed.type,
      $original: typed.original,
      ...(survives(typed.plain) ? { $plain: typed.plain } : {}),
    } satisfies WrittenValue;
  if (!holds(v, isSaidMore)) return v;
  const read = writtenByOf(v);
  const plain = Array.isArray(v)
    ? v.map(writeKept)
    : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, writeKept(x)]));
  return typeof read?.original === 'string'
    ? ({ $type: read.type, $original: read.original, $plain: plain } satisfies WrittenValue)
    : plain;
}

/** The value a written one stands for; plain data as it is. */
export function readKept(v: unknown): unknown {
  if (v === null || typeof v !== 'object') return v;
  if (!holds(v, isWrittenValue)) return v;
  if (!isWrittenValue(v)) return each(v, readKept);
  const { $type: type, $original: original, $plain: plain, $parts: parts, $held: held } = v;
  if (/^[A-Z]/.test(type))
    return new NamedElement({
      type,
      description: String(original),
      value: readKept(plain),
      parts: Object.fromEntries(Object.entries(parts ?? {}).map(([k, x]) => [k, () => readKept(x)])),
      key: held === undefined ? undefined : keyNamed.get(held)?.deref(),
    });
  if (type === PATTERN && typeof plain === 'string') return new RegExp(String(original), plain);
  // One with no plain form is read again where it is used: a data file's, or one JSON cannot write.
  return plain === undefined ? v : keptAs({ type, original, plain: readKept(plain) });
}

export const toJson = (v: unknown): string | undefined => JSON.stringify(writeKept(v));
export const fromJson = (text: string): unknown => readKept(JSON.parse(text));
