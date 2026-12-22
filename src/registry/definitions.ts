// The one registry of definitions: everything that is part of the program (a word, a template, an
// element type, a setting, a signal, an operation …) is an entry with a key, a kind, a short
// explanation and an example, and where it is defined. The entries are read from where each kind is
// defined; nothing here keeps a copy. This file holds the shape of an entry and the one way to make
// a kind (`defineKind`); each kind is made where its definitions live, the steps module gathers the
// entries, and `grammar.words` answers with them.
import type { OpDef } from './registry.ts';

/** Where an entry is defined: PlayBlocks, the project, or a profile (`profile Pega/Claims`). */
export interface DefinedAt {
  from: string;
  /** The file, relative to the project (or to PlayBlocks' own source for what it ships). */
  file?: string;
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

/** The kind of value a part of a definition holds. */
type PartValue = 'text' | 'number' | 'flag' | 'choice' | 'list' | 'map' | 'any';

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
  /** A choice's values. */
  values?: readonly string[];
  /** A value as it is written: the form shows it where the part is empty. */
  example?: unknown;
  /** A definition without it is refused. */
  required?: true;
  /** Asked for when a new one is made; the other parts are given beside these, as written. */
  first?: true;
}

/** What a kind is handed to write one of its definitions in the project or a profile. */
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
 * One kind of definition: what it is, where it is listed, what a definition of it is made of, and
 * how one is gathered, written, switched off and taken back. Everything that shows, checks, writes
 * or lists a kind reads this and nothing else.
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
  /** How a step writes an entry: as a word (`click`, `Button`) or as a quoted name (`the "Copy" shortcut`). */
  step?: 'word' | 'name';
  /** A word kind's layer in the grammar. */
  layer?: string;
  /** What an entry's key is called in the form (Name when it says nothing). */
  keyLabel?: string;
  /** What a definition of the kind is made of. */
  parts: KindPart[];
  /** Where a profile keeps its own of this kind: a section of its settings block or of its folder. */
  section?: string;
  /** The reference page that lists its shipped entries (docs/reference/); the general page when none. */
  page?: string;
  /** The file of PlayBlocks that holds its shipped entries. */
  file?: string;
  /** Its entries, read from where they are defined. */
  entries?: (cwd: string) => KindEntry[];
  /** What a profile's section gives: its own entries, and the names it switches off. */
  read?: (written: unknown) => { entries: KindEntry[]; off: string[] };
  /**
   * One name has one definition in force: a copy made over one in force takes that one out first,
   * then gives the copy.
   */
  once?: true;
  /** One's definition as it is in force, as `add` takes it: what a copy writes. */
  definition?: (w: Omit<KindWrite, 'value'>) => Promise<Record<string, unknown>>;
  /** The parts that give one its other names (its plural, its aliases): a copy under a new key has its own. */
  names?: string[];
  /** Write one in the project or a profile. A kind without it is part of the program: none is added. */
  add?: (w: KindWrite) => Written | Promise<Written>;
  /** Switch one off in the project or a profile. A kind without it is never switched off. */
  off?: (w: Omit<KindWrite, 'value'>) => Written | Promise<Written>;
  /** Take back what the project or a profile gives: the one from above again. */
  inherit?: (w: Omit<KindWrite, 'value'>) => Written | Promise<Written>;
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

/** Every kind defined, in the order they were made. */
export function kinds(): KindDef[] {
  return [...KINDS.values()];
}

/** The kind an id or a people's name stands for (`element type` is `type`). */
export function kindId(name: string): string {
  const n = name.trim().toLowerCase();
  for (const k of KINDS.values()) if (k.said === n) return k.id;
  return n;
}

const fits = (p: KindPart, v: unknown): boolean => {
  if (p.kind === 'text') return typeof v === 'string';
  if (p.kind === 'number') return typeof v === 'number' && Number.isFinite(v);
  if (p.kind === 'flag') return typeof v === 'boolean';
  if (p.kind === 'choice') return typeof v === 'string' && !!p.values?.includes(v);
  if (p.kind === 'list') return Array.isArray(v);
  if (p.kind === 'map') return !!v && typeof v === 'object' && !Array.isArray(v);
  return true;
};
const SAID: Record<PartValue, string> = {
  text: 'text',
  number: 'a number',
  flag: 'true or false',
  choice: 'one of',
  list: 'a list',
  map: 'a map',
  any: 'any value',
};

/** What is wrong with a definition of a kind, part by part; nothing when it fits. */
export function checkDefinition(kind: KindDef, value: Record<string, unknown>): string[] {
  const out: string[] = [];
  const parts = new Map(kind.parts.map((p) => [p.key, p]));
  for (const [key, v] of Object.entries(value)) {
    const p = parts.get(key);
    if (!p) {
      out.push(
        `"${key}" is no part of a ${kind.said ?? kind.id} (its parts: ${[...parts.keys()].join(', ')})`,
      );
      continue;
    }
    if (!fits(p, v))
      out.push(
        `"${key}" is ${SAID[p.kind]}${p.kind === 'choice' ? ` ${p.values!.join(', ')}` : ''}, not ${JSON.stringify(v)}`,
      );
  }
  for (const p of kind.parts)
    if (p.required && value[p.key] === undefined) out.push(`"${p.key}" is needed: ${p.about}`);
  return out;
}

/** A kind as a page is served it: everything but its functions, and whether one can be added or switched off. */
export function servedKind(k: KindDef) {
  const { entries: _e, read: _r, add, off, inherit: _i, definition: _d, ...rest } = k;
  return { ...rest, canAdd: !!add, canSwitchOff: !!off };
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
