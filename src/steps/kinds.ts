// The kinds of definition PlayBlocks ships, each made once with `defineKind`: what it is, where it
// is listed, what a definition of it is made of and where its entries come from. A project's own
// definitions are files of its profiles, the same for every kind (`profilefiles.ts` reads them,
// `defs.add` writes one), so a kind says nothing of where they are. The named exceptions say how they
// are kept: settings, signals and whenever rows, which any block may set, are on the profile's block,
// and element types and value types in the selector files. The profile editor's form, `defs.add`,
// `defs.change`, `grammar.words` and the reference pages read these and nothing else. A run knows
// every kind there is, so the few whose shipped definitions live in a module above this one, which only
// the tools load (`tools`), are made here too, and that module says the rest (`moreOfKind`).
import {
  DEFINITIONS,
  type Definitions,
  KINDS,
  SLOT_KINDS,
  type TagDef,
  type TemplateDef,
} from '../backbone/index.ts';
import {
  builtOn,
  ICON_MEANINGS,
  TYPE_META,
  TYPE_PARTS,
  type Variants,
  variantList,
} from '../element-types/index.ts';
import { SECRET_FIELD_DEFAULTS, type SecretFieldDef, shippedShortcuts } from '../driver/index.ts';
import { MEMBER_PARTS, VALUE_PARTS } from '../lexicon/index.ts';
import { DEFAULT_SIGNALS, type SignalDef } from '../records/index.ts';
import {
  defineKind,
  ERROR_CODES,
  type KindDef,
  type KindEntry,
  type KindKeeping,
  type KindPart,
  type KindWrite,
  PbError,
  SHARED_PARTS,
  type Written,
} from '../registry/index.ts';
import { OPERANDS } from '../select/index.ts';
import {
  addWheneverLine,
  DEFAULT_ROWS,
  profileRows,
  removeWheneverLine,
  settingEntries,
} from '../settings/index.ts';
import { builtInReserved, functionEntries, sourceEntries } from '../template/index.ts';
import { BUILTIN_CAUSES } from './causes.ts';
import { typePartsHere } from './core.ts';
import { parseSentence } from './grammar.ts';
import { hintKinds } from './hints.ts';
import { BUILT_IN_PROGRAMS } from './programs.ts';
import { REPORTPORTAL, type ServiceDef, serviceProblem } from './settingsblocks.ts';
import { ABOUT, EXAMPLE, partsOf, wordKind } from './wordkinds.ts';

type Change = Omit<KindWrite, 'value'>;
type WordKind = Definitions['kinds'][number];

/** A key block as text: "mac Meta+A, otherwise Control+A". */
function keysText(keys: Record<string, string | undefined>): string {
  return Object.entries(keys)
    .filter(([k, v]) => v && !SHARED_PARTS.some((p) => p.key === k))
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
}

// ---------- the kinds a profile's block keeps ----------

/**
 * A kind kept as a map of the profile's block (`signals: { … }`): an entry is written under its name,
 * "off" there switches the one of that name off, and taking the name out gives the one from above
 * again.
 */
