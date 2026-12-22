// What a setting's value can be, described once. A row of the settings table (table.ts) gives its
// value as one of these kinds; the settings type, the default, the check, how a block's value joins
// the one above, the environment's reading of a variable and the panel's field are all read from it.
import { PbError } from '../registry/index.ts';
import { hasReference } from '../template/index.ts';

/** A value given by a reference, as a block writes it: `'{{slow}}'` where a number stands. */
export type Ref = `{{${string}}}`;

/**
 * How a block's value joins the one above it: `replace` (the block's value stands alone), `parts`
 * (part by part, the rest inherited), `named` (entries added or replaced by name, 'off' switches one
 * off), `layers` (each block adds one layer to the list, outermost first).
 */
type Join = 'replace' | 'parts' | 'named' | 'layers';

/** What the settings panel draws for a value: a field's kind, or its choices. */
export type Field = 'text' | 'number' | 'decimal' | 'boolean' | readonly string[];

/** What every kind may say about itself, on a row or on a part of one. */
interface Facts<T> {
  /** The panel's label for it. */
  label?: string;
  /** A part that explains itself in the registry of definitions: what it does and how it is written. */
  about?: string;
  example?: string;
  /** Its value when nothing sets it; none: unset. */
  default?: T;
  /** How it reads in a message that refuses a value ("a number of ms"); each kind has its own. */
  says?: string;
  /** Replace the inherited value whole, where the kind would join it part by part or by name. */
  whole?: true;
  /** A part that must be given whenever its map is. */
  required?: true;
  /** A further check of a value of the right kind: it throws what is wrong. */
  check?: (v: never, name: string, where: string) => void;
  /** A part read at another time than its setting is (the row's `when`). */
  when?: When;
  /**
   * What is in it stays as it is written: a definition, or a line that fills its own references when
   * it runs. A reference anywhere else in a setting is filled when the setting's block starts.
   */
  asWritten?: true;
}

/** When a setting is read; none given: each time it is needed. What each means is in the table. */
export type When = 'needed' | 'start' | 'end' | 'block' | 'reading' | 'run' | 'workbench';

/**
 * One kind of value. `T` is the value in force and `P` the value as a block writes it (a part of
 * the whole: a map's parts are each optional there). Neither exists at run time.
 */
export interface Kind<T = unknown, P = T> extends Facts<T> {
  kind: 'number' | 'text' | 'boolean' | 'choice' | 'parts' | 'named' | 'list' | 'either' | 'layers' | 'any';
  says: string;
  join: Join;
  /** number: only whole numbers; at least `min`; above `above`; below `below`; drawn as a decimal field. */
  wholeNumber?: true;
  min?: number;
  above?: number;
  below?: number;
  decimal?: true;
  /** number: the kind of value a reference's text is read as; none: a number (`10 seconds` is a duration). */
  reads?: 'duration';
  /** text: what it must match; `filled`: never empty. */
  match?: RegExp;
  filled?: true;
  /** choice: the values it takes. */
  choices?: readonly string[];
  /** parts: each named part; `open`: other keys pass unchecked; `env`: each part has a variable of its own. */
  parts?: Record<string, Kind>;
  open?: true;
  env?: true;
  /** named, list, layers: the kind of each entry. named: whether 'off' switches an entry off. */
  of?: Kind;
  off?: true;
  /** named: the entries PlayBlocks ships, each with its label, for the panel. */
  shipped?: Record<string, string>;
  /** either: the forms it takes. */
  forms?: Kind[];
  /** either, a word or a map of parts: the part a word alone stands for (`'dense'` is `{ density: 'dense' }`). */
  word?: string;
  readonly valueType?: T;
  readonly patchType?: P;
}

type Opts<T, More = unknown> = Facts<T> & More;
type Given<O> = Pick<O, Extract<keyof O, 'default' | 'required'>>;
type Has<K> = K extends { default: {} | null } | { required: true } ? true : false;

/** The value a kind holds in force, and as a block writes it. */
export type ValueOf<K> = K extends Kind<infer T, unknown> ? T : never;
export type PatchOf<K> = K extends Kind<unknown, infer P> ? P : never;

type PartsValue<P> = { -readonly [K in keyof P as Has<P[K]> extends true ? K : never]: ValueOf<P[K]> } & {
  -readonly [K in keyof P as Has<P[K]> extends true ? never : K]?: ValueOf<P[K]>;
};
type PartsPatch<P> = { -readonly [K in keyof P]?: PatchOf<P[K]> };
type Flat<T> = T extends infer U ? { [K in keyof U]: U[K] } : never;

