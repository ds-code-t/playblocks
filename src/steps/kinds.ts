// The kinds of definition PlayBlocks ships, each made once with `defineKind`: what it is, where it
// is listed, what a definition of it is made of and where its entries come from. A project's own
// definitions are files of its profiles, the same for every kind (`profilefiles.ts` reads them,
// `defs.add` writes one), so a kind says nothing of where they are. The named exceptions say how they
// are kept: settings, signals and whenever rows, which any block may set, are on the profile's block.
// The profile editor's form, `defs.add`,
// `defs.change`, `grammar.words` and the reference pages read these and nothing else. A run knows
// every kind there is, so the few whose shipped definitions live in a module above this one, which only
// the tools load (`tools`), are made here too, and that module says the rest (`moreOfKind`).
import {
  ABOUT,
  customKey,
  customStepsWritten,
  DEFINITIONS,
  EXAMPLE,
  KINDS,
  SLOT_KINDS,
  type TagDef,
  TEMPLATE_PARTS,
  WORD_KIND_PARTS,
} from '../backbone/index.ts';
import {
  checkTypeName,
  ICON_MEANINGS,
  keptType,
  lacksRule,
  shippedType,
  TYPE_PARTS,
  typeOf,
  wrongTypePart,
} from '../element-types/index.ts';
import { SECRET_FIELD_DEFAULTS, type SecretFieldDef, shippedShortcuts } from '../driver/index.ts';
import { MEMBER_PARTS, shippedValueType, VALUE_CODE_PARTS, VALUE_PARTS } from '../lexicon/index.ts';
import { DEFAULT_SIGNALS, type SignalDef } from '../records/index.ts';
import {
  defineKind,
  ERROR_CODES,
  isCode,
  type KindDef,
  type KindEntry,
  type KindKeeping,
  type KindPart,
  type KindWrite,
  LEVELS,
  partsOf,
  PbError,
  SHARED_PARTS,
  type Written,
} from '../registry/index.ts';
import { OPERANDS, parseQuery, SELECTOR_NAME } from '../select/index.ts';
import { rolesLike } from '../snapshot/index.ts';
import {
  addWheneverLine,
  DEFAULT_ROWS,
  profileRows,
  removeWheneverLine,
  settingEntries,
  SETTINGS_DEFAULTS,
} from '../settings/index.ts';
import {
  builtInReserved,
  functionEntries,
  hasReference,
  onlyReference,
  sourceEntries,
  unreadReferences,
} from '../template/index.ts';
import { BUILTIN_CAUSES } from './causes.ts';
import { typePartsHere } from './core.ts';
import { CUSTOM_STEP, customLine, customStepProblem, USUAL_LEVEL } from './customstep.ts';
import { functionProblem } from './functions.ts';
import { parseSentence } from './grammar.ts';
import { chainTo, profileFolders, profileSettings } from './profilefiles.ts';
import { hintKinds } from './hints.ts';
import { parseKeys } from './keys.ts';
import { BUILT_IN_PROGRAMS } from './programs.ts';
import { REPORTPORTAL, type ServiceDef, serviceProblem } from './settingsblocks.ts';
import { valueTypeProblem } from './valuetypedef.ts';
import { wordKind } from './wordkinds.ts';

type Change = Omit<KindWrite, 'value'>;

/** The example of a definition that a line says, asked for beside its other parts. */
const SAID_IN_A_LINE = {
  key: 'example',
  label: 'An example line',
  kind: 'text',
  about: 'A line that uses it.',
  reads: 'line',
} as const satisfies KindPart;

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

