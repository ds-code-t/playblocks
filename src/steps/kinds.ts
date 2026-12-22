// The kinds of definition PlayBlocks ships, each made once with `defineKind`: what it is, where it
// is listed, what a definition of it is made of, where its entries come from, and how one is
// written, switched off and taken back in the project or a profile. The profile editor's form,
// `defs.add`, `defs.change`, `grammar.words` and the reference pages read these and nothing else. A
// kind whose definitions live in a module above this one is made there, the same way.
import { type Definitions, KIND_LABELS, KINDS, type TemplateDef, type WordDef } from '../backbone/index.ts';
import {
  builtOn,
  ICON_MEANINGS,
  TYPE_META,
  TYPE_PARTS,
  type Variants,
  variantList,
} from '../element-types/index.ts';
import { SECRET_FIELD_DEFAULTS, type SecretFieldDef, secretFieldKey, shortcutList } from '../driver/index.ts';
import { VALUE_PARTS } from '../lexicon/index.ts';
import { DEFAULT_SIGNALS, type SignalDef } from '../records/index.ts';
import {
  defineKind,
  ERROR_CODES,
  type KindDef,
  type KindEntry,
  type KindPart,
  type KindWrite,
  kinds,
  PbError,
  type Written,
} from '../registry/index.ts';
import { OPERANDS } from '../select/index.ts';
import { addWheneverLine, DEFAULT_ROWS, readMaster, settingEntries } from '../settings/index.ts';
import { builtInReserved, functionEntries, sourceEntries } from '../template/index.ts';
import { BUILT_IN_PROGRAMS } from './apps.ts';
import { BUILTIN_CAUSES } from './causes.ts';
import { typePartsHere } from './core.ts';
import { parseSentence } from './grammar.ts';
import { hintKinds } from './hints.ts';
import { KEYED_SECTIONS, profileSettings } from './profiles.ts';
import { settingsBlocks, writeSecretField, writeSettingsBlock } from './settingsblocks.ts';

type Change = Omit<KindWrite, 'value'>;
type WordKind = Definitions['kinds'][number];

/**
 * Parts tied to the type of the definition they describe: a part names a key of that type, and a
 * key of the type with no part does not compile.
 */
const partsOf =
  <T>() =>
  <const P extends readonly (KindPart & { key: keyof T & string })[]>(
    ...parts: P &
      ([Exclude<keyof T & string, P[number]['key']>] extends [never]
        ? unknown
        : { missing: Exclude<keyof T & string, P[number]['key']> })
  ): KindPart[] => [...(parts as readonly KindPart[])];

const ABOUT = { key: 'about', label: 'What it means', kind: 'text', first: true } as const;
const EXAMPLE = { key: 'example', label: 'An example line', kind: 'text', first: true } as const;

/** A key block as text: "mac Meta+A, otherwise Control+A". */
function keysText(keys: Record<string, string | undefined>): string {
  return Object.entries(keys)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
}

// ---------- how a kind is kept in the project or a profile ----------

/** A word, a template or a word kind: kept in the grammar file, which is proved on each change. */
const inGrammar = (action: 'word' | 'template' | 'kind', kind?: string) => ({
  ...(action === 'word' ? { once: true as const } : {}),
  add: async ({ call, profile, key, value }: KindWrite): Promise<Written> => {
    const r = await call('profile.grammar', {
      name: profile,
      action,
      key,
      ...(kind ? { kind } : {}),
      value,
    });
    return { via: 'profile.grammar', ...(typeof r.file === 'string' ? { file: r.file } : {}) };
  },
  off: async ({ call, profile, key }: Change): Promise<Written> => {
    await call('profile.grammar', { name: profile, action: 'remove', key });
    return { via: 'profile.grammar remove' };
  },
  inherit: async (c: Change): Promise<Written> => {
    if (!(await restored(c)))
      throw new PbError('E_NOT_FOUND', `nothing given for ${c.key} in ${c.profile} to take back`);
    return { via: 'profile.grammar restore' };
  },
});

/** Put back what the grammar file of the profile gives or takes out under this key; false when it holds none. */
async function restored({ call, profile, key }: Change): Promise<boolean> {
  const g = (await call('profile.grammar', { name: profile, action: 'show' })) as {
    remove?: string[];
    words?: { key: string }[];
    templates?: { id: string }[];
    kinds?: { id: string }[];
  };
  const lower = key.toLowerCase();
  const names = [
    ...(g.remove ?? []),
    ...(g.words ?? []).map((w) => w.key),
    ...(g.templates ?? []).map((t) => t.id),
    ...(g.kinds ?? []).map((k) => k.id),
  ];
  if (!names.some((n) => n.toLowerCase() === lower)) return false;
  await call('profile.grammar', { name: profile, action: 'restore', key });
  return true;
}

