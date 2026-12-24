// The one registry of definitions: everything that is part of the program (a word, a template, an
// element type, a setting, a signal, an operation …) is an entry with a key, a kind, a short
// explanation and an example, and where it is defined. The entries are read from where each kind is
// defined; nothing here keeps a copy. This file holds the shape of an entry and the one way to make
// a kind (`defineKind`); each kind is made where its definitions live, the steps module gathers the
// entries, and `grammar.words` answers with them.
import type { Page } from '@playwright/test';
import { withArticle } from './article.ts';
import { editDistance } from './distance.ts';
import type { OpDef } from './registry.ts';

/** Where an entry is defined: PlayBlocks, the project, or a profile (`profile Pega/Claims`). */
export interface DefinedAt {
  from: string;
  /** The file, relative to the project (or to PlayBlocks' own source for what it ships). */
  file?: string;
  /** What it says of itself there, where that is not what the entry says. */
  about?: string;
  example?: string;
}

export interface DefEntry {
  key: string;
  kind: string;
  /** What it is, in a sentence or two. */
  about: string;
  /** How it is written or used. */
  example: string;
  /** Every place that defines it, PlayBlocks first. */
  where: DefinedAt[];
  /** Profiles that take it out. */
  removedIn?: string[];
  /** A label for sorting and lookup within its kind (input, outcome, place …). */
  group?: string;
}

/**
 * The kind of value a part of a definition holds. `code` is code the project writes (a function, or a
 * map or list holding one), or the value that code would give, written plainly; no other kind of part
 * takes code.
 */
type PartValue = 'text' | 'number' | 'flag' | 'choice' | 'list' | 'map' | 'code' | 'any';

/**
 * A piece of code in a definition's file, as its text: the file is read, never run, and a run imports
 * it when it needs the part. `method` is a function written as one of a map's own (`act(items) { … }`).
 */
export interface CodeText {
  readonly code: string;
  readonly method?: true;
  readonly [CODE]: true;
}
const CODE = Symbol.for('playblocks.code');
export const codeText = (code: string, method = false): CodeText => ({
  code,
  ...(method ? { method: true as const } : {}),
  [CODE]: true,
});
/** Whether a value is a piece of code of a definition's file. */
export const isCode = (v: unknown): v is CodeText => !!v && typeof v === 'object' && CODE in v;
/** Whether a value is code, or holds some at any depth. */
export const holdsCode = (v: unknown): boolean =>
  isCode(v) || typeof v === 'function' || (!!v && typeof v === 'object' && Object.values(v).some(holdsCode));

const DEFINITION = Symbol.for('playblocks.definition');

type Trimmed<S extends string> = S extends ` ${infer T}` | `${infer T} ` ? Trimmed<T> : S;
/** The names of the slots in the words of a custom step (`apply discount to (row: Row)`: `row`). */
type SlotNames<Words extends string> = Words extends `${string}(${infer Name}:${string})${infer Rest}`
  ? Trimmed<Name> | SlotNames<Rest>
  : never;

/** What the code of a custom step is given beside what fills its slots. */
export interface CustomStepKit {
  /** The page the line is on. */
  page: Page;
  /** Whether what fills a slot is of a kind, written as a slot writes one (`is(target, 'Button/Link')`). */
  is: (value: unknown, kind: string) => boolean;
}

/**
 * The parts of a definition as a file writes them; `run` is code, and is given its inputs by their names:
 * those of a custom step are the slots in its words.
 */
interface DefinitionParts<Kind extends string, Name extends string> {
  [part: string]: unknown;
  run?: Kind extends 'custom step'
    ? (slots: Record<SlotNames<Name>, any>, kit: CustomStepKit) => unknown
    : (inputs: any) => unknown;
}

/** A definition as its file exports it: its kind, its name and its parts, or that it is off here. */
export interface Definition {
  readonly kind: string;
  readonly name: string;
  readonly parts: Record<string, unknown>;
  readonly off?: true;
  readonly [DEFINITION]: true;
}

/**
 * A definition of the project's own, one to a file in its profile's folder:
 *
 *   export default define('shortcut', 'Save all', { otherwise: 'Control+Shift+S' });
 *
 * The kind is the name people say (`element type`, `verb`, `shortcut`); its parts are what
 * `defineKind` says of it, and the parts every kind has (`SHARED_PARTS`). `'off'` in place of the parts
 * switches the one from above off. The file is read without being run, so its parts are plain values,
 * but for a part that is code.
 */
