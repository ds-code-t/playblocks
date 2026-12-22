// A slot: one reference in single quotes, with the kinds of thing that may fill it in front
// (`'{{x}}'`, `'Button/Link: {{x}}'`, `'~verb: {{x}}'`). This file is the one reader of how a kind is
// written, wherever one is: a slot of a line, a function's parameter, what a definition gives back.
//
// When a slot is filled follows from its kinds. One for a thing or a value never changes how the line
// reads: it is one sealed piece, filled when its phrase runs. One for a word is filled before the line
// is read, since a verb decides what follows it, and what fills it is one of its words and never more.
import { editDistance, PbError } from '../registry/index.ts';
import { onlyReference, opensReference, referenceEnd, references } from '../template/index.ts';
import type { FormRow } from './compile.ts';
import { tagsOf } from './fits.ts';
import { type Definitions, parsePattern, type TemplateDef, type WordDef } from './language.ts';
import { namesIn, quoteless, slotText, writeSlot } from './slottext.ts';

/** The ways a kind is written, each with what it takes: the notation, for the reference pages and the lookup. */
export const SLOT_KINDS: { key: string; about: string; example: string }[] = [
  {
    key: 'no kind',
    about: 'A thing or a value, by where it stands. Filled with nothing, the step fails when it is reached.',
    example: `click '{{target}}'`,
  },
  {
    key: 'an element type',
    about:
      'A thing of that type or a variant of it, written with its capital; a plain text that fills it is its name.',
    example: `click 'Button: {{target}}'`,
  },
  {
    key: 'a value type',
    about:
      'A value of that type or a variant of it, written in lowercase; a plain text that fills it is read as one. `data` takes any value.',
    example: `enter 'number: {{amount}}' into the "Amount" Textbox`,
  },
  {
    key: 'a tag',
    about: 'Anything that carries the tag: the mark @ and its name.',
    example: `enter "Ada" into '@typeable: {{field}}'`,
  },
  {
    key: 'a kind of word',
    about:
      'One word of that kind, or of what such words build (`~claim`: a state, a claim verb, a relation or an order word): the mark ~ and its name. `~any` takes any one word. It is filled before the line is read.',
    example: `'~verb: {{how}}' the "Save" Button`,
  },
  {
    key: 'listed words',
    about:
      'One of the words written out, and no other. It is filled before the line is read, and each reads.',
    example: `'click/double-click: {{how}}' the "Report" Row`,
  },
  {
    key: '~none',
    about: 'Beside other kinds: the slot may be filled with nothing, and then vanishes from the line.',
    example: `ensure the "Name" Text '~adverb/~none: {{how}}' equals "ada"`,
  },
  {
    key: 'several',
    about:
      'Kinds joined by slashes: what fills it is one of them, and exactly one must fit. A word of the slot is told first.',
    example: `click 'Button/Link: {{target}}'`,
  },
];

/** One kind as it is written. */
type SlotKind =
  | { is: 'thing' | 'value' | 'tag' | 'listed'; name: string }
  /** `~verb`, `~claim`: the kinds of word it takes. */
  | { is: 'word'; name: string; kinds: string[] }
  | { is: 'none'; name: string };

/** A slot of a line, as it is written. */
export interface Slot {
  /** All of it, its quotes included. */
  written: string;
  /** The reference inside its braces. */
  ref: string;
  /** The kinds in front of the colon, as written; none for a slot of any kind. */
  kinds: string[];
}

const NONE = '~none';
const ANY = '~any';

/** The slot a text in single quotes is; undefined for any other text. */
export function slotWritten(written: string): Slot | undefined {
  const text = slotText(written);
  const ref = text && onlyReference(text.rest);
  return ref === undefined || !text ? undefined : { written, ref, kinds: text.kinds };
}

/**
 * Where a text in single quotes that opens at `i` ends (one past its last quote), or -1 when it is never
 * closed. A run of quotes is a fence, closed by a run as long; a reference inside is one piece, whatever
 * quotes it holds.
 */