/**
 * A kind kept as a map of the settings block (`signals: { … }`): an entry is written under its
 * name, "off" there switches the one of that name off, and taking the name out gives the one from
 * above again.
 */
const inMap = (
  section: string,
  shape: (value: Record<string, unknown>) => unknown,
  own?: (key: string, value: unknown) => Omit<KindEntry, 'key'>,
) => ({
  section,
  add: async ({ call, key, value, inProfile }: KindWrite): Promise<Written> => {
    const r = await call('settings.set', { key: section, entry: key, value: shape(value), ...inProfile });
    return { via: 'settings.set', ...(typeof r.file === 'string' ? { file: r.file } : {}) };
  },
  off: async ({ call, key, inProfile }: Change): Promise<Written> => {
    await call('settings.set', { key: section, entry: key, value: 'off', ...inProfile });
    return { via: `settings.set ${section} ${key}: off` };
  },
  inherit: async ({ call, key, inProfile }: Change): Promise<Written> => {
    await call('settings.set', { key: section, entry: key, unset: true, ...inProfile });
    return { via: 'settings.set --unset' };
  },
  read: (written: unknown) => {
    const out = { entries: [] as KindEntry[], off: [] as string[] };
    if (!written || typeof written !== 'object' || Array.isArray(written)) return out;
    for (const [key, v] of Object.entries(written as Record<string, unknown>))
      if (v === 'off') out.off.push(key);
      else if (own) out.entries.push({ key, ...own(key, v) });
    return out;
  },
});

/**
 * A kind kept as a list of the settings block (`causes: [ … ]`): an entry is added to the list, one
 * that replaces a name with nothing switches that one off, and taking the entries of a name out
 * gives the one from above again.
 */
const inList = <T extends object>(
  section: string,
  o: {
    /** The name an entry of the list goes by. */
    name: (item: T) => string;
    /** The entry that switches the one of a name off. */
    offItem: (key: string) => T;
    /** The name an entry switches off, when it does. */
    offOf: (item: T) => string | undefined;
    entry: (item: T) => KindEntry | undefined;
  },
) => ({
  section,
  off: async ({ call, key, inProfile }: Change): Promise<Written> => {
    await call('settings.set', { key: section, append: true, value: o.offItem(key), ...inProfile });
    return { via: `settings.set ${section}: ${key} off` };
  },
  inherit: async ({ call, cwd, profile, key, inProfile }: Change): Promise<Written> => {
    const block = (profile === 'default' ? readMaster(cwd).header : profileSettings(cwd, profile)) as Record<
      string,
      unknown
    >;
    const list = Array.isArray(block[section]) ? (block[section] as T[]) : [];
    const rest = list.filter((e) => o.name(e).toLowerCase() !== key.toLowerCase());
    if (rest.length === list.length)
      throw new PbError('E_NOT_FOUND', `nothing given for ${key} in ${profile} to take back`);
    await call(
      'settings.set',
      rest.length ? { key: section, value: rest, ...inProfile } : { key: section, unset: true, ...inProfile },
    );
    return { via: `settings.set ${section}` };
  },
  read: (written: unknown) => {
    const out = { entries: [] as KindEntry[], off: [] as string[] };
    for (const item of Array.isArray(written) ? (written as T[]) : []) {
      const gone = o.offOf(item);
      if (gone) out.off.push(gone);
      else {
        const e = o.entry(item);
        if (e) out.entries.push(e);
      }
    }
    return out;
  },
});

// ---------- the grammar's kinds ----------

const WORD_PARTS = partsOf<Omit<WordDef, 'key' | 'kind'>>()(
  { ...ABOUT, about: 'What the word means, in a sentence or two.' },
  { ...EXAMPLE, about: 'A line that uses it.' },
  {
    key: 'forms',
    label: 'Its forms',
    kind: 'map',
    about: 'Forms given by hand, by role; the rest are made from the key.',
    example: { past: 'archived' },
  },
  {
    key: 'aliases',
    label: 'Other spellings',
    kind: 'list',
    about: 'Other spellings of a form with the same meaning; tags say where each fits.',
    example: [{ text: 'file away', role: 'base' }],
  },
  {
    key: 'uses',
    label: 'The templates it fills',
    kind: 'list',
    about: 'The templates the word fills, each with what it narrows there.',
  },
  {
    key: 'variantOf',
    label: 'A variant of',
    kind: 'text',
    about: 'A parent word: this one inherits its uses and may only narrow them.',
    example: 'click',
  },
  {
    key: 'appliesTo',
    label: 'An adverb applies to',
    kind: 'map',
    about:
      'An adverb: what it applies to (an action, a comparison, a relation), each with what it means there.',
  },
  { key: 'fixed', label: 'Fixed because', kind: 'text', about: 'Why a project may not redefine it.' },
  {
    key: 'tags',
    label: 'Its tags',
    kind: 'list',
    about:
      'Its tags, from the tag library in force: the first is its group. A word that needs a tag is refused where it is missing.',
    example: ['outcome', 'quiet'],
  },
  {
    key: 'needs',
    label: 'It needs the tag',
    kind: 'text',
    about:
      'The tag that what the word is said of must carry: a verb, the thing it acts on; a state, the thing or value it is claimed of; a comparing word, what stands on its left.',
    example: 'draggable',
  },
  {
    key: 'opposite',
    label: 'A state is the opposite of',
    kind: 'text',
    about: 'A state: the state that says the reverse.',
    example: 'unchecked',
  },
  {
    key: 'ends',
    label: 'A verb ends in the state',
    kind: 'text',
    about: 'A verb that brings a thing to a state: the state it ends in.',
    example: 'expanded',
  },
  {
    key: 'gives',
    label: 'A verb gives back',
    kind: 'map',
    about: 'A verb: what its step gives back, as a shape in words and, for a record, its fields.',
    example: { shape: 'the element', fields: ['name', 'role'] },
  },
  {
    key: 'supplies',
    label: 'An adverb gives the tag',
    kind: 'text',
    about: 'An adverb: the tag it gives what it compares.',
  },
);

