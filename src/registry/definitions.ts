// The one registry of definitions: everything that is part of the program (a word, a template, an
// element type, a setting, a signal, an operation …) is an entry with a key, a kind, a short
// explanation and an example, and where it is defined. The entries are read from where each kind is
// defined; nothing here keeps a copy. This file holds the shape and the kinds; the steps module
// gathers the entries (it knows every source), and `grammar.words` answers with them.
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

export interface DefKind {
  id: string;
  about: string;
}

/**
 * The kinds of definition, each with what it is. The grammar's word kinds keep their own ids;
 * three of them are named here as people say them.
 */
export const DEF_KINDS: DefKind[] = [
  { id: 'word kind', about: 'A category of words: the forms its words have and the slots they fill.' },
  { id: 'template', about: 'What may stand next to what in a step, in what order: a pairing of kinds.' },
  { id: 'type', about: 'An element type: a kind of thing on the screen, found in a context.' },
  { id: 'valuetype', about: 'A value type: a kind of value, written as a literal, read and compared.' },
  { id: 'state', about: 'A state: something that is or is not true of a thing or a value now.' },
  { id: 'setting', about: 'A setting on a block, inherited below it and overridden at any level.' },
  { id: 'signal', about: 'Something to flag in a run: text, a picture or a log line. It never acts.' },
  { id: 'trigger', about: 'Something to do when a condition happens while steps run.' },
  { id: 'service', about: 'A settings block for a service the project uses, with typed fields.' },
  { id: 'secret field', about: 'A rule for which fields count as secret, so their values are hidden.' },
  {
    id: 'verb way',
    about: "How a profile does a verb: the steps it runs in the verb's place, for every element.",
  },
  { id: 'shortcut', about: 'A keyboard shortcut by name, with its keys on each system.' },
  { id: 'program', about: 'A desktop program by name, with where it is on each system.' },
  { id: 'icon', about: 'An icon meaning (close, menu …) and the icon names that stand for it.' },
  {
    id: 'tag',
    about: 'A word tag: what the words carrying it have in common, and whether the step menus offer them.',
  },
  { id: 'cause', about: 'A possible cause shown under a failure: when it applies, and what to say.' },
  { id: 'operation', about: 'A command: the same operation on the CLI, MCP, the Workbench and in code.' },
];

/** The kind names people use for three grammar kinds. */
export const KIND_NAMES: Record<string, string> = {
  type: 'element type',
  valuetype: 'value type',
};

/** The kind an id or a people's name stands for (`element type` is `type`). */
export function kindId(name: string): string {
  const n = name.trim().toLowerCase();
  for (const [id, said] of Object.entries(KIND_NAMES)) if (said === n) return id;
  return n;
}

/**
 * An operation's example: the one it gives, or its call shape from its parameters (the positional
 * and required ones, each as its name).
 */
export function opExample(op: Pick<OpDef, 'name' | 'params' | 'example'>): string {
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