export function quotedEnd(text: string, i: number): number {
  const open = (/^'+/.exec(text.slice(i)) as RegExpExecArray)[0].length;
  for (let j = i + open; j < text.length; ) {
    if (text[j] === "'") {
      const run = (/^'+/.exec(text.slice(j)) as RegExpExecArray)[0].length;
      j += run;
      if (run === open) return j;
    } else {
      const ref = opensReference(text, j) ? referenceEnd(text, j) : -1;
      j = ref < 0 ? j + 1 : ref;
    }
  }
  return -1;
}

/**
 * What stands in single quotes in a line, by its marks alone: in a line that may not read yet (a bare
 * reference in it still stands for words). It is sealed: no words are put in for a reference inside.
 */
export function quotedIn(text: string): { at: number; end: number }[] {
  const out: { at: number; end: number }[] = [];
  for (let i = 0; i < text.length; ) {
    const ref = opensReference(text, i) ? referenceEnd(text, i) : -1;
    const word = /^"(?:\\.|[^"\\])*"/.exec(text.slice(i))?.[0];
    // A mark right after a word is a possessive's.
    const end = text[i] === "'" && !/[\w})]/.test(text[i - 1] ?? '') ? quotedEnd(text, i) : -1;
    if (end > 0) out.push({ at: i, end });
    i = end > 0 ? end : ref > 0 ? ref : i + (word?.length ?? 1);
  }
  return out;
}

/** The slots of a line, by their marks alone. */
export const slotsIn = (text: string): { at: number; end: number; slot: Slot }[] =>
  quotedIn(text).flatMap(({ at, end }) => {
    const slot = slotWritten(text.slice(at, end));
    return slot ? [{ at, end, slot }] : [];
  });

/** Why a text in single quotes is no piece of a line, with the line's piece to write in its place. */
interface NoSlot {
  message: string;
  instead?: string;
}

/** Why a name is no kind; the kind it may have been meant as. */
interface NoKind {
  message: string;
  near?: string;
  /** It is a word of the grammar that can be no kind. */
  kind?: true;
}

const plainOf = (text: string): string => `"${text.replace(/(["\\])/g, '\\$1')}"`;

/**
 * What a text in single quotes is in a line: a slot, a plain value (undefined), or neither, and why. Single
 * quotes hold a value or one reference, never a text around one, and a value of a kind is written
 * with its kind after it.
 */
export function readQuoted(defs: Definitions, written: string): Slot | NoSlot | undefined {
  const inner = quoteless(written)?.trim() ?? '';
  const slot = slotWritten(written);
  if (slot) {
    const kinds = slot.kinds.map((k) => ({ k, of: kindOf(defs, k) }));
    const no = kinds.map((x) => x.of).find((of): of is NoKind => 'message' in of);
    if (!no) return slot;
    // The kind that was meant, or else a text that only looks like a kind and its reference.
    const meant = kinds.map(({ k, of }) => ('message' in of ? of.near : k));
    if (meant.every((k) => k !== undefined))
      return { message: no.message, instead: writeSlot(slot.ref, meant as string[]) };
    return { message: no.message, ...(no.kind ? {} : { instead: plainOf(inner) }) };
  }
  if (references(inner).length)
    return {
      message: 'single quotes hold a value or one reference, never a text around one',
      instead: plainOf(inner),
    };
  // `'number: 5'`: a kind in front of a value that is written out.
  const m = /^([^:]+):\s+(\S[\s\S]*)$/.exec(inner);
  const kinds = m && namesIn(m[1].trim())?.map((k) => kindOf(defs, k));
  if (!m || !kinds?.every((k) => 'is' in k && k.is !== 'listed')) return undefined;
  const one = kinds.length === 1 ? (kinds[0] as SlotKind) : undefined;
  return {
    message: `a kind in front stands for what a reference holds (${m[1]}: {{…}}), and ${JSON.stringify(m[2])} is written out`,
    ...(one?.is === 'thing'
      ? { instead: `the ${plainOf(m[2])} ${one.name}` }
      : one?.is === 'value'
        ? { instead: `${plainOf(m[2])} ${one.name}` }
        : {}),
  };
}

/** The tags that something a line can name carries: those a slot may ask for. */
const tagsCarried = (defs: Definitions): Set<string> =>
  new Set(
    defs.words
      .filter((w) => w.kind === 'type' || w.kind === 'valuetype')
      .flatMap((w) => tagsOf(defs, w))
      .filter((t) => !defs.tags?.[t]?.open),
  );

const read = new WeakMap<Definitions, Map<string, SlotKind | NoKind>>();

/** What one kind as written is, by the definitions in force; why not, where nothing is called so. */
function kindOf(defs: Definitions, name: string): SlotKind | NoKind {
  let by = read.get(defs);
  if (!by) read.set(defs, (by = new Map()));
  let k = by.get(name);
  if (!k) by.set(name, (k = findKind(defs, name)));
  return k;
}