/** The parts of an element type or a value type as a kind's parts: each top-level key once. `place`: those of one place (how a type is found), and `rests` those that rest on it. */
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
  place: string[] = [],
  rests: string[] = [],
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
      ...(key === 'example' ? { reads: 'line' as const } : {}),
      ...(place.includes(key) ? { place: place[0] } : {}),
      ...(rests.includes(key) ? { rests: place[0] } : {}),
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
      ['query', 'roles', 'css', 'textOnly'],
      ['innermost', 'round'],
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
  apart: true,
  shipped: shippedType,
  kept: keptType,
  check: (key, parts) => {
    try {
      // A type PlayBlocks ships is given again by its own name; a new one's is checked.
      if (!shippedType(key)) checkTypeName(key);
    } catch (e) {
      return (e as Error).message;
    }
    const wrong = parts === 'off' ? undefined : wrongTypePart(parts);
    if (wrong) return wrong;
    return parts !== 'off' && parts.above === undefined && lacksRule(key, typeOf(parts))
      ? 'it says nothing of how it is found: a query, roles, a css selector or variants'
      : undefined;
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
  parts: [
    ...tableParts(VALUE_PARTS, ['about', 'writings', 'reads']),
    {
      key: 'example',
      label: 'An example',
      kind: 'text',
      about: 'A value of it as people write one, or a line that says one.',
      reads: 'value',
    },
    ...VALUE_CODE_PARTS.map(({ key, label, about }) => ({
      key,
      label,
      about,
      kind: 'code' as const,
      runs: true as const,
    })),
  ],
  names: ['plural'],
  apart: true,
  shipped: (key) => {
    const known = new Set([
      ...VALUE_PARTS.map((p) => p.key.split('.')[0]),
      ...VALUE_CODE_PARTS.map((p) => p.key),
    ]);
    const parts = shippedValueType(key);
    return parts && Object.fromEntries(Object.entries(parts).filter(([k]) => known.has(k)));
  },
  check: valueTypeProblem,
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
  type: TYPE_KIND,
  valuetype: VALUE_TYPE_KIND,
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
  parts: WORD_KIND_PARTS,
  shipped: named(DEFINITIONS.kinds, 'id'),
});