/** A kind of the grammar's words as a kind of definition: what a word is made of is the same for each. */
export function wordKind(k: WordKind): KindDef {
  const named = KIND_LABELS[k.id];
  return {
    id: k.id,
    label: named?.label ?? k.id,
    about: k.about,
    ...(k.example ? { example: k.example } : {}),
    ...(named?.group !== '' && k.layer !== 'structure' ? { group: named?.group ?? 'More' } : {}),
    ...(named ? { colour: named.colour } : {}),
    step: 'word',
    layer: k.layer,
    parts: WORD_PARTS,
    page: 'grammar-backbone.md',
    ...inGrammar('word', k.id),
  };
}

// ---------- element types, value types, states, icons ----------

const PART_KIND: Record<string, KindPart['kind']> = {
  text: 'text',
  query: 'text',
  list: 'list',
  number: 'number',
  flag: 'flag',
  choice: 'choice',
  'map-query': 'map',
  'map-choice': 'map',
  'map-number': 'map',
  'map-text': 'map',
  verb: 'map',
};

/** The parts of an element type or a value type as a kind's parts: each top-level key once. */
function tableParts(
  table: readonly {
    label: string;
    kind: string;
    key: string;
    menu?: string;
    about?: string;
    values?: readonly unknown[];
  }[],
  first: string[],
): KindPart[] {
  const out = new Map<string, KindPart>();
  for (const p of table) {
    const [key, nested] = p.key.split('.');
    if (out.has(key)) continue;
    const kind = nested ? 'map' : (PART_KIND[p.kind] ?? 'any');
    const values = (p.values ?? []).filter((v): v is string => typeof v === 'string');
    out.set(key, {
      key,
      label: p.label,
      about: p.about ?? p.menu ?? p.label,
      kind: kind === 'choice' && !values.length ? 'any' : kind,
      ...(kind === 'choice' && values.length ? { values } : {}),
      ...(first.includes(key) ? { first: true as const } : {}),
    });
  }
  return [...out.values()];
}

/**
 * An element type's parts as a kind's parts, from the type parts given: the table itself (a part whose
 * choices are the grammar's words takes any value), or the parts in force with their choices.
 */
function typeKindParts(parts: typeof TYPE_PARTS): KindPart[] {
  return [
    ...tableParts(
      parts.filter((p) => p.on !== 'variant' || p.key === 'usual'),
      ['about', 'example', 'query', 'usual'],
    ),
    {
      key: 'variants',
      label: 'Its variants',
      kind: 'any',
      about: 'Its variants, each with the parts of a variant.',
    },
  ];
}

/**
 * A kind with its parts' choices in force for the project: an element type's mouse path offers the
 * grammar's path words, a project's own included. Every other kind is as it is defined, and so is
 * this one while the project's grammar does not load (its error is the grammar's to give).
 */
export function kindHere(k: KindDef, cwd: string): KindDef {
  if (k.id !== 'type') return k;
  try {
    return { ...k, parts: typeKindParts(typePartsHere(cwd)) };
  } catch {
    return k;
  }
}