const onBlock = (
  section: string,
  own?: (key: string, value: unknown) => Omit<KindEntry, 'key'>,
): KindKeeping & { off: NonNullable<KindKeeping['off']> } => ({
  section,
  add: async ({ call, key, value, inProfile }: KindWrite): Promise<Written> => {
    const r = await call('settings.set', { key: section, entry: key, value, ...inProfile });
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

/** The definition PlayBlocks ships under a name, any case, without the name itself. */
const named =
  <T extends object, K extends keyof T & string>(list: readonly T[], by: K) =>
  (key: string): Record<string, unknown> | undefined => {
    const x = list.find((d) => String(d[by]).toLowerCase() === key.toLowerCase());
    if (!x) return undefined;
    const { [by]: _name, ...parts } = x;
    return parts;
  };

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
  'map-member': 'map',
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
  page: 'element-types.md',
  parts: typeKindParts(TYPE_PARTS),
  names: ['plural', 'aliases', 'formsConfirmed'],
  // A type lies in a selector file, which holds each name once by itself.
  keeps: {
    over: true,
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
      await c.call('categories.reset', { name: c.key, ...c.inProfile });
      return { via: 'categories.reset' };
    },
  },
};

const VALUE_TYPE_KIND: Partial<KindDef> = {
  label: 'Value types',
  said: 'value type',
  tab: 'words',
  group: 'Things',
  colour: 'value',
  about: 'A value type: a kind of value, written as a literal, read and compared.',
  page: 'value-types.md',
  parts: tableParts(VALUE_PARTS, ['about', 'writings', 'reads']),
  // A value type lies in the value types file, which holds each name once by itself.
  keeps: {
    add: async ({ call, key, value, inProfile }) => {
      const r = await call('valuetypes.save', { ...value, name: key, ...inProfile });
      return { via: 'valuetypes.save', ...(typeof r.file === 'string' ? { file: r.file } : {}) };
    },
    inherit: async (c) => {
      await c.call('valuetypes.remove', { name: c.key, ...c.inProfile });
      return { via: 'valuetypes.remove' };
    },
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
  // What a type or a value type is made of is its own, not a word's.
  type: { ...TYPE_KIND, check: undefined, shipped: undefined },
  valuetype: { ...VALUE_TYPE_KIND, check: undefined, shipped: undefined, names: undefined },
  state: STATE_KIND,
  // A member is defined with the type it is a part of (its `members`), never by itself.
  member: {
    program: true,
    parts: tableParts(
      MEMBER_PARTS.map((p) => ({ ...p, kind: 'text' })),
      ['read', 'kind', 'about'],
    ),
    shipped: undefined,
    names: undefined,
  },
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
      required: true,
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
  shipped: named(DEFINITIONS.kinds, 'id'),
});

/** What a template makes that no other does, beside the definition the grammar has of it. */
interface Within {
  within?: string | string[];
}

defineKind({
  id: 'template',
  label: 'Templates',
  tab: 'definitions',
  about: 'What may stand next to what in a step, in what order: a pairing of kinds.',
  page: 'grammar-backbone.md',
  parts: partsOf<Omit<TemplateDef, 'id'> & Within>()(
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
    {
      key: 'within',
      label: 'What it makes is a',
      kind: 'any',
      about:
        'For a thing only this template makes: what it is a narrower kind of, so a slot for that takes it.',
      example: 'Value',
    },
  ),
  shipped: named(DEFINITIONS.templates, 'id'),
  // What is done is always a verb's to say, so nothing would do what such a template reads.
  check: (_key, parts) =>
    parts !== 'off' && parts.makes === 'Action' && parts.boundTo !== 'verb'
      ? "a template that makes an Action is filled by a verb (boundTo: 'verb'): words of its own do nothing, and a verb of the project's says the steps it runs (its `way`)"
      : undefined,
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
      key: 'names',
      label: 'The icon names',
      kind: 'list',
      required: true,
      adds: true,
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
  says: ({ names }) => `Icon names: ${(names as string[]).join(', ')}`,
  shipped: (key) => (Object.hasOwn(ICON_MEANINGS, key) ? { names: ICON_MEANINGS[key].names } : undefined),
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
  keeps: {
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
  keeps: onBlock('signals', (key, v) => signalEntry(key, v as SignalDef)),
});

/** Whether a text is a whenever line, as the grammar reads it. */
function isWheneverLine(line: string): boolean {
  try {
    return !!parseSentence(line).actions[0]?.whenever;
  } catch {
    return false;
  }
}
const rowsOnBlock = onBlock('whenever');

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
  keeps: {
    ...rowsOnBlock,
    // A trigger is a whenever line: standalone in the profile's body, it reaches wherever the profile is in force.
    lines: (cwd, profile) =>
      profileRows(cwd, profile, (line) =>
        isWheneverLine(line)
          ? { key: line, about: "A whenever line of the profile's body.", example: line }
          : undefined,
      ),
    // PlayBlocks' rows have names, which a block switches; a line has none, and is taken out where it stands.
    off: (c) => {
      if (isWheneverLine(c.key))
        throw new PbError('E_INPUT', `a whenever line has no name to switch it off by: ${c.key}`, {
          possibleCause:
            'this may be a line to take back in the profile that gives it (--action inherit), or to leave out there',
        });
      return rowsOnBlock.off(c);
    },
    inherit: (c) => {
      const file = removeWheneverLine(c.cwd, c.profile, c.key);
      if (file) return { via: 'profile body', file };
      if (isWheneverLine(c.key))
        throw new PbError('E_NOT_FOUND', `${c.profile} gives no such whenever line: ${c.key}`);
      return rowsOnBlock.inherit(c);
    },
    add: ({ cwd, profile, key }) => {
      if (!isWheneverLine(key))
        throw new PbError('E_INPUT', `a trigger is a whenever line: ${key}`, {
          possibleCause:
            'the key may not read as one: whenever <condition>, <step> (whenever the page loads, log "loaded")',
        });
      return { via: 'profile body', file: addWheneverLine(cwd, profile, key) };
    },
  },
});