export function define<const Kind extends string, const Name extends string>(
  kind: Kind,
  name: Name,
  parts: DefinitionParts<Kind, Name> | 'off',
): Definition {
  return {
    kind,
    name,
    parts: parts === 'off' ? {} : parts,
    ...(parts === 'off' ? { off: true as const } : {}),
    [DEFINITION]: true,
  };
}

/** One part of a definition: what the editor's form draws and what `defs.add` checks. */
export interface KindPart {
  /** How it is written in the definition. */
  key: string;
  /** Its name in the form. */
  label: string;
  /** What it is, in a sentence. */
  about: string;
  /** Text, a number, true or false, one of `values`, a list, a map, or any value. */
  kind: PartValue;
  /** What it may be given as instead (a word's `needs`: a text, or a map). */
  or?: PartValue;
  /** A choice's values. */
  values?: readonly string[];
  /** A map's keys, where it takes no others. */
  keys?: readonly string[];
  /** A value as it is written: the form shows it where the part is empty. */
  example?: unknown;
  /** A definition without it is refused. */
  required?: true;
  /** Asked for when a new one is made; the other parts are given beside these, as written. */
  first?: true;
  /** Given over the definition above (`above`), its entries are added to the ones there. */
  adds?: true;
  /** Given alone, it changes nothing else: the other parts are those of the definition above. */
  beside?: true;
  /**
   * What it holds runs: a function, or a map of them; or the keys of what does, where it holds other things too.
   * The code as a text stands for none of it.
   */
  runs?: true | readonly string[];
  /** Its text is lines of steps, each read by the grammar (the way of a verb). */
  steps?: true;
  /** What its text is asked to be: a line of a step, a call in a template, or a value of the type (or a line that says one). */
  reads?: 'line' | 'call' | 'value';
  /** Parts of one place: given over the definition above, one of them takes the others there out. */
  place?: string;
  /** It rests on the part of that place, and goes with it when another is given there. */
  rests?: string;
}

/**
 * Parts tied to the type of the definition they describe: a part names a key of that type, and a
 * key of the type with no part does not compile.
 */
export const partsOf =
  <T>() =>
  <const P extends readonly (KindPart & { key: keyof T & string })[]>(
    ...parts: P &
      ([Exclude<keyof T & string, P[number]['key']>] extends [never]
        ? unknown
        : { missing: Exclude<keyof T & string, P[number]['key']> })
  ): KindPart[] => [...(parts as readonly KindPart[])];

/** The parts every definition with a file of its own may have, whatever its kind. */
export const SHARED_PARTS: readonly KindPart[] = [
  { key: 'about', label: 'What it is', kind: 'text', about: 'What it is, in a sentence or two.' },
  { key: 'example', label: 'An example', kind: 'text', about: 'How it is written or used.' },
  {
    key: 'above',
    label: 'Starts from',
    kind: 'any',
    about:
      '`true`: the definition above, with the parts given here over it. A layer by its name (`PlayBlocks`, `default`, a profile above this one): the definition in force there. Without it the definition stands alone.',
    example: true,
  },
  {
    key: 'while',
    label: 'Only while',
    kind: 'text',
    about: 'In force only while this holds; while it does not, the one above is.',
    example: '{{$INITIATOR.os.name = "windows"}}',
  },
  {
    key: 'copied',
    label: 'Copied from',
    kind: 'map',
    about: 'Written by a copy: the layer it was copied from, the version of PlayBlocks and when.',
  },
];

/** What a kind that keeps its own definitions is handed to write one in the project or a profile. */
export interface KindWrite {
  cwd: string;
  /** The profile's folder name; `default` is the project. */
  profile: string;
  /** `{ profile }` for a profile folder, nothing for the project: what an operation takes. */
  inProfile: { profile?: string };
  key: string;
  value: Record<string, unknown>;
  /** Run an operation by name: each file is written by the operation that owns it. */
  call: (op: string, input: Record<string, unknown>) => Promise<Record<string, unknown>>;
}
/** What was written: the operation or place it went through, and the file when it is known. */
export interface Written {
  via: string;
  file?: string;
}

/** An entry as its kind gathers it: PlayBlocks' own unless it names another layer. */
export interface KindEntry {
  key: string;
  about: string;
  example: string;
  group?: string;
  /** The file that defines it, when it is not the kind's own file. */
  file?: string;
  /** The layer that defines it (`project`, `profile Pega`); PlayBlocks when none is named. */
  from?: string;
}