const orList = (xs: readonly string[]): string =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}`;

function make<T, P, O extends Facts<unknown>>(k: Omit<Kind<T, P>, 'join'>, o: O | undefined, join: Join) {
  const out = { ...k, ...(o ?? {}), join: o?.whole ? 'replace' : join } as Kind<T, P>;
  if (o?.says === undefined) out.says = k.says;
  return out as Kind<T, P> & Given<O>;
}

/** A number: of ms, whole, within bounds. */
export function num<
  O extends Opts<number, Pick<Kind, 'wholeNumber' | 'min' | 'above' | 'below' | 'decimal'>>,
>(o?: O) {
  const says =
    o?.above !== undefined && o.below !== undefined
      ? `a number between ${o.above} and ${o.below}`
      : o?.wholeNumber
        ? `a whole number${o.min !== undefined ? ` of ${o.min} or more` : ''}`
        : `a number${o?.min !== undefined ? ` of ${o.min} or more` : ''}`;
  return make<number, number | Ref, O>({ kind: 'number', says }, o, 'replace');
}

/** A number of milliseconds, 0 or more; a reference may give it in words (`10 seconds`). */
export function ms<O extends Opts<number, Pick<Kind, 'above'>>>(o?: O) {
  const own = { ...(o?.above === undefined ? { min: 0 } : {}), says: 'a number of ms', reads: 'duration' };
  return num({ ...own, ...o } as unknown as O);
}

/** Text. */
export function text<O extends Opts<string, Pick<Kind, 'match' | 'filled'>>>(o?: O) {
  return make<string, string, O>({ kind: 'text', says: 'text' }, o, 'replace');
}

/** True or false. */
export function flag<O extends Opts<boolean>>(o?: O) {
  return make<boolean, boolean | Ref, O>({ kind: 'boolean', says: 'true or false' }, o, 'replace');
}

/** One of a few written values. */
export function choice<const C extends string, O extends Opts<NoInfer<C>> = Opts<C>>(
  choices: readonly C[],
  o?: O,
) {
  return make<C, C | Ref, O>({ kind: 'choice', choices, says: orList(choices) }, o, 'replace');
}

/** A map with named parts, joined part by part. */
export function parts<
  const R extends Record<string, Kind>,
  O extends Opts<unknown, Pick<Kind, 'open' | 'env'>>,
>(p: R, o?: O) {
  type T = O extends { open: true } ? Flat<PartsValue<R>> & Record<string, unknown> : Flat<PartsValue<R>>;
  type P = O extends { open: true } ? PartsPatch<R> & Record<string, unknown> : PartsPatch<R>;
  const dflt = Object.fromEntries(
    Object.entries(p)
      .map(([k, part]) => [k, defaultOf(part)] as const)
      .filter(([, v]) => v !== undefined),
  );
  return make<T, P, { default: T }>(
    { kind: 'parts', parts: p, says: `{ ${Object.keys(p).join(', ')} }` },
    { ...(o as object), default: (o?.default ?? dflt) as T },
    'parts',
  );
}

/** A map of named entries, joined by name; with `off`, the word 'off' switches an entry off. */
export function named<K extends Kind, const O extends Opts<unknown, Pick<Kind, 'off' | 'shipped'>> = object>(
  of: K,
  o?: O,
) {
  type E<V> = O extends { off: true } ? V | 'off' : V;
  type T = Record<string, E<ValueOf<K>>>;
  return make<T, Record<string, E<PatchOf<K>>>, { default: T }>(
    { kind: 'named', of, says: `{ <name>: ${of.says}${o?.off ? ' | off' : ''} }` },
    { ...(o as object), default: (o?.default ?? {}) as T },
    'named',
  );
}

/** A list, replaced whole. */
export function list<K extends Kind, O extends Opts<unknown>>(of: K, o?: O) {
  return make<ValueOf<K>[], PatchOf<K>[], O>(
    { kind: 'list', of, says: `a list of ${of.says}` },
    o,
    'replace',
  );
}

/** Layers: a block writes one; in force is the list of every block's, outermost first. */
export function layers<K extends Kind>(of: K, o?: Opts<never>) {
  return make<ValueOf<K>[], ValueOf<K> | ValueOf<K>[], { default: ValueOf<K>[] }>(
    { kind: 'layers', of, says: of.says },
    { ...(o as object), default: [] },
    'layers',
  );
}

/** One of several forms (a word, or a map with parts). */
export function either<const F extends readonly Kind[], O extends Opts<unknown, Pick<Kind, 'word'>>>(
  forms: F,
  o?: O,
) {
  const join = forms.find((f) => f.kind === 'parts')?.join ?? 'replace';
  return make<ValueOf<F[number]>, PatchOf<F[number]>, O>(
    { kind: 'either', forms: [...forms], says: forms.map((f) => f.says).join(', or ') },
    o,
    join,
  );
}

/** A value only its own check knows (given as `check`), replaced whole. */
export function any<T, P = T>(says: string) {
  return <O extends Opts<T>>(o?: O) => make<T, P, O>({ kind: 'any', says }, o, 'replace');
}

/** The same kind with its type stated by the module that owns the value's shape. */
export function shaped<T, P = T>() {
  return <K extends Kind>(k: K) => k as unknown as Kind<T, P> & Given<K>;
}

/** The same kind, unset by default. */
export function unset<K extends Kind>(k: K) {
  const { default: _d, ...rest } = k;
  return rest as unknown as Kind<ValueOf<K>, PatchOf<K>>;
}

/** A kind's value when nothing sets it. */
export function defaultOf(k: Kind): unknown {
  return k.default === undefined ? undefined : structuredClone(k.default);
}

const isMap = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !Array.isArray(v);

/** A value as its map: a word alone is the part it stands for (the kind's `word`); any other as it is. */
export function asMap(k: Kind, v: unknown): unknown {
  return k.word && typeof v === 'string' ? { [k.word]: v } : v;
}

/** Whether a value has the kind's own shape (not yet its parts' or its entries'). */
export function fits(k: Kind, v: unknown): boolean {
  switch (k.kind) {
    case 'number':
      return (
        typeof v === 'number' &&
        Number.isFinite(v) &&
        (!k.wholeNumber || Number.isInteger(v)) &&
        (k.min === undefined || v >= k.min) &&
        (k.above === undefined || v > k.above) &&
        (k.below === undefined || v < k.below)
      );
    case 'text':
      return typeof v === 'string' && (!k.filled || v.trim() !== '') && (!k.match || k.match.test(v.trim()));
    case 'boolean':
      return typeof v === 'boolean';
    case 'choice':
      return typeof v === 'string' && k.choices!.includes(v);
    case 'parts':
    case 'named':
      return isMap(v);
    case 'list':
      return Array.isArray(v);
    case 'layers':
      return isMap(v) || (Array.isArray(v) && v.every(isMap));
    case 'either':
      return k.forms!.some((f) => fits(f, v));
    default:
      return true;
  }
}

/** The kinds that are one value: a number, a text, true or false, a choice, or what only its own check knows. */
const ONE = new Set<Kind['kind']>(['number', 'text', 'boolean', 'choice', 'any']);
/** Whether a kind is one value, or may be: a reference gives one value, never a map of parts or a list. */
export const isOne = (k: Kind): boolean => ONE.has(k.kind) || !!k.forms?.some(isOne);

/** Whether a value holds a reference anywhere in it. */
export const holdsReference = (v: unknown): boolean =>
  typeof v === 'string'
    ? hasReference(v)
    : !!v && typeof v === 'object' && Object.values(v).some(holdsReference);

/** How a check takes a reference: why the setting takes none, or that every one is filled already. */
export interface References {
  refused?: string;
  filled?: true;
}

/**
 * Check a value against its kind: it throws naming the setting (and the part inside it), where it
 * was written and what the kind takes. A reference standing for one value is checked once it is
 * filled (`fill.ts`), or refused here where the setting takes none.
 */
export function checkValue(k: Kind, v: unknown, name: string, where: string, refs: References = {}): void {
  if (k.asWritten) refs = { filled: true };
  if (!refs.filled && (typeof v === 'string' || k.kind === 'any') && holdsReference(v)) {
    if (refs.refused)
      throw new PbError('E_INPUT', `setting "${name}" in ${where} takes no reference: ${refs.refused}`);
    if (isOne(k)) return;
  }
  if (!fits(k, v))
    throw new PbError('E_INPUT', `setting "${name}" in ${where} is ${k.says}`, {
      ...(typeof v === 'string' && hasReference(v) && !refs.filled
        ? {
            possibleCause:
              'a reference may stand for the whole map or list, where it gives one value: write one for each part',
          }
        : {}),
    });
  if (k.kind === 'parts') {
    const map = v as Record<string, unknown>;
    for (const [j, x] of Object.entries(map)) {
      const part = k.parts![j];
      if (part) checkValue(part, x, `${name}.${j}`, where, refs);
      else if (!k.open)
        throw new PbError('E_INPUT', `setting "${name}.${j}" in ${where} is unknown`, {
          candidates: Object.keys(k.parts!),
        });
    }
    for (const [j, part] of Object.entries(k.parts!))
      if (part.required && map[j] === undefined)
        throw new PbError('E_INPUT', `setting "${name}" in ${where} needs ${j}: ${part.says}`);
  } else if (k.kind === 'named') {
    for (const [j, x] of Object.entries(v as object))
      if (!(k.off && x === 'off')) checkValue(k.of!, x, `${name}.${j}`, where, refs);
  } else if (k.kind === 'list') {
    for (const x of v as unknown[]) checkValue(k.of!, x, name, where, refs);
  } else if (k.kind === 'layers') {
    for (const x of Array.isArray(v) ? v : [v]) checkValue(k.of!, x, name, where, refs);
  } else if (k.kind === 'either') {
    // The form the value has the shape of says what is wrong inside it.
    checkValue(k.forms!.find((f) => fits(f, v))!, v, name, where, refs);
  }
  (k.check as ((v: unknown, name: string, where: string) => void) | undefined)?.(v, name, where);
}

/** Join a block's own value onto the one above it, by the kind's join. */
export function joinValue(k: Kind, above: unknown, own: unknown): unknown {
  if (own === undefined) return above;
  if (k.join === 'layers') return [...((above as unknown[]) ?? []), ...(Array.isArray(own) ? own : [own])];
  if (above === undefined || k.join === 'replace') return asMap(k, own);
  if (k.kind === 'either') {
    const form = k.forms!.find((f) => f.kind === 'parts');
    const [a, o] = [asMap(k, above), asMap(k, own)];
    // A map set below a word ('off') starts from its parts' defaults: every part is filled again.
    return form && isMap(o) ? joinValue(form, isMap(a) ? a : defaultOf(form), o) : o;
  }
  if (!isMap(above) || !isMap(own)) return own;
  const out: Record<string, unknown> = { ...above };
  for (const [j, x] of Object.entries(own)) {
    const inner = k.kind === 'parts' ? k.parts![j] : k.of;
    out[j] = inner && !(k.off && (x === 'off' || above[j] === 'off')) ? joinValue(inner, above[j], x) : x;
  }
  return out;
}

/**
 * The pieces of a value that are set one at a time, each under its path (`focus.normal`): where the
 * kind joins part by part or by name, each entry's own pieces; a value that replaces the whole is
 * one piece. What a block sets of a setting, and so where each piece came from, is told by these.
 */
export function piecesOf(k: Kind, path: string, value: unknown): [string, unknown][] {
  const v = asMap(k, value);
  const form = k.kind === 'either' ? k.forms!.find((f) => f.kind === 'parts') : k;
  if (!form || (k.join !== 'parts' && k.join !== 'named') || !isMap(v) || !Object.keys(v).length)
    return [[path, value]];
  return Object.entries(v).flatMap(([j, x]) => {
    const inner = form.kind === 'parts' ? form.parts![j] : form.of;
    return inner ? piecesOf(inner, `${path}.${j}`, x) : [[`${path}.${j}`, x] as [string, unknown]];
  });
}

/** A value read from an environment variable, by its kind: text stays text, a map is JSON. */
export function fromEnv(k: Kind, raw: string): unknown {
  const t = raw.trim();
  const forms = k.kind === 'either' ? k.forms! : [k];
  if (forms.some((f) => f.kind === 'choice' && f.choices!.includes(t))) return t;
  if (forms.some((f) => f.kind === 'number') && /^-?\d+(\.\d+)?$/.test(t)) return Number(t);
  if (forms.some((f) => f.kind === 'boolean') && (t === 'true' || t === 'false')) return t === 'true';
  if (forms.some((f) => !['number', 'text', 'boolean', 'choice'].includes(f.kind)) && /^[[{]/.test(t))
    try {
      return JSON.parse(t);
    } catch {}
  return t;
}

/** The field the panel draws for a kind; none: it is not drawn as one field. */
export function fieldOf(k: Kind): Field | undefined {
  if (k.kind === 'number') return k.decimal ? 'decimal' : 'number';
  if (k.kind === 'text' || k.kind === 'boolean') return k.kind;
  if (k.kind === 'choice') return k.choices;
  if (k.kind !== 'either') return undefined;
  if (k.forms!.some((f) => f.kind === 'text')) return 'text';
  const words = k.forms!.flatMap((f) => (f.kind === 'choice' ? f.choices! : []));
  return words.length > 1 ? words : undefined;
}