defineKind({
  id: 'template',
  label: 'Templates',
  tab: 'definitions',
  about: 'What may stand next to what in a step, in what order: a pairing of kinds.',
  page: 'grammar-backbone.md',
  parts: TEMPLATE_PARTS,
  shipped: named(DEFINITIONS.templates, 'id'),
  // What is done is a verb's to say, or PlayBlocks' own for a template of its own (a custom step's), so
  // nothing would do what another such template reads.
  check(key, parts) {
    if (parts === 'off' || key === 'action.custom') return undefined;
    // Given over the one above, what it does not say is that one's; a project's own was asked as it was made.
    const over = parts.above === undefined ? {} : DEFINITIONS.templates.find((t) => t.id === key);
    const { makes, boundTo } = { ...over, ...parts } as { makes?: string; boundTo?: string };
    return makes === 'Action' && boundTo !== 'verb' && (over || boundTo !== undefined)
      ? "a template that makes an Action is filled by a verb (boundTo: 'verb'): words of its own do nothing, and a verb of the project's says the steps it runs (its `way`)"
      : undefined;
  },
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
    SAID_IN_A_LINE,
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
  keeps: {
    ...onBlock('signals', (key, v) => signalEntry(key, v as SignalDef)),
    definition: async (c) => signalHere(c),
  },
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

/** A signal as a profile has it, the innermost that gives it, or as PlayBlocks does. */
function signalHere({ cwd, profile, key }: Change): Record<string, unknown> {
  const chain = profileFolders(cwd).some((n) => n.toLowerCase() === profile.toLowerCase())
    ? chainTo(cwd, profile)
    : [];
  for (const n of chain.reverse()) {
    const given = (profileSettings(cwd, n).signals as Record<string, unknown> | undefined)?.[key];
    if (given === 'off') throw new PbError('E_NOT_FOUND', `the signal "${key}" is switched off in ${n}`);
    if (given && typeof given === 'object') return { ...given };
  }
  return { ...DEFAULT_SIGNALS[key] };
}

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
    // A line is all there is of it: a copy is the same line again.
    definition: async ({ key }) => {
      if (isWheneverLine(key)) return {};
      throw new PbError('E_INPUT', `the whenever row "${key}" is PlayBlocks' own, and none is copied`, {
        possibleCause:
          'this may be one to switch on or off by its name, or one to write a line of its own for (whenever <condition>, <step>)',
      });
    },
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
      steps: true,
      required: true,
      first: true,
      about: "The steps run in the verb's place, one line or several, `it` what it acts on.",
      example: 'hover over it, then click it',
    },
    SAID_IN_A_LINE,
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

/** The system a shortcut names a key for that there is none of, and why; one a template gives is known when it is pressed. */
function noKeys(parts: Record<string, unknown>): string | undefined {
  for (const [system, keys] of Object.entries(parts)) {
    if (typeof keys !== 'string' || SHARED_PARTS.some((p) => p.key === system) || hasReference(keys))
      continue;
    try {
      parseKeys(keys);
    } catch (e) {
      return `"${system}" is no keys: ${(e as Error).message}`;
    }
  }
  return undefined;
}

defineKind({
  id: 'user',
  label: 'Users',
  tab: 'definitions',
  step: 'name',
  about:
    'Someone the steps act as, by name. A user is information only (a role, an address, a login): naming one opens no browser and logs in nowhere.',
  apart: true,
  parts: [
    { ...ABOUT, label: 'Who it is', about: 'Who it is, in a sentence.' },
    { ...EXAMPLE, about: 'A step that names the user.' },
    {
      key: 'values',
      label: 'What is known of the user',
      kind: 'code',
      adds: true,
      first: true,
      about:
        "What is known of the user, each value by its name, read as {{$USER.email}} while the steps act as them: written here, one reference to a map of data ('{{users.bob}}'), or code that gives one, with its own caching (`cache.oncePerTest(async () => …)`). A value of the map may be code too.",
      example: { role: 'admin', email: 'alice@example.com' },
    },
  ],
  says: ({ values }) =>
    typeof values === 'string'
      ? `What ${values} holds.`
      : values && typeof values === 'object' && !isCode(values)
        ? `Known: ${Object.keys(values).join(', ')}.`
        : '',
  check: (key, parts) => {
    if (key === SETTINGS_DEFAULTS.user)
      return `no user is called "${key}": it is the person running the test, who is no user`;
    if (!key.trim() || hasReference(key))
      return `"${key}" is no name of a user: it is text, with no reference`;
    const values = parts === 'off' ? undefined : parts.values;
    const [unread] = textsIn(values).flatMap(unreadReferences);
    if (unread) return `what is known of the user cannot be read: {{${unread.raw}}} (${unread.why})`;
    return values === undefined ||
      isCode(values) ||
      (typeof values === 'string' && onlyReference(values) !== undefined) ||
      (!!values && typeof values === 'object' && !Array.isArray(values))
      ? undefined
      : `"values" is a map, one reference to a map ('{{users.bob}}'), or code that gives one, not ${JSON.stringify(values)}`;
  },
});

defineKind({
  id: 'shortcut',
  label: 'Shortcuts',
  tab: 'definitions',
  step: 'name',
  about: 'A keyboard shortcut by name, with its keys on each system.',
  file: 'src/driver/shortcuts.ts',
  parts: [
    ...perSystem(['mac', 'windows', 'linux', 'otherwise'], 'Its keys', ['otherwise', 'Control+Shift+S']),
    SAID_IN_A_LINE,
  ],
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
  check: (_key, parts) => (parts === 'off' ? undefined : (someSystem(parts, 'keys') ?? noKeys(parts))),
});

/** Every text in a value, at any depth; code has none. */
function textsIn(v: unknown): string[] {
  if (typeof v === 'string') return [v];
  return v && typeof v === 'object' && !isCode(v) ? Object.values(v).flatMap(textsIn) : [];
}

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
  parts: [
    ...perSystem(Object.keys(BUILT_IN_PROGRAMS), 'Where it is', ['win32', 'C:/Apps/claims.exe']),
    SAID_IN_A_LINE,
  ],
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
  parts: partsOf<Omit<TagDef, 'locked' | 'hidden'> & { words?: string[]; example?: string }>()(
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
    {
      key: 'of',
      label: 'A tag of',
      kind: 'choice',
      values: ['value'],
      about:
        'What carries it when it is not a thing: a tag of values is carried by value types, and a thing compared by a word that needs it is read as its value when the step runs.',
    },
    {
      key: 'open',
      label: 'What carries it is known when it is found',
      kind: 'flag',
      about:
        'A type that carries it is no kind of its own (the Parent of a thing): what is found says what it is, so every word fits it until then.',
    },
    SAID_IN_A_LINE,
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
    {
      key: 'menu',
      label: 'Menu',
      kind: 'text',
      required: true,
      about:
        "The menu it is listed in: one of the window's, or a new name for a menu of the project's own, after them. Under Explorer, Focus and Search it is in the palette alone.",
      example: 'View',
    },
    {
      key: 'click',
      label: 'Clicks',
      kind: 'text',
      about:
        'The control of the window it clicks, by selector. A command has this or `do`; the operation behind it is the one of what it clicks or does.',
      example: '#save',
    },
    {
      key: 'do',
      label: 'Does',
      kind: 'text',
      about:
        "The action of the window it does, one that a command of PlayBlocks' does (`wb.command` lists them).",
      example: 'focus:chat',
    },
    {
      key: 'shortcut',
      label: 'Shortcut',
      kind: 'text',
      about:
        'Its key, one no other command has: Ctrl, Alt and Shift with a letter, a digit, a sign or a named key. A person may change it for themselves.',
      example: 'Ctrl+Shift+L',
    },
  ],
  says: ({ title, menu, click, do: does }) =>
    `${String(title)} (${String(menu)}): ${click ? `clicks ${String(click)}` : `does ${String(does)}`}.`,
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
  id: CUSTOM_STEP,
  label: 'Custom steps',
  tab: 'definitions',
  about:
    "A step of the project's own, done by code: a sentence of its own words, with a slot in parentheses for each thing or value it takes. A line writes it between `'(` and `)'`, wherever an action stands.",
  example: `'(apply discount to (the "Ada" Row) in (red))'`,
  apart: true,
  keyLabel: 'Its words and slots',
  parts: [
    { ...ABOUT, about: 'What it does, in a sentence.' },
    { ...EXAMPLE, about: 'A line that writes it.' },
    {
      key: 'inputs',
      label: 'What its slots are for',
      kind: 'map',
      about:
        'What each slot is for, by its name: `{ row: { help: … } }`. What a slot takes is written in the words, `(row: Row)`.',
      example: { row: { help: 'The order it marks down.' } },
    },
    {
      key: 'gives',
      label: 'What it gives',
      kind: 'text',
      about:
        'The kind of value it gives back, written as a slot writes one; without it, whatever its code returns. It is `it` to the step after.',
      example: 'money',
    },
    {
      key: 'level',
      label: 'How far it reaches',
      kind: 'choice',
      values: LEVELS,
      about: `How far it reaches into the app, \`${USUAL_LEVEL}\` where it does not say: it is refused where the level in force for steps is less.`,
    },
    {
      key: 'run',
      label: 'What it does',
      kind: 'code',
      runs: true,
      required: true,
      first: true,
      about:
        'Its code, given what fills its slots by their names, and the page: `async ({ row }, { page, is }) => { … }`. The steps in it read a slot as `{{row}}`, and `is(row, "Row")` asks what fills it.',
    },
  ],
  told: customKey,
  shows: customLine,
  written: customStepsWritten,
  names: ['example'],
  says: ({ gives }) => (gives ? `Gives ${String(gives)}.` : ''),
  check: customStepProblem,
});