/** What three of the grammar's kinds say beyond being kinds of words: they are definitions with files of their own. */
const TYPE_KIND: Partial<KindDef> = {
  label: 'Element types',
  said: 'element type',
  tab: 'words',
  group: 'Things',
  colour: 'thing',
  about: 'An element type: a kind of thing on the screen, found in a context.',
  section: 'types',
  // A type is kept in a selector file, which holds each name once by itself.
  once: undefined,
  page: 'element-types.md',
  parts: typeKindParts(TYPE_PARTS),
  names: ['plural', 'aliases', 'formsConfirmed'],
  add: async ({ call, key, value, inProfile }) => {
    // `usual` builds it on a type PlayBlocks ships; every other part is written as given.
    const { usual, query, keep, variants, ...own } = value as Record<string, unknown> & {
      usual?: string;
      query?: string;
      keep?: string;
      variants?: Variants;
    };
    const definition = usual
      ? { ...own, variants: [...builtOn(usual, { query, keep }), ...variantList(variants)] }
      : value;
    const r = await call('categories.set', { name: key, definition, ...inProfile });
    return { via: 'categories.set', ...(typeof r.file === 'string' ? { file: r.file } : {}) };
  },
  definition: async ({ call, key, inProfile }) => {
    const shown = await call('categories.show', { name: key, ...inProfile });
    // Its parts and its variants: what the file keeps beside them is that file's own bookkeeping.
    const beside = TYPE_META.filter((k) => k !== 'variants') as readonly string[];
    return Object.fromEntries(
      Object.entries(shown.definition as Record<string, unknown>).filter(([k]) => !beside.includes(k)),
    );
  },
  inherit: async (c) => {
    if (await restored(c)) return { via: 'profile.grammar restore' };
    try {
      await c.call('categories.reset', { name: c.key, ...c.inProfile });
      return { via: 'categories.reset' };
    } catch (err) {
      if (!c.inProfile.profile || (err as PbError).code !== 'E_NOT_FOUND') throw err;
      await c.call('profile.entry', { name: c.profile, section: 'types', key: c.key, action: 'reset' });
      return { via: 'profile.entry reset' };
    }
  },
};

const VALUE_TYPE_KIND: Partial<KindDef> = {
  label: 'Value types',
  said: 'value type',
  tab: 'words',
  group: 'Things',
  colour: 'value',
  about: 'A value type: a kind of value, written as a literal, read and compared.',
  // A value type is kept in the value types file, which holds each name once by itself.
  once: undefined,
  page: 'value-types.md',
  parts: tableParts(VALUE_PARTS, ['about', 'writings', 'reads']),
  add: async ({ call, key, value, inProfile }) => {
    const r = await call('valuetypes.save', { ...value, name: key, ...inProfile });
    return { via: 'valuetypes.save', ...(typeof r.file === 'string' ? { file: r.file } : {}) };
  },
  inherit: async (c) => {
    if (await restored(c)) return { via: 'profile.grammar restore' };
    await c.call('valuetypes.remove', { name: c.key, ...c.inProfile });
    return { via: 'valuetypes.remove' };
  },
};

const STATE_KIND: Partial<KindDef> = {
  label: 'States',
  tab: 'words',
  group: 'Checks',
  colour: 'check',
  about: 'A state: something that is or is not true of a thing or a value now.',
  page: 'value-types.md',
};

const MORE: Record<string, Partial<KindDef>> = {
  type: TYPE_KIND,
  valuetype: VALUE_TYPE_KIND,
  state: STATE_KIND,
};
for (const k of KINDS) defineKind({ ...wordKind(k), ...MORE[k.id] });

defineKind({
  id: 'word kind',
  label: 'Word kinds',
  about: 'A category of words: the forms its words have and the slots they fill.',
  page: 'grammar-backbone.md',
  parts: partsOf<Omit<WordKind, 'id'>>()(
    {
      key: 'layer',
      label: 'Its layer',
      kind: 'choice',
      values: ['structure', 'grammar', 'vocabulary'],
      required: true,
      first: true,
      about: 'Where its words stand: the structure of a line, its grammar, or the open vocabulary.',
    },
    { ...ABOUT, label: 'What its words do', about: 'What its words do.' },
    { ...EXAMPLE, about: 'A line that uses one of its words.' },
    {
      key: 'roles',
      label: 'Its roles',
      kind: 'list',
      about: 'The forms its words have, each with how it is made from the key.',
    },
    {
      key: 'stem',
      label: 'Its stem',
      kind: 'choice',
      values: ['key', 'unS'],
      about: 'How the stem is found from the key: unS takes the s off its first word.',
    },
    {
      key: 'complete',
      label: 'Each word must make',
      kind: 'list',
      about: 'What each of its words must be able to make through the templates it fills.',
    },
  ),
  ...inGrammar('kind'),
});