/**
 * How a kind keeps its definitions where they are no files of their own: the settings, the signals and
 * the whenever rows, which any block may set, are on the profile's block.
 */
export interface KindKeeping {
  /** The part of the profile's block they are in. */
  section?: string;
  /** What that part gives: its entries, and the names it switches off. */
  read?: (written: unknown) => { entries: KindEntry[]; off: string[] };
  /** What a profile gives in the body of its block, a line each. */
  lines?: (cwd: string, profile: string) => KindEntry[];
  /** One's definition as it is in force, as `add` takes it: what a copy writes. */
  definition?: (w: Omit<KindWrite, 'value'>) => Promise<Record<string, unknown>>;
  /** Write one in the project or a profile. */
  add: (w: KindWrite) => Written | Promise<Written>;
  /** Switch one off there; without it, a file of its own says so (`define(kind, name, 'off')`). */
  off?: (w: Omit<KindWrite, 'value'>) => Written | Promise<Written>;
  /** Take back what the project or a profile gives: the one from above again. */
  inherit: (w: Omit<KindWrite, 'value'>) => Written | Promise<Written>;
}

/**
 * One kind of definition: what it is, where it is listed and what a definition of it is made of.
 * Everything that shows, checks, writes or lists a kind reads this and nothing else. A kind does not
 * say where a project's definitions of it are: each is a file of its own in a profile's folder
 * (`define`), written and read in one way for every kind; the few that are kept elsewhere say how
 * (`keeps`).
 */
export interface KindDef {
  id: string;
  about: string;
  /** Its name for people, as a heading over its entries (Element types, Whenever rows …). */
  label: string;
  /** The name people say for one of it, when that is not its id (`element type` for `type`). */
  said?: string;
  /** A line that uses one. */
  example?: string;
  /** The Workbench tab its entries are listed in: with the words, or with the other definitions. */
  tab?: 'words' | 'definitions';
  /** For a kind whose entries a step writes: the Blocks tab group they are listed in. */
  group?: string;
  /**
   * For a kind whose entries a step writes: the colour role the Blocks tab draws them in (an action, a
   * check, a thing …; the Workbench's `style` kind lists the roles). The block of that role is their
   * shape.
   */
  colour?: string;
  /** How a step writes an entry: as a word (`click`, `Button`) or as a quoted name (`press "Copy"`). */
  step?: 'word' | 'name';
  /** A word kind's layer in the grammar. */
  layer?: string;
  /** What an entry's key is called in the form (Name when it says nothing). */
  keyLabel?: string;
  /** What a definition of the kind is made of. */
  parts: KindPart[];
  /** The reference page that lists its shipped entries (docs/reference/); the general page when none. */
  page?: string;
  /** The file of PlayBlocks that holds its shipped entries. */
  file?: string;
  /** Its entries, read from where they are defined. */
  entries?: (cwd: string) => KindEntry[];
  /**
   * The parts of the one PlayBlocks ships under a name: what a definition over it starts from
   * (`above`), and what a copy of it writes.
   */
  shipped?: (key: string) => Record<string, unknown> | undefined;
  /**
   * What tells one from another, from its name, where that is not the whole name in any letter case: two of
   * one profile that come to the same are one defined twice, and a profile's takes the place of an outer one's.
   */
  told?: (name: string) => string;
  /** How one is written, from its name, where it gives no `example` of its own. */
  shows?: (name: string) => string;
  /** Which ones a line writes, each by what tells it from the others, where a line does not write one by its name. */
  written?: (line: string) => string[];
  /** What one is, from its parts, where it gives no `about` of its own. */
  says?: (parts: Record<string, unknown>) => string;
  /** What else is wrong with a definition of the kind, beside its parts; nothing when it is right. */
  check?: (key: string, parts: Record<string, unknown> | 'off') => string | undefined;
  /**
   * What is wrong with one beside the others in force, where it is right by itself (two commands with one
   * key); nothing when they get on. The others are PlayBlocks' own and the project's, each with its parts.
   */
  among?: (
    key: string,
    parts: Record<string, unknown>,
    others: () => Iterable<[key: string, parts: Record<string, unknown>]>,
  ) => string | undefined;
  /** The parts that hold its name, or its other names (its plural, its aliases): a copy under a new key has its own. */
  names?: string[];
  /** Part of the program: a project defines none of its own, and none is switched off. */
  program?: true;
  /**
   * Read by the tools alone (the Workbench, an agent's replies), never by a step: what PlayBlocks
   * ships of it is told where those tools are, which a run does not load. One that is wrong stops no
   * step; `check` and `defs.add` say so.
   */
  tools?: true;
  /**
   * No word of the grammar rests on it, so one that is wrong is left out alone: a run stops at it, and
   * the tools show it with why and open the rest.
   */
  apart?: true;
  /** The parts as they are kept: what the parts given stand for, and what the writer adds to them. */
  kept?: (parts: Record<string, unknown>) => Record<string, unknown>;
  /** For a kind whose definitions are not files of their own: how they are kept. */
  keeps?: KindKeeping;
}