defineKind({
  id: 'template function',
  label: 'Template functions',
  tab: 'definitions',
  about: "A function a template may call, as $name(...), beside JSONata's own.",
  file: 'src/template/resolve.ts',
  apart: true,
  parts: [
    { ...ABOUT, about: 'What it gives, in a sentence.' },
    { ...EXAMPLE, label: 'An example call', about: 'A call of it, as a template writes one.', reads: 'call' },
    {
      key: 'inputs',
      label: 'What it takes',
      kind: 'map',
      first: true,
      about:
        "What it takes, in order, each by its name as a flow's inputs are: its `kind` (`number`, `Row`, `red/blue`; `data` for any value), its `help`, and a `default` where a call may leave it out.",
      example: { total: { kind: 'number' } },
    },
    {
      key: 'gives',
      label: 'What it gives',
      kind: 'text',
      about: 'The kind of value it gives back, written as an input says its own.',
      example: 'money',
    },
    {
      key: 'run',
      label: 'What it does',
      kind: 'code',
      runs: true,
      required: true,
      first: true,
      about: 'Its code, given its inputs by their names: `({ total }) => total * 0.1`.',
    },
  ],
  entries: () => functionEntries(),
  says: ({ gives }) => (gives ? `Gives ${String(gives)}.` : ''),
  check: functionProblem,
});