defineKind({
  id: 'template',
  label: 'Templates',
  tab: 'definitions',
  about: 'What may stand next to what in a step, in what order: a pairing of kinds.',
  page: 'grammar-backbone.md',
  parts: partsOf<Omit<TemplateDef, 'id'>>()(
    {
      key: 'pattern',
      label: 'Its pattern',
      kind: 'text',
      required: true,
      first: true,
      about: 'The parts in order: quoted words, slots and the kinds whose words fill it.',
    },
    {
      key: 'makes',
      label: 'It makes',
      kind: 'text',
      required: true,
      first: true,
      about: 'What the template builds. Several templates may build the same thing.',
      example: 'Step',
    },
    { ...ABOUT, label: 'What it builds', about: 'What it builds, in a sentence.' },
    { ...EXAMPLE, about: 'A line it reads.' },
    {
      key: 'family',
      label: 'Its family',
      kind: 'text',
      about:
        'Templates of one family are one pairing in several positions: a word fills them all, bound alike.',
    },
    {
      key: 'boundTo',
      label: 'Filled by the kind',
      kind: 'text',
      about: 'The kind whose words fill its parts.',
    },
    {
      key: 'choices',
      label: 'What a slot narrows to',
      kind: 'map',
      about: 'For each slot: what a word may narrow it to. The first is the widest.',
    },
    {
      key: 'partner',
      label: 'Comes after',
      kind: 'list',
      about: 'Must come after one of these earlier on its line, or on the line before.',
    },
    {
      key: 'miss',
      label: 'When its partner is missing',
      kind: 'text',
      about: 'What to say when its partner, or the link it is like, is missing.',
    },
    {
      key: 'list',
      label: 'A list joined by',
      kind: 'map',
      about: "A list of the pattern's one slot: the class of its joiners, and the comma before the joiner.",
    },
    {
      key: 'shapes',
      label: 'Its shapes',
      kind: 'list',
      about:
        'The shapes the template stands in: each @ in what it makes and its pattern is one of them in turn.',
    },
    {
      key: 'seq',
      label: 'A run of its parts',
      kind: 'flag',
      about: 'Written as its own recursion: the reading is the run of its parts.',
    },
    {
      key: 'pass',
      label: 'Passes its part on',
      kind: 'flag',
      about: 'Builds nothing of its own: the reading is that of its one part.',
    },
    {
      key: 'inline',
      label: 'Its parts go to its holder',
      kind: 'flag',
      about: 'Its parts belong to the template that holds it.',
    },
    {
      key: 'opens',
      label: 'A noun',
      kind: 'flag',
      about: 'A noun: what comes after it in a run may describe it.',
    },
    { key: 'run', label: 'Holds a run', kind: 'flag', about: 'Holds a run: a head and the links after it.' },
    {
      key: 'implied',
      label: 'The noun meant',
      kind: 'map',
      about: 'For a run with no head written: the noun that is meant.',
    },
    {
      key: 'attach',
      label: 'A link describes',
      kind: 'choice',
      values: ['nearest', 'first', 'like'],
      about: 'For a link in a run, which noun it describes.',
    },
    {
      key: 'like',
      label: 'Like the links',
      kind: 'list',
      about: 'The links whose noun a link of the like kind describes.',
    },
    {
      key: 'adverbOn',
      label: 'Its adverb says how to do',
      kind: 'choice',
      values: ['action', 'comparison', 'relation'],
      about: 'What an adverb in this template says how to do.',
    },
  ),
  ...inGrammar('template'),
});

defineKind({
  id: 'icon',
  label: 'Icons',
  tab: 'words',
  group: 'Things',
  colour: 'thing',
  step: 'name',
  about: 'An icon meaning (close, menu …) and the icon names that stand for it.',
  file: 'src/element-types/icons.ts',
  parts: [
    {
      key: 'value',
      label: 'The icon names',
      kind: 'list',
      required: true,
      about: 'The names an icon of this meaning goes by.',
      example: ['dismiss x', 'shut'],
    },
  ],
  entries: () =>
    Object.entries(ICON_MEANINGS).map(([key, m]) => ({
      key,
      about: `Icon names: ${m.names.slice(0, 6).join(', ')}`,
      example: `click the "${key}" Icon`,
    })),
  ...inMap(
    'icons',
    (v) => v.value,
    (_, v) => ({ about: `Icon names: ${(Array.isArray(v) ? v : [v]).join(', ')}`, example: '' }),
  ),
});

// ---------- what shapes a run ----------

defineKind({
  id: 'setting',
  label: 'Settings',
  tab: 'definitions',
  about: 'A setting on a block, inherited below it and overridden at any level.',
  keyLabel: 'Setting',
  page: 'settings.md',
  file: 'src/settings/table.ts',
  parts: [
    {
      key: 'value',
      label: 'Value',
      kind: 'any',
      required: true,
      about: 'Its value here, as the setting takes it (settings.show lists each with its default).',
      example: 5000,
    },
  ],
  entries: () => settingEntries().map((e) => ({ ...e, group: e.key.split('.')[0] })),
  add: async ({ call, key, value, inProfile }) => {
    const r = await call('settings.set', { key, value: value.value, ...inProfile });
    return { via: 'settings.set', ...(typeof r.file === 'string' ? { file: r.file } : {}) };
  },
  definition: async ({ call, key }) => {
    const st = (await call('settings.show', {})) as {
      defaults: Record<string, unknown>;
      project: Record<string, unknown>;
    };
    return { value: st.project?.[key] ?? st.defaults?.[key] };
  },
  // A setting always has a value: off is PlayBlocks' own value, given here.
  off: async ({ call, key, inProfile }) => {
    const st = (await call('settings.show', {})) as { defaults: Record<string, unknown> };
    if (!(key in st.defaults))
      throw new PbError(
        'E_INPUT',
        `${key} has no value of PlayBlocks' own to give here: set one with settings.set`,
      );
    await call('settings.set', { key, value: st.defaults[key], ...inProfile });
    return { via: `settings.set ${key}: PlayBlocks' default` };
  },
  inherit: async ({ call, key, inProfile }) => {
    await call('settings.set', { key, unset: true, ...inProfile });
    return { via: 'settings.set --unset' };
  },
});