function findKind(defs: Definitions, name: string): SlotKind | NoKind {
  /** No kind has the name: the nearest that is one. */
  const none = (message: string, names: string[], mark = ''): NoKind => {
    const said = name.slice(mark.length).toLowerCase();
    const [at] = names
      .map((n) => ({ n, d: editDistance(n.toLowerCase(), said, 2) }))
      .filter((x) => x.d <= 2)
      .sort((x, y) => x.d - y.d);
    if (!at) return { message };
    return { message: `${message} (did you mean ${mark}${at.n}?)`, near: `${mark}${at.n}` };
  };
  if (name === NONE) return { is: 'none', name };
  if (name.startsWith('~')) {
    const tree = wordKinds(defs);
    const kinds = tree.get(name.slice(1).toLowerCase());
    if (kinds) return { is: 'word', name, kinds };
    return none(`no kind of word is called ${name}`, [...tree.keys(), NONE.slice(1)], '~');
  }
  if (name.startsWith('@')) {
    const tag = name.slice(1);
    const carried = tagsCarried(defs);
    if (carried.has(tag)) return { is: 'tag', name: tag };
    if (defs.tags?.[tag])
      return {
        message: `the tag ${name} is one of words: no element type and no value type carries it`,
        kind: true,
      };
    return none(`no tag is called ${name}`, [...carried], '@');
  }
  if (/^[A-Z]/.test(name)) {
    const type = defs.words.find(
      (w) =>
        w.kind === 'type' && (w.key === name || w.aliases?.some((a) => a.role === 'one' && a.text === name)),
    );
    if (type && !saysNoKind(defs, type)) return { is: 'thing', name: type.key };
    if (type) return { message: `${name} says where a thing sits, and is no type of its own`, kind: true };
    return none(
      `no kind is called ${name}: with a capital it is an element type`,
      defs.words.filter((w) => w.kind === 'type').map((w) => w.key),
    );
  }
  const value = defs.words.find((w) => w.kind === 'valuetype' && w.key === name);
  if (value && saysNoKind(defs, value))
    return { message: `${name} is a way of handing a value on, and no kind of value`, kind: true };
  return value ? { is: 'value', name } : { is: 'listed', name };
}

/** A type that is no kind of its own: what is found, or handed on, says what it is. */
const saysNoKind = (defs: Definitions, w: WordDef): boolean =>
  tagsOf(defs, w).some((t) => defs.tags?.[t]?.open);

/** Every kind there is a name for, as it is written, by what each is: what a menu of kinds offers. */
export function kindNames(defs: Definitions): Record<'things' | 'values' | 'tags' | 'words', string[]> {
  const named = (kind: string) =>
    defs.words.filter((w) => w.kind === kind && !saysNoKind(defs, w)).map((w) => w.key);
  return {
    things: named('type'),
    values: named('valuetype'),
    tags: [...tagsCarried(defs)].filter((t) => !defs.tags?.[t]?.hidden).map((t) => `@${t}`),
    words: defs.kinds.filter((k) => k.layer !== 'structure').map((k) => `~${k.id}`),
  };
}

/** A kind, or several with slashes, written on its own (`number`, `Button/Link`, `red/blue`); refused where one is none. */
export function kindsWritten(defs: Definitions, text: string): SlotKind[] {
  const names = namesIn(text.trim());
  if (!names)
    throw new PbError('E_INPUT', `${JSON.stringify(text)} is no kind`, {
      possibleCause:
        'this may be because a kind is an element type (Row), a value type (number), a tag (@typeable) or listed words (red/blue), several with slashes',
    });
  return names.map((n) => {
    const k = kindOf(defs, n);
    if ('message' in k) throw new PbError('E_INPUT', k.message);
    return k;
  });
}

// ---------- the words a slot takes ----------

const trees = new WeakMap<Definitions, Map<string, string[]>>();

/**
 * The names a slot may ask a word by, each with the kinds of word it takes: a kind by its own name,
 * and what words build (`claim`) with the kinds whose words build it. Read from the templates, so a
 * kind a project adds takes its place by the templates its words fill.
 */