/** Why a text is no query, whatever its names stand for; undefined for one that is. */
function queryUnread(text: string): string | undefined {
  try {
    parseQuery(text);
    return undefined;
  } catch (e) {
    return (e as Error).message;
  }
}

defineKind({
  id: 'named selector',
  label: 'Named selectors',
  tab: 'definitions',
  about: 'A query under a name, written `@name` wherever a query is.',
  apart: true,
  parts: [
    { ...ABOUT, label: 'What it finds', about: 'What it finds, in a sentence.' },
    { ...EXAMPLE, about: 'A step that names it.' },
    {
      key: 'query',
      label: 'Its query',
      kind: 'text',
      required: true,
      first: true,
      about: 'What it finds.',
      example: 'image=icons/save.png',
    },
    {
      key: 'threshold',
      label: 'How alike a picture is',
      kind: 'number',
      about: 'For a picture in its query that says no closeness of its own: how alike it has to be, 0 to 1.',
      example: 0.8,
    },
  ],
  says: ({ query }) => String(query),
  check: (key, parts) => {
    if (!SELECTOR_NAME.test(key))
      return `"${key}" is no name of a selector: letters, digits, dots, - and _ (checkout.save)`;
    if (parts === 'off' || parts.query === undefined) return undefined;
    const unread = queryUnread(String(parts.query));
    if (unread) return `its query does not read: ${unread}`;
    const t = parts.threshold as number | undefined;
    return t !== undefined && !(t >= 0 && t <= 1) ? '"threshold" is between 0 and 1' : undefined;
  },
});

defineKind({
  id: 'tree correction',
  label: 'Corrections of a page',
  tab: 'definitions',
  about:
    'A correction of what a page or an app says of itself: the role, the name or the value of elements a query finds, or an element where there is none.',
  file: 'src/snapshot/overrides.ts',
  apart: true,
  parts: [
    { ...ABOUT, label: 'What is wrong there', about: 'What the page or the app says wrong, in a sentence.' },
    {
      key: 'where',
      label: 'Only where',
      kind: 'text',
      about: 'Only on a page or a window whose title, address or app holds this.',
      example: 'Claims',
    },
    {
      key: 'find',
      label: 'What it corrects',
      kind: 'text',
      first: true,
      about: 'A query that finds the elements it corrects.',
      example: 'css=[automationid="105"]',
    },
    {
      key: 'at',
      label: 'Or where it adds one',
      kind: 'list',
      about: 'A place (x, y, width and height, in pixels) where it adds an element when none is there.',
      example: [10, 20, 120, 32],
    },
    {
      key: 'role',
      label: 'Its role',
      kind: 'text',
      first: true,
      about: 'The role it has.',
      example: 'button',
    },
    {
      key: 'name',
      label: 'Its name',
      kind: 'text',
      first: true,
      about: 'What it is called.',
      example: 'Save',
    },
    { key: 'value', label: 'Its value', kind: 'text', about: 'The value it holds.' },
    SAID_IN_A_LINE,
  ],
  says: ({ find, at, role, name }) =>
    `${[role, name && `"${String(name)}"`].filter(Boolean).join(' ')} for ${find ? String(find) : `the place ${String(at)}`}`,
  check: (_key, parts) => {
    if (parts === 'off') return undefined;
    const { find, at, role } = parts;
    // It is laid on every page a step looks at, so one that cannot be read would stop them all.
    const unread = find === undefined ? undefined : queryUnread(String(find));
    if (unread) return `its \`find\` does not read: ${unread}`;
    const [like] = rolesLike(String(role ?? '')) ?? [];
    if (like) return `it gives the role "${String(role)}", and there is none (is it "${like}"?)`;
    if (parts.above !== undefined) return undefined;
    if ((find === undefined) === (at === undefined))
      return 'it says what it corrects (find, a query) or where it adds an element (at: x, y, width, height), one of the two';
    if (
      at !== undefined &&
      !((at as unknown[]).length === 4 && (at as unknown[]).every((n) => typeof n === 'number'))
    )
      return '"at" is four numbers: x, y, width and height';
    return ['role', 'name', 'value'].some((k) => parts[k] !== undefined)
      ? undefined
      : 'it corrects nothing: a role, a name or a value';
  },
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