const signalEntry = (key: string, s: SignalDef): KindEntry => ({
  key,
  about: s.about,
  example: s.example ?? '',
  ...(s.level ? { group: s.level } : {}),
});

defineKind({
  id: 'signal',
  label: 'Signals',
  tab: 'definitions',
  about: "Something to flag in a run: text, a picture, a log line or PlayBlocks' own cost. It never acts.",
  page: 'settings.md',
  file: 'src/records/signals.ts',
  parts: partsOf<SignalDef>()(
    {
      key: 'on',
      label: 'It flags',
      kind: 'map',
      required: true,
      first: true,
      about:
        "What it catches: on-screen text, a picture, a blank screen, log matches or PlayBlocks' own cost.",
      example: { text: ['Out of stock'] },
    },
    { ...ABOUT, about: 'For people and agents: what it means and where to look first.' },
    { ...EXAMPLE, label: 'What it catches', about: 'What it catches, as a person would see it.' },
    {
      key: 'level',
      label: 'Its level',
      kind: 'choice',
      values: ['info', 'warn', 'error'],
      about: 'For sorting and colour only; a signal never fails a test.',
    },
    { key: 'where', label: 'Only where', kind: 'map', about: 'Only where this holds: a url, a step.' },
  ),
  entries: () => Object.entries(DEFAULT_SIGNALS).map(([key, s]) => signalEntry(key, s)),
  ...inMap(
    'signals',
    (v) => v,
    (key, v) => signalEntry(key, v as SignalDef),
  ),
});

defineKind({
  id: 'trigger',
  label: 'Whenever rows',
  tab: 'definitions',
  about: 'Something to do when a condition happens while steps run.',
  keyLabel: 'The whenever line',
  page: 'settings.md',
  file: 'src/settings/whenever.ts',
  parts: [],
  entries: () =>
    Object.entries(DEFAULT_ROWS).map(([key, r]) => ({ key, about: r.about, example: r.example })),
  ...inMap('whenever', (v) => v),
  // A trigger is a whenever line: standalone in the profile's body, it reaches wherever the profile is in force.
  add: ({ cwd, profile, key }) => {
    let row: unknown;
    try {
      row = parseSentence(key).actions[0]?.whenever;
    } catch {}
    if (!row)
      throw new PbError('E_INPUT', `a trigger is a whenever line: ${key}`, {
        possibleCause:
          'the key may not read as one: whenever <condition>, <step> (whenever the page loads, log "loaded")',
      });
    return { via: 'profile body', file: addWheneverLine(cwd, profile, key) };
  },
});

defineKind({
  id: 'service',
  label: 'Services',
  tab: 'definitions',
  about: 'A settings block for a service the project uses, with typed fields.',
  page: 'settings.md',
  file: 'src/steps/settingsblocks.ts',
  parts: [
    {
      key: 'fields',
      label: 'Its fields',
      kind: 'map',
      required: true,
      first: true,
      about: 'Each field by name, with its type.',
      example: { url: { type: 'text' } },
    },
    {
      key: 'help',
      label: 'What it is',
      kind: 'text',
      first: true,
      about: 'What the service is, in a sentence.',
    },
    { ...EXAMPLE, label: 'An example', about: 'How a step or a call uses it.' },
    {
      key: 'name',
      label: 'Its name for people',
      kind: 'text',
      about: 'Its name as the settings panel shows it.',
    },
  ],
  entries: (cwd) => {
    let blocks: ReturnType<typeof settingsBlocks> = [];
    try {
      blocks = settingsBlocks(cwd);
    } catch {}
    return blocks.map((b) => ({
      key: b.key,
      about: b.help ?? '',
      example: b.example ?? '',
      ...(b.builtIn
        ? {}
        : { from: !b.profile || b.profile === 'default' ? 'project' : `profile ${b.profile}`, file: b.file }),
    }));
  },
  ...inMap('services', (v) => v),
  // What a service is, is a part of the profile's own file.
  add: ({ cwd, profile, key, value }) => ({
    via: 'profile services',
    file: writeSettingsBlock(cwd, key, value as never, profile),
  }),
});