function wordKinds(defs: Definitions): Map<string, string[]> {
  let tree = trees.get(defs);
  if (tree) return tree;
  tree = new Map();
  // Words of structure (`is`, `does`, `it`) hold a claim together and are no claim.
  const open = new Set(defs.kinds.filter((k) => k.layer !== 'structure').map((k) => k.id));
  const makers = new Map<string, TemplateDef[]>();
  for (const t of defs.templates)
    for (const makes of t.shapes?.map((x) => t.makes.replaceAll('@', x)) ?? [t.makes])
      makers.set(makes, [...(makers.get(makes) ?? []), t]);
  /** The kinds of word that stand in a part, itself or through templates that only hand one on or list several. */
  const wordsOf = (part: string, seen: Set<string>): string[] => {
    const kind = part.split('.')[0].toLowerCase();
    if (!makers.has(part)) return open.has(kind) ? [kind] : [];
    if (seen.has(part)) return [];
    seen.add(part);
    return (makers.get(part) ?? [])
      .filter((t) => t.pass || t.list || t.seq)
      .flatMap((t) => partsOf(t).flatMap((p) => wordsOf(p, seen)));
  };
  /** What a template takes without which it is none: not what may be left out. */
  const partsOf = (t: TemplateDef): string[] =>
    (t.shapes ?? ['']).flatMap((x) =>
      parsePattern(t.pattern.replaceAll('@', x)).flatMap((f) =>
        f.parts.flatMap((p) => (p.type === 'slot' && !p.optional ? [p.name] : [])),
      ),
    );
  const build = (makes: string, seen: Set<string>): string[] => {
    if (seen.has(makes)) return [];
    seen.add(makes);
    return (makers.get(makes) ?? []).flatMap((t) =>
      t.pass
        ? partsOf(t).flatMap((p) => (makers.has(p) ? build(p, seen) : wordsOf(p, new Set())))
        : [
            ...(t.boundTo && open.has(t.boundTo) ? [t.boundTo] : []),
            ...(t.boundTo ? [] : partsOf(t).flatMap((p) => wordsOf(p, new Set()))),
          ],
    );
  };
  for (const makes of makers.keys()) {
    const kinds = [...new Set(build(makes, new Set()))];
    const name = makes.toLowerCase();
    if (kinds.length && !tree.has(name)) tree.set(name, kinds);
  }
  for (const k of defs.kinds) if (open.has(k.id)) tree.set(k.id, [k.id]);
  tree.set(ANY.slice(1), [...open]);
  trees.set(defs, tree);
  return tree;
}

/** A slot by its kinds, sorted by when each is filled. */
export interface SlotTakes {
  /** The element types a thing that fills it may be; a tag's are those that carry it. */
  things: string[];
  /** The value types a value that fills it may be. */
  values: string[];
  /** The words written out. */
  listed: string[];
  /** The kinds of word one of whose words may fill it. */
  words: string[];
  /** It may be filled with nothing. */
  none: boolean;
}

/** What may fill a slot, from its kinds. */
export function takes(defs: Definitions, kinds: readonly SlotKind[]): SlotTakes {
  const out: SlotTakes = { things: [], values: [], listed: [], words: [], none: false };
  for (const k of kinds)
    if (k.is === 'thing') out.things.push(k.name);
    else if (k.is === 'value') out.values.push(k.name);
    else if (k.is === 'listed') out.listed.push(k.name);
    else if (k.is === 'word') out.words.push(...k.kinds);
    else if (k.is === 'none') out.none = true;
    else
      for (const w of defs.words)
        if ((w.kind === 'type' || w.kind === 'valuetype') && tagsOf(defs, w).includes(k.name))
          out[w.kind === 'type' ? 'things' : 'values'].push(w.key);
  return out;
}

/** What may fill a slot of a line in force: its kinds were read with the line. */
export const slotTakes = (defs: Definitions, slot: Slot): SlotTakes =>
  takes(
    defs,
    slot.kinds.map((k) => kindOf(defs, k)).filter((k): k is SlotKind => 'is' in k),
  );

/** Whether a slot is filled before its line is read: it takes a word, or may vanish. */
export const beforeReading = (t: SlotTakes): boolean => t.none || t.listed.length > 0 || t.words.length > 0;

/** The words of the grammar in force that a slot's kinds of word take, each form once. */
export const wordsFor = (forms: readonly FormRow[], t: SlotTakes): string[] => [
  ...new Set(forms.filter((f) => f.text && t.words.includes(f.kind)).map((f) => f.text)),
];