const KINDS = new Map<string, KindDef>();

/**
 * The one way to make a kind of definition. A kind says everything about itself here; nothing else
 * (the editor, `defs.add`, `grammar.words`, the reference pages) is changed for it.
 */
export function defineKind(def: KindDef): KindDef {
  if (!def.id.trim() || !def.label.trim() || !def.about.trim())
    throw new Error(`a kind needs an id, a label and what it is: ${JSON.stringify(def.id)}`);
  const seen = new Set<string>();
  for (const p of def.parts) {
    if (seen.has(p.key)) throw new Error(`the kind ${def.id} names its part "${p.key}" twice`);
    seen.add(p.key);
    if (!p.label.trim() || !p.about.trim())
      throw new Error(`the part "${p.key}" of the kind ${def.id} needs a label and what it is`);
    if (p.kind === 'choice' && !p.values?.length)
      throw new Error(`the part "${p.key}" of the kind ${def.id} is a choice with no values`);
  }
  KINDS.set(def.id, def);
  return def;
}

/**
 * Say more of a kind made below this module: what PlayBlocks ships of it, and what that says of a
 * definition over it, where the module that holds them stands above the one that makes the kind.
 */
export function moreOfKind(id: string, more: Partial<Omit<KindDef, 'id'>>): KindDef {
  const kind = KINDS.get(id);
  if (!kind) throw new Error(`there is no kind ${id} to say more of`);
  return defineKind({ ...kind, ...more });
}

/** Every kind defined, in the order they were made. */
export function kinds(): KindDef[] {
  return [...KINDS.values()];
}

/** Every part a definition of the kind may have: its own, then the ones every definition with a file of its own has. */
export function partsOfKind(k: KindDef): KindPart[] {
  if (k.program || k.keeps) return k.parts;
  const own = new Set(k.parts.map((p) => p.key));
  return [...k.parts, ...SHARED_PARTS.filter((p) => !own.has(p.key))];
}

/** The kind an id or a people's name stands for (`element type` is `type`). */
export function kindId(name: string): string {
  const n = name.trim().toLowerCase();
  for (const k of KINDS.values()) if (k.said === n) return k.id;
  return n;
}

/** What tells a definition of a kind from the others of it: its name in any letter case, or what the kind says of it. */
export const nameKey = (kind: string, name: string): string =>
  KINDS.get(kind)?.told?.(name) ?? name.toLowerCase();

/** Whether a value holds code as a file writes it, at any depth: what PlayBlocks ships may hold functions. */
const holdsText = (v: unknown): boolean =>
  isCode(v) || (!!v && typeof v === 'object' && Object.values(v).some(holdsText));
const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
/** Whether a value is what a part holds, as one kind of value. */
const fitsAs = (kind: PartValue, p: KindPart, v: unknown): boolean => {
  if (kind === 'code') return true;
  if (holdsText(v)) return false;
  if (kind === 'text') return typeof v === 'string';
  if (kind === 'number') return typeof v === 'number' && Number.isFinite(v);
  if (kind === 'flag') return typeof v === 'boolean';
  if (kind === 'choice') return typeof v === 'string' && !!p.values?.includes(v);
  if (kind === 'list') return Array.isArray(v);
  if (kind === 'map') return isMap(v);
  return true;
};
const SAID: Record<PartValue, string> = {
  text: 'text',
  number: 'a number',
  flag: 'true or false',
  choice: 'one of',
  list: 'a list',
  map: 'a map',
  code: 'code',
  any: 'a plain value',
};
const shownValue = (v: unknown): string => (holdsCode(v) ? 'code' : JSON.stringify(v));