const secretEntry = (d: SecretFieldDef): KindEntry => ({
  key: secretFieldKey(d),
  about: d.about ?? '',
  example: d.example ?? '',
});

defineKind({
  id: 'secret field',
  label: 'Secret fields',
  tab: 'definitions',
  about: 'A rule for which fields count as secret, so their values are hidden.',
  keyLabel: 'Its first word',
  page: 'settings.md',
  file: 'src/driver/secret.ts',
  parts: partsOf<Omit<SecretFieldDef, 'usual' | 'replaces' | 'off'>>()(
    {
      key: 'words',
      label: 'Words in its name',
      kind: 'list',
      first: true,
      about: 'A field whose name holds one of these words counts.',
      example: ['pin'],
    },
    { ...ABOUT, label: 'What it counts as secret', about: 'What it counts as secret.' },
    { ...EXAMPLE, label: 'A field it counts', about: 'A field it counts.' },
    {
      key: 'type',
      label: 'Its input type',
      kind: 'text',
      about: 'A field of this input type counts.',
      example: 'password',
    },
    {
      key: 'autocomplete',
      label: 'Its autocomplete',
      kind: 'list',
      about: 'A field with one of these autocomplete values counts.',
    },
    {
      key: 'attribute',
      label: 'Its attributes',
      kind: 'map',
      about: 'A field with these attribute values counts.',
    },
  ),
  entries: () => SECRET_FIELD_DEFAULTS.map(secretEntry),
  ...inList<SecretFieldDef>('secretFields', {
    name: (d) => secretFieldKey(d),
    offItem: (key) => ({ replaces: key, off: true }),
    offOf: (d) => (d.replaces && d.off ? d.replaces : undefined),
    entry: (d) => (d.usual ? undefined : secretEntry(d)),
  }),
  add: ({ cwd, profile, value }) => ({
    via: 'profile secretFields',
    file: writeSecretField(cwd, value, profile),
  }),
});

defineKind({
  id: 'verb way',
  label: "Verbs done this profile's way",
  tab: 'definitions',
  about: "How a profile does a verb: the steps it runs in the verb's place, for every element.",
  keyLabel: 'The verb',
  parts: [
    {
      key: 'value',
      label: 'Done as',
      kind: 'text',
      required: true,
      about: "The steps run in the verb's place.",
      example: 'hover over it, then click it',
    },
  ],
  ...inMap(
    'verbs',
    (v) => v.value,
    (_, v) => ({ about: `Done here as: ${String(v)}`, example: '' }),
  ),
});

/** One text part per system: a system's keys, or where a program is on it. */
const perSystem = (systems: string[], what: string, example: [string, string]): KindPart[] =>
  systems.map((key) => ({
    key,
    label: key,
    kind: 'text' as const,
    about: `${what} on ${key === 'otherwise' ? 'every other system' : key}.`,
    ...(key === example[0] ? { example: example[1] } : {}),
  }));

defineKind({
  id: 'shortcut',
  label: 'Shortcuts',
  tab: 'definitions',
  step: 'name',
  about: 'A keyboard shortcut by name, with its keys on each system.',
  file: 'src/driver/shortcuts.ts',
  parts: perSystem(['mac', 'otherwise'], 'Its keys', ['otherwise', 'Control+Shift+S']),
  entries: () =>
    shortcutList()
      .filter((x) => x.builtIn)
      .map((sc) => ({ key: sc.name, about: keysText(sc.keys), example: `press the "${sc.name}" shortcut` })),
  ...inMap(
    'shortcuts',
    (v) => v,
    (_, v) => ({ about: keysText(v as Record<string, string>), example: '' }),
  ),
});

defineKind({
  id: 'program',
  label: 'Programs',
  tab: 'definitions',
  step: 'name',
  about: 'A desktop program by name, with where it is on each system.',
  file: 'src/steps/apps.ts',
  parts: perSystem(Object.keys(BUILT_IN_PROGRAMS), 'Where it is', ['win32', 'C:/Apps/claims.exe']),
  entries: () => {
    const programs = new Map<string, Record<string, string>>();
    for (const [platform, names] of Object.entries(BUILT_IN_PROGRAMS))
      for (const [name, file] of Object.entries(names))
        programs.set(name, { ...(programs.get(name) ?? {}), [platform]: file });
    return [...programs].map(([key, where]) => ({
      key,
      about: keysText(where),
      example: `open the "${key}" App`,
    }));
  },
  ...inMap(
    'programs',
    (v) => v,
    (_, v) => ({ about: keysText(v as Record<string, string>), example: '' }),
  ),
});

defineKind({
  id: 'tag',
  label: 'Word tags',
  tab: 'definitions',
  about: 'A word tag: what the words carrying it have in common, and whether the step menus offer them.',
  file: 'src/backbone/definitions.ts',
  parts: [],
});

interface CauseItem {
  when?: string;
  cause?: string;
  replaces?: string;
}