defineKind({
  id: 'service',
  label: 'Services',
  tab: 'definitions',
  about: 'A settings block for a service the project uses, with typed fields.',
  page: 'settings.md',
  file: 'src/steps/settingsblocks.ts',
  parts: partsOf<ServiceDef>()(
    {
      key: 'fields',
      label: 'Its fields',
      kind: 'map',
      first: true,
      about: 'Each field by name, with its type, its help, its default and whether it is secret.',
      example: { url: { type: 'text' } },
    },
    { ...ABOUT, label: 'What it is', about: 'What the service is, in a sentence.' },
    { ...EXAMPLE, label: 'An example', about: 'How a step or a call uses it.' },
    {
      key: 'name',
      label: 'Its name for people',
      kind: 'text',
      about: 'Its name as the settings panel shows it.',
    },
    {
      key: 'address',
      label: 'Its address',
      kind: 'text',
      about: 'For its health check: the address that must answer.',
      example: 'https://example.com/health',
    },
    {
      key: 'calls',
      label: 'Its calls',
      kind: 'list',
      about: 'For its health check: the calls, by key, that must answer without an error.',
    },
  ),
  entries: () => [
    { key: REPORTPORTAL.key, about: REPORTPORTAL.about ?? '', example: REPORTPORTAL.example ?? '' },
  ],
  check: serviceProblem,
});

/** A definition of which fields count as secret, as the parts a project writes. */
type SecretField = Omit<SecretFieldDef, 'usual'>;