/** What is wrong with a value given for a part; nothing when it is what the part holds. */
function partProblem(p: KindPart, v: unknown): string | undefined {
  if (p.key === 'above' && p.kind === 'any')
    return v === true || (typeof v === 'string' && v.trim())
      ? undefined
      : `"above" is true, or a layer's name, not ${shownValue(v)}`;
  if (p.runs === true && !holdsCode(v)) return `"${p.key}" is code, a function, not ${shownValue(v)}`;
  if (![p.kind, p.or].some((kind) => kind && fitsAs(kind, p, v)))
    return `"${p.key}" is ${SAID[p.kind]}${p.kind === 'choice' ? ` ${p.values!.join(', ')}` : ''}${p.or ? ` or ${SAID[p.or]}` : ''}, not ${shownValue(v)}`;
  const stray = p.keys && isMap(v) ? Object.keys(v).find((k) => !p.keys!.includes(k)) : undefined;
  return stray && `"${p.key}" has no "${stray}" (it takes ${p.keys!.join(', ')})`;
}

/** What is wrong with the parts something is given, by what it is made of; nothing when each fits. */
export function partProblems(
  parts: readonly KindPart[],
  value: Record<string, unknown>,
  said: string,
): string[] {
  const known = new Map(parts.map((p) => [p.key, p]));
  return Object.entries(value).flatMap(([key, v]) => {
    const p = known.get(key);
    if (p) return partProblem(p, v) ?? [];
    const near = [...known.keys()].filter((k) => editDistance(k.toLowerCase(), key.toLowerCase(), 2) <= 2);
    return `"${key}" is no part of ${withArticle(said)}${near.length ? `; did you mean "${near[0]}"?` : ''} (its parts: ${[...known.keys()].join(', ')})`;
  });
}

/** What is wrong with a definition of a kind, part by part; nothing when it fits. */
export function checkDefinition(kind: KindDef, value: Record<string, unknown>): string[] {
  const out = partProblems(partsOfKind(kind), value, kind.said ?? kind.id);
  // One that starts from the definition above has there what it does not say.
  for (const p of kind.parts)
    if (p.required && value.above === undefined && value[p.key] === undefined)
      out.push(`"${p.key}" is needed: ${p.about}`);
  return out;
}

/** A kind as a page is served it: everything but its functions, and whether one can be added or switched off. */
export function servedKind(k: KindDef) {
  const {
    entries: _e,
    shipped: _s,
    told: _t,
    shows: _x,
    says: _a,
    check: _c,
    among: _m,
    kept: _w,
    keeps: _k,
    ...own
  } = k;
  const { program, ...rest } = own;
  // `file`: each of its definitions is a file of its own, which `defs.show` reads as it is written.
  return { ...rest, parts: partsOfKind(k), canAdd: !program, canSwitchOff: !program, file: !program && !_k };
}

/**
 * An operation's example: the one it gives, or its call shape from its parameters (the positional
 * and required ones, each as its name).
 */
function opExample(op: Pick<OpDef, 'name' | 'params' | 'example'>): string {
  if (op.example) return op.example;
  const parts = [`npx playblocks ${op.name}`];
  const params = Object.entries(op.params ?? {});
  for (const [name, p] of params
    .filter(([, p]) => p.pos !== undefined)
    .sort(([, a], [, b]) => a.pos! - b.pos!))
    parts.push(p.required ? `<${name}>` : `[${name}]`);
  for (const [name, p] of params)
    if (p.pos === undefined && p.required)
      parts.push(p.type === 'boolean' ? `--${name}` : `--${name} <${name}>`);
  return parts.join(' ');
}

/** An operation as an entry. */
export function opEntry(op: OpDef): DefEntry {
  return {
    key: op.name,
    kind: 'operation',
    about: op.summary,
    example: opExample(op),
    where: [{ from: 'PlayBlocks' }],
    group: op.name.split('.')[0],
  };
}

/** Shipped entries missing what every definition must say: its explanation and an example. */
export function unexplained(entries: DefEntry[]): string[] {
  const out: string[] = [];
  for (const e of entries) {
    if (!e.where.some((w) => w.from === 'PlayBlocks')) continue;
    if (!e.about?.trim()) out.push(`${e.kind} "${e.key}" has no explanation`);
    if (!e.example?.trim()) out.push(`${e.kind} "${e.key}" has no example`);
  }
  return out;
}