defineKind({
  id: 'cause',
  label: 'Possible causes',
  tab: 'definitions',
  about: 'A possible cause shown under a failure: when it applies, and what to say.',
  keyLabel: 'The cause',
  file: 'src/steps/causes.ts',
  parts: partsOf<CauseItem>()(
    {
      key: 'when',
      label: 'When',
      kind: 'text',
      required: true,
      about: 'When it applies: text in the failure, or a condition earlier in the test.',
      example: 'text:Session expired',
    },
    {
      key: 'cause',
      label: 'What to say',
      kind: 'text',
      about: 'The cause, in a sentence; the key when none is given.',
      example: 'The session timed out: sign in again first',
    },
    {
      key: 'replaces',
      label: 'Replaces',
      kind: 'text',
      about: 'The built-in entry it replaces, by its name.',
    },
  ),
  entries: () =>
    BUILTIN_CAUSES.filter((x) => x.id).map((c) => ({
      key: c.id!,
      about: c.cause,
      example: `when ${c.when}`,
    })),
  ...inList<CauseItem>('causes', {
    name: (c) => String(c.replaces ?? c.cause ?? ''),
    offItem: (key) => ({ replaces: key, when: '', cause: 'off' }),
    offOf: (c) => (c.replaces && /^off$/i.test(String(c.cause ?? '').trim()) ? c.replaces : undefined),
    entry: (c) => ({
      key: c.replaces ?? String(c.cause ?? ''),
      about: String(c.cause ?? ''),
      example: `when ${c.when ?? ''}`,
    }),
  }),
  add: async ({ call, key, value, inProfile }) => {
    const r = await call('settings.set', {
      key: 'causes',
      append: true,
      value: { ...value, cause: value.cause ?? key },
      ...inProfile,
    });
    return { via: 'settings.set', ...(typeof r.file === 'string' ? { file: r.file } : {}) };
  },
});

// ---------- what a template and a query are written with ----------

defineKind({
  id: 'reserved value',
  label: 'Reserved values',
  tab: 'definitions',
  about: 'A reserved object, in capitals: read in a template as {{$NAME.path}}, never clashing with data.',
  file: 'src/template/reserved.ts',
  parts: [],
  entries: () =>
    builtInReserved().map((r) => ({
      key: `$${r.name}`,
      about: r.help,
      example: `{{$${r.name}.${r.example}}}`.replace('.[', '['),
      group: r.kind,
    })),
});

defineKind({
  id: 'template function',
  label: 'Template functions',
  tab: 'definitions',
  about: "A function a template may call, as $name(...), beside JSONata's own.",
  file: 'src/template/resolve.ts',
  parts: [],
  entries: () => functionEntries(),
});

defineKind({
  id: 'source',
  label: 'Sources',
  tab: 'definitions',
  about: 'Where a template reads a value from by a prefix: {{env: HOME}}.',
  file: 'src/template/resolve.ts',
  parts: [],
  entries: () => sourceEntries(),
});

defineKind({
  id: 'hint kind',
  label: 'Kinds of hint',
  tab: 'definitions',
  about: 'A kind of hint the editor gives on steps in order; a hint never stops a step.',
  file: 'src/steps/hints.ts',
  parts: [],
  entries: () =>
    hintKinds().map((h) => ({
      key: h.id,
      about: h.about,
      example: `npx playblocks hints "<step>" "<step>" --off ${h.id}`,
    })),
});

defineKind({
  id: 'query operand',
  label: 'Kinds of query operand',
  tab: 'definitions',
  about: 'A way a query names elements: by a description, a role, text, a selector …',
  file: 'src/select/operands.ts',
  parts: [],
  entries: () => OPERANDS.map((o) => ({ key: o.kind, about: o.about, example: o.example, group: o.cost })),
});

defineKind({
  id: 'error code',
  label: 'Error codes',
  about: 'The code of an error in a reply: what went wrong, and whether trying again may work.',
  file: 'src/registry/errors.ts',
  parts: [],
  entries: () =>
    Object.entries(ERROR_CODES).map(([key, e]) => ({
      key,
      about: `${e.msg[0].toUpperCase()}${e.msg.slice(1)}. ${e.retry ? 'Trying again may work.' : 'Trying the same call again gives the same error.'}`,
      example: JSON.stringify({ ok: false, err: { code: key, msg: e.msg, retry: e.retry } }),
    })),
});

defineKind({
  id: 'operation',
  label: 'Operations',
  about: 'A command: the same operation on the CLI, MCP, the Workbench and in code.',
  page: 'operations.md',
  parts: [],
});

/** The sections a profile's entries may name (`types:Button`), each with its kind. */
export function entrySections(): { section: string; kind: string }[] {
  return kinds()
    .filter((k) => k.section && (KEYED_SECTIONS as readonly string[]).includes(k.section))
    .map((k) => ({ section: k.section!, kind: k.id }));
}
