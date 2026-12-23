// A setting's value given by a reference (`waitTime: '{{shop.slowWait}}'`): filled once, when the
// block that sets it starts, with the reach of a step there, and read as the kind of value its row
// takes, as a step's value is. What it gives is checked then, and a block whose setting cannot be
// filled does not start.
import { AsyncDefinitionNeeded } from '../data/index.ts';
import { isNotComparable, plainOf } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { apart, forUse, hasReference, maskText, resolve, takeHoles } from '../template/index.ts';
import { checkValue, fits, holdsReference, isOne, type Kind } from './kinds.ts';

/** A value with its references filled, and the text each piece of it was given by, under its path. */
interface Filled {
  value: unknown;
  /** `level.steps` was given by `{{shop.level}}`. */
  by: Record<string, string>;
}

/** A setting of several forms: its written words first, then what is stricter than any text. */
const STRICT = ['choice', 'number', 'boolean', 'any', 'text'];

/** What a reference gave, as the kind reads it; none, with why where the reader says it, when it is not one of it. */
function readAs(k: Kind, given: unknown): { value: unknown } | { why?: string } {
  if (k.forms) {
    let why: string | undefined;
    for (const f of [...k.forms].sort((a, b) => STRICT.indexOf(a.kind) - STRICT.indexOf(b.kind))) {
      const got = readAs(f, given);
      if ('value' in got) return got;
      why ??= got.why;
    }
    return { why };
  }
  if (k.kind === 'any') return { value: given };
  if (given === null || typeof given === 'object' || !isOne(k)) return {};
  const said = String(given);
  let v: unknown = said;
  if (k.kind === 'choice') v = said.trim();
  if (k.kind === 'boolean') v = said.trim() === 'true' ? true : said.trim() === 'false' ? false : said;
  if (k.kind === 'number')
    try {
      v = plainOf(given, k.reads ?? 'number');
    } catch (e) {
      if (!isNotComparable(e)) throw e;
      return { why: (e as PbError).possibleCause };
    }
  return fits(k, v) ? { value: v } : {};
}

/** What was given for a value of a kind, read as it; `written` is how it stands, for the failure of one that is not of it. */
export function valueFrom(k: Kind, given: unknown, name: string, where: string, written: string): unknown {
  const got = readAs(k, given);
  if ('value' in got) return got.value;
  const said = maskText(JSON.stringify(given) ?? 'nothing');
  throw new PbError(
    'E_INPUT',
    `setting "${name}" in ${where} is ${k.says}; ${hasReference(written) ? `${written} gave ${said}` : `it is given ${said}`}`,
    got.why ? { possibleCause: got.why } : {},
  );
}

/**
 * Fill the references in a value of a kind. `name` and `where` say which setting it is and on what
 * block, for what a failure says; `cwd` is the project whose files they read (this process's, unless
 * it is another's).
 */
export function fillValue(k: Kind, value: unknown, name: string, where: string, cwd?: string): Filled {
  const by: Record<string, string> = {};
  const from = (text: string, path: string): unknown => {
    let v: unknown;
    let holes: string[];
    try {
      [v, holes] = apart(() => [resolve(text, { cwd }), takeHoles()]);
    } catch (e) {
      if (!(e instanceof PbError) || e instanceof AsyncDefinitionNeeded) throw e;
      throw new PbError(e.code, `setting "${path}" in ${where}: ${e.message}`, {
        possibleCause: e.possibleCause,
        candidates: e.candidates,
      });
    }
    if (holes.length)
      throw new PbError('E_TEMPLATE', `setting "${path}" in ${where}: ${holes.join(' and ')} finds nothing`, {
        possibleCause:
          'the value may be saved only later: a setting is filled once, when the block that sets it starts',
      });
    return forUse(v);
  };
  /** Whatever a value of a shape of its own holds, each text filled where it stands. */
  const deep = (v: unknown, path: string, used: string[]): unknown => {
    if (Array.isArray(v)) return v.map((x) => deep(x, path, used));
    if (v && typeof v === 'object')
      return Object.fromEntries(Object.entries(v).map(([j, x]) => [j, deep(x, `${path}.${j}`, used)]));
    if (typeof v !== 'string' || !holdsReference(v)) return v;
    used.push(v);
    return from(v, path);
  };
  const fill = (kind: Kind, v: unknown, path: string): unknown => {
    if (kind.asWritten || !holdsReference(v)) return v;
    if (typeof v === 'string' && isOne(kind)) {
      const value = valueFrom(kind, from(v, path), path, where, v);
      by[path] = v;
      // A word alone is the part of its map it stands for.
      if (kind.word) by[`${path}.${kind.word}`] = v;
      return value;
    }
    if (kind.kind === 'any' || typeof v === 'string') {
      const used: string[] = [];
      const out = deep(v, path, used);
      by[path] = [...new Set(used)].join(', ');
      return out;
    }
    if (kind.kind === 'either') return fill(kind.forms!.find((f) => fits(f, v))!, v, path);
    if (Array.isArray(v)) {
      const items = v.map((x) => fill(kind.of!, x, path));
      by[path] = v.filter(holdsReference).join(', ');
      return items;
    }
    if (kind.kind === 'layers') return fill(kind.of!, v, path);
    return Object.fromEntries(
      Object.entries(v as object).map(([j, x]) => {
        const inner = kind.kind === 'parts' ? kind.parts![j] : kind.of;
        return [j, inner ? fill(inner, x, `${path}.${j}`) : deep(x, `${path}.${j}`, [])];
      }),
    );
  };
  const filled = fill(k, value, name);
  checkValue(k, filled, name, where, { filled: true });
  return { value: filled, by };
}