defineKind({
  id: 'secret field',
  label: 'Secret fields',
  tab: 'definitions',
  about: 'A rule for which fields count as secret, so their values are hidden.',
  page: 'settings.md',
  file: 'src/driver/secret.ts',
  parts: partsOf<SecretField>()(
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
  entries: () =>
    SECRET_FIELD_DEFAULTS.map((d) => ({ key: d.usual!, about: d.about ?? '', example: d.example ?? '' })),
  check: (key, parts) => {
    if (parts === 'off') return undefined;
    if (SECRET_FIELD_DEFAULTS.some((d) => d.usual === key))
      return `the rule "${key}" is PlayBlocks' own: it is switched off, and a rule of the project's has a name of its own`;
    for (const [name, pattern] of Object.entries((parts.attribute ?? {}) as Record<string, string>))
      try {
        new RegExp(pattern, 'i');
      } catch (e) {
        return `the pattern of its attribute "${name}" is no regular expression: ${(e as Error).message}`;
      }
    return ['words', 'type', 'autocomplete', 'attribute'].some((k) => parts[k] !== undefined) ||
      parts.above !== undefined
      ? undefined
      : 'it says no field: words in its name, its input type, its autocomplete or its attributes';
  },
});

defineKind({
  id: 'verb way',
  label: "Verbs done this profile's way",
  tab: 'definitions',
  about: "How a profile does a verb: the steps it runs in the verb's place, for every element.",
  keyLabel: 'The verb',
  parts: [
    {
      key: 'way',
      label: 'Done as',
      kind: 'text',
      required: true,
      first: true,
      about: "The steps run in the verb's place, one line or several, `it` what it acts on.",
      example: 'hover over it, then click it',
    },
  ],
  says: ({ way }) => `Done here as: ${String(way)}`,
  check: (key) =>
    DEFINITIONS.words.some((w) => w.kind === 'verb' && w.key === key)
      ? undefined
      : `\`${key}\` is no verb of PlayBlocks': a verb of the project's own says its way in its own definition`,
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

/** One that says nothing for any system says nothing at all. */
const someSystem = (parts: Record<string, unknown>, what: string): string | undefined =>
  Object.keys(parts).some((k) => !SHARED_PARTS.some((p) => p.key === k)) || parts.above !== undefined
    ? undefined
    : `it gives no ${what} for any system`;

defineKind({
  id: 'shortcut',
  label: 'Shortcuts',
  tab: 'definitions',
  step: 'name',
  about: 'A keyboard shortcut by name, with its keys on each system.',
  file: 'src/driver/shortcuts.ts',
  parts: perSystem(['mac', 'windows', 'linux', 'otherwise'], 'Its keys', ['otherwise', 'Control+Shift+S']),
  entries: () =>
    shippedShortcuts().map((sc) => ({
      key: sc.name,
      about: keysText(sc.keys),
      example: `press "${sc.name}"`,
    })),
  says: (keys) => keysText(keys as Record<string, string>),
  shipped: (key) => {
    const sc = shippedShortcuts().find((x) => x.name.toLowerCase() === key.toLowerCase());
    return sc && { ...sc.keys };
  },
  check: (_key, parts) => (parts === 'off' ? undefined : someSystem(parts, 'keys')),
});

/** The programs PlayBlocks knows by name, each with where it is on each system. */
function shippedPrograms(): Map<string, Record<string, string>> {
  const programs = new Map<string, Record<string, string>>();
  for (const [platform, names] of Object.entries(BUILT_IN_PROGRAMS))
    for (const [name, file] of Object.entries(names))
      programs.set(name, { ...(programs.get(name) ?? {}), [platform]: file });
  return programs;
}

defineKind({
  id: 'program',
  label: 'Programs',
  tab: 'definitions',
  step: 'name',
  about: 'A desktop program by name, with where it is on each system.',
  file: 'src/steps/apps.ts',
  parts: perSystem(Object.keys(BUILT_IN_PROGRAMS), 'Where it is', ['win32', 'C:/Apps/claims.exe']),
  entries: () =>
    [...shippedPrograms()].map(([key, where]) => ({
      key,
      about: keysText(where),
      example: `open the "${key}" App`,
    })),
  says: (where) => keysText(where as Record<string, string>),
  shipped: (key) => shippedPrograms().get(key.toLowerCase()),
  check: (_key, parts) => (parts === 'off' ? undefined : someSystem(parts, 'place')),
});

defineKind({
  id: 'tag',
  label: 'Word tags',
  tab: 'definitions',
  about: 'A word tag: what the words carrying it have in common, and whether the step menus offer them.',
  file: 'src/backbone/definitions.ts',
  parts: partsOf<Omit<TagDef, 'locked' | 'hidden' | 'of' | 'open'> & { words?: string[] }>()(
    {
      ...ABOUT,
      label: 'What its words have in common',
      about: 'What the words that carry it have in common.',
    },
    {
      key: 'menus',
      label: 'The step menus offer its words',
      kind: 'flag',
      first: true,
      about: 'Whether the step menus offer the words that carry it; a line that writes one reads either way.',
    },
    {
      key: 'verbs',
      label: "Verbs done the tag's way",
      kind: 'map',
      adds: true,
      about: 'Verbs done its own way on a thing that carries it: each verb with the steps it runs.',
      example: { click: 'hover over it, then click it' },
    },
    {
      key: 'words',
      label: 'The words that carry it',
      kind: 'list',
      adds: true,
      about: 'Words that carry it, beside those whose own definition says so.',
      example: ['Price Tag'],
    },
  ),
  shipped: (key) => {
    const t = DEFINITIONS.tags?.[key];
    return t && !t.hidden ? { ...t } : undefined;
  },
  check: (key, parts) =>
    DEFINITIONS.tags?.[key]?.locked
      ? `PlayBlocks locks the tag "${key}"`
      : parts === 'off'
        ? 'a tag is never switched off: `menus: false` takes its words out of the menus'
        : undefined,
});

interface CauseItem {
  when: string;
  cause: string;
}

defineKind({
  id: 'cause',
  label: 'Possible causes',
  tab: 'definitions',
  about: 'A possible cause shown under a failure: when it applies, and what to say.',
  file: 'src/steps/causes.ts',
  parts: partsOf<CauseItem>()(
    {
      key: 'when',
      label: 'When',
      kind: 'text',
      required: true,
      first: true,
      about: 'When it applies: text in the failure, or a condition earlier in the test.',
      example: 'text:Session expired',
    },
    {
      key: 'cause',
      label: 'What to say',
      kind: 'text',
      required: true,
      first: true,
      about: 'The cause, in a sentence.',
      example: 'The session timed out: sign in again first',
    },
  ),
  entries: () =>
    BUILTIN_CAUSES.map((c) => ({
      key: c.id,
      about: c.cause,
      example: `when ${c.when}`,
    })),
  says: ({ cause }) => String(cause),
  shipped: named(BUILTIN_CAUSES, 'id'),
});

defineKind({
  id: 'attention rule',
  tools: true,
  label: 'Attention rules',
  tab: 'definitions',
  about:
    'A rule for what calls for attention, in the glance and in a reply: a row of the event stream (`when`) or something on the page (`page`), why, and how it ranks.',
  file: 'src/agent/attention.ts',
  parts: [
    {
      key: 'when',
      label: 'A row it points out',
      kind: 'map',
      first: true,
      about:
        'What it tests on a row of the event stream: its kind, sub, code, codePrefix, and level or worse.',
      example: { kind: 'net', sub: 'failed' },
    },
    {
      key: 'page',
      label: 'What it looks for on the page',
      kind: 'map',
      first: true,
      about:
        'One of these: `roles` (an alert, a status), `over` (laid over the page), `thing` (a query), `words` (a text that says one of them), `turned` (a text that took that colour).',
      example: { words: ['out of stock'] },
    },
    {
      key: 'reason',
      label: 'Why',
      kind: 'text',
      required: true,
      first: true,
      about: 'What it says when it points something out.',
      example: 'the shop ran out',
    },
    {
      key: 'rank',
      label: 'How loud it is',
      kind: 'choice',
      values: ['error', 'warning', 'success', 'info'],
      about: 'How it ranks; without it, by the severity the message itself shows.',
    },
    { key: 'gone', label: 'When it goes', kind: 'text', about: 'What it says when the thing goes.' },
    {
      key: 'on',
      label: 'It is on',
      kind: 'flag',
      about: 'Whether it points anything out; on unless it says not.',
    },
  ],
  says: ({ reason }) => String(reason),
});

// ---------- the Workbench's own ----------

const HELP = { key: 'help', label: 'What it is', kind: 'text', required: true, first: true } as const;

defineKind({
  id: 'block',
  tools: true,
  label: 'Blocks',
  about:
    'A whole block the Workbench canvas offers, in its group of the block catalog, drawn in its colour role.',
  page: 'workbench.md',
  parts: [
    {
      key: 'name',
      label: 'Name',
      kind: 'text',
      required: true,
      first: true,
      about: 'Its plain name.',
      example: 'message',
    },
    { ...HELP, about: 'What it is: the words it shows on hover and in the tutorials.' },
    {
      key: 'group',
      label: 'Group',
      kind: 'text',
      required: true,
      about: 'The group of the block catalog it is listed in.',
      example: 'actions',
    },
    {
      key: 'role',
      label: 'Colour role',
      kind: 'text',
      required: true,
      about: 'The colour role it is drawn in, by its name without `--role-`.',
      example: 'log',
    },
  ],
  says: ({ help }) => String(help),
});

defineKind({
  id: 'style',
  tools: true,
  label: 'Styles',
  about:
    'A visual style of the Workbench with its meaning: how a value shows where it comes from, how a block shows a fact about itself, and each colour role (its colour is a variable of the role sheet, site/roles.css).',
  page: 'workbench.md',
  parts: [
    {
      key: 'label',
      label: 'Label',
      kind: 'text',
      required: true,
      first: true,
      about: 'Its name for people.',
      example: 'From a file',
    },
    { ...HELP, label: 'Meaning', about: 'What it says about the block or the value.' },
    { key: 'look', label: 'How it looks', kind: 'text', about: 'A style of a block: its look, in words.' },
    { key: 'glyph', label: 'Mark', kind: 'text', about: 'A style of a value: the mark beside it.' },
    {
      key: 'dash',
      label: 'Dash',
      kind: 'text',
      about: 'A style of a value: the dash of its edge, as SVG writes it.',
      example: '6 3',
    },
    { key: 'width', label: 'Width', kind: 'number', about: 'A style of a value: the width of its edge.' },
  ],
  says: ({ label, help }) => `${String(label)}: ${String(help)}`,
});

defineKind({
  id: 'command',
  tools: true,
  label: 'Commands',
  about:
    'A command of the Workbench window: a menu item, a shortcut and a palette entry, with the operation behind it.',
  page: 'workbench.md',
  parts: [
    {
      key: 'title',
      label: 'Title',
      kind: 'text',
      required: true,
      first: true,
      about: 'Its name in the menu and the palette.',
    },
    { key: 'menu', label: 'Menu', kind: 'text', required: true, about: 'The menu it is listed in.' },
    { key: 'op', label: 'Operation', kind: 'text', required: true, about: 'The operation behind it.' },
    {
      key: 'click',
      label: 'Clicks',
      kind: 'text',
      about: 'The control of the window it clicks, by selector. A command has this or `do`.',
      example: '#save',
    },
    {
      key: 'do',
      label: 'Does',
      kind: 'text',
      about: "The named action of the window's shell it does.",
      example: 'focus:chat',
    },
    {
      key: 'shortcut',
      label: 'Shortcut',
      kind: 'text',
      about: 'Its key; a person may change it for themselves.',
      example: 'Ctrl+Shift+L',
    },
  ],
  says: ({ title, menu, op }) => `${String(title)} (${String(menu)}): through ${String(op)}.`,
});

// ---------- what a template and a query are written with ----------

defineKind({
  id: 'reserved value',
  program: true,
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
  program: true,
  label: 'Template functions',
  tab: 'definitions',
  about: "A function a template may call, as $name(...), beside JSONata's own.",
  file: 'src/template/resolve.ts',
  parts: [],
  entries: () => functionEntries(),
});

defineKind({
  id: 'source',
  program: true,
  label: 'Sources',
  tab: 'definitions',
  about: 'Where a template reads a value from by a prefix: {{env: HOME}}.',
  file: 'src/template/resolve.ts',
  parts: [],
  entries: () => sourceEntries(),
});

defineKind({
  id: 'hint kind',
  program: true,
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
  program: true,
  label: 'Kinds of query operand',
  tab: 'definitions',
  about: 'A way a query names elements: by a description, a role, text, a selector …',
  file: 'src/select/operands.ts',
  parts: [],
  entries: () => OPERANDS.map((o) => ({ key: o.kind, about: o.about, example: o.example, group: o.cost })),
});

defineKind({
  id: 'slot kind',
  program: true,
  label: 'Kinds of slot',
  tab: 'definitions',
  about:
    "A way a slot says what may fill it, in front of its colon (`'number: {{x}}'`): what a function's parameter takes and what a definition gives back are written the same way.",
  file: 'src/backbone/slots.ts',
  parts: [],
  entries: () => SLOT_KINDS,
});

defineKind({
  id: 'error code',
  program: true,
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
  program: true,
  label: 'Operations',
  about: 'A command: the same operation on the CLI, MCP, the Workbench and in code.',
  page: 'operations.md',
  parts: [],
});
