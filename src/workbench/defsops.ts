// The profile editor's operations: the registry of definitions as a tree. The profile hierarchy
// first (PlayBlocks, the project, each profile folder nested inside it), then the kinds in force
// there, then each entry, whatever file it lives in, with that file and its mark (locked, inherited,
// own, overrides, removed); a setting also with its value. `defs.tree` reads `grammar.words` for each
// profile through the op registry and never writes. The changes each go through the operation that
// owns the file: `defs.add` adds, `defs.copy` makes an entry a profile's own, `defs.change` switches
// one off or takes back what a profile gives, `defs.usage` says what a change would reach.
import {
  type DefEntry,
  defineOp,
  type OpContext,
  type OpDef,
  PbError,
  type Registry,
} from '../registry/index.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultConfig } from '../config/index.ts';
import { WORDS } from '../backbone/index.ts';
import {
  addWheneverLine,
  readMaster,
  parseSentence,
  profileSettings,
  secretFieldKey,
  writeSecretField,
  writeSettingsBlock,
} from '../steps/index.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const WRITE = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' } as const;

/** One row of the tree. */
export interface DefNode {
  name: string;
  /** Its stable pointer, without the "defs:" prefix: project/Pega/type/Dropdown. */
  pointer: string;
  kind: 'profile' | 'group' | 'entry' | 'new';
  /** A group's or an entry's kind of definition (verb, type, setting …). */
  defKind?: string;
  /** How the entry stands in this profile. */
  mark?: Mark;
  /** The layer that defines what is in force: PlayBlocks, project, profile Pega. */
  from?: string;
  /** The file that defines it: in the project, or PlayBlocks' own source for what it ships. */
  file?: string;
  detail?: string;
  /** An entry's example line: the Workbench builds the block it drags from it. */
  example?: string;
  /** The word it is a variant of (middle-click of click, integer of number): it narrows that word. */
  of?: string;
  /** Group rows: own, overriding and inherited entries. */
  counts?: { own: number; overriding: number; inherited: number };
  expandable: boolean;
  /** Why it is not changed here. */
  readOnly?: string;
  /** A setting's value in force here (the layer that gives it is `from`). */
  value?: unknown;
  /**
   * A setting: each settings block on the way from the project down to this profile that sets it,
   * outermost first (`project`, `project/Pega` …), with its value: where a reset can go back to.
   */
  chain?: { at: string; value: unknown }[];
  /** A run-wide setting: set at the root profile only. */
  runWide?: boolean;
}
export type Mark = 'locked' | 'inherited' | 'own' | 'overrides' | 'removed';

const SHIPPED = 'PlayBlocks';
const PROJECT = 'project';
const LOCKED =
  'shipped with PlayBlocks: adding it again in the project or a profile makes its own copy there';

interface Kind {
  key: string;
  name?: string;
  about: string;
  layer?: string;
}
interface Words {
  count: number;
  kinds?: Kind[];
  entries: DefEntry[];
}

function registryOf(ctx: OpContext): Registry {
  const r = ctx.services.registry as Registry | undefined;
  if (!r) throw new PbError('E_STATE', 'the profile editor needs the op registry');
  return r;
}
async function read<T>(ctx: OpContext, op: string, input: Record<string, unknown> = {}): Promise<T> {
  return (await registryOf(ctx)
    .get(op)
    .run(input as never, ctx)) as T;
}

/** A kind in a pointer: its id with dashes for spaces (secret-field). */
const slug = (kind: string) => kind.replaceAll(' ', '-');
const shipped = (from: string) => from === SHIPPED || from.endsWith('(built in)');
/** The label of a profile's layer in an entry's where: project, or "profile Pega/Claims". */
const labelOf = (profile: string) => (profile === 'default' ? PROJECT : `profile ${profile}`);
const preview = (v: unknown) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s && s.length > 80 ? `${s.slice(0, 79)}…` : s;
};

/** The project's profile folders (nested ones as Pega/Claims), its default profile left out: that is the project. */
async function profileNames(ctx: OpContext): Promise<string[]> {
  const list = await read<{ name: string }[]>(ctx, 'profile.list');
  const names = new Set(list.map((p) => p.name));
  type Node = { name: string; kind: string; children?: Node[] };
  const { tree } = await read<{ tree: Node[] }>(ctx, 'project.files');
  const walk = (nodes: Node[] | undefined, at: string) => {
    for (const n of nodes ?? [])
      if (n.kind === 'folder' && !n.name.startsWith('.')) {
        const name = at ? `${at}/${n.name}` : n.name;
        if (at || names.has(name)) {
          names.add(name);
          walk(n.children, name);
        }
      }
  };
  walk(tree.find((n) => n.name === 'profiles' && n.kind === 'folder')?.children, '');
  names.delete('default');
  return [...names].sort((a, b) => a.localeCompare(b));
}

/** A pointer read: the profile (PlayBlocks, default, or a folder name), then a kind and a key. */
interface At {
  profile: string;
  kind?: string;
  key?: string;
}
async function resolve(ctx: OpContext, segs: string[], kinds: Kind[]): Promise<At | undefined> {
  if (!segs.length) return undefined;
  const kindOf = (s: string) => kinds.find((k) => slug(k.key) === s || k.key === s)?.key;
  const tail = (rest: string[], profile: string): At => {
    if (!rest.length) return { profile };
    const kind = kindOf(rest[0]);
    if (!kind)
      throw new PbError('E_NOT_FOUND', `no kind ${rest[0]} in ${profile}`, {
        candidates: kinds.map((k) => slug(k.key)),
      });
    return { profile, kind, ...(rest.length > 1 ? { key: rest.slice(1).join('/') } : {}) };
  };
  if (segs[0] === SHIPPED) return tail(segs.slice(1), SHIPPED);
  if (segs[0] !== PROJECT)
    throw new PbError('E_NOT_FOUND', `no Definitions node ${segs.join('/')}`, {
      candidates: [SHIPPED, PROJECT],
    });
  const rest = segs.slice(1);
  const names = await profileNames(ctx);
  // The profile is the longest run of segments that names a profile folder; a kind follows it.
  let k = rest.length;
  while (k > 0 && !names.includes(rest.slice(0, k).join('/'))) k--;
  return tail(rest.slice(k), k ? rest.slice(0, k).join('/') : 'default');
}
const pointerOf = (profile: string) =>
  profile === SHIPPED ? SHIPPED : profile === 'default' ? PROJECT : `${PROJECT}/${profile}`;

/** What is in force in a profile, each entry's where every layer of the chain, innermost first. */
async function inForce(ctx: OpContext, profile: string): Promise<Words> {
  if (profile === SHIPPED) {
    const all = await read<Words>(ctx, 'grammar.words');
    const entries = all.entries
      .map((e) => ({ ...e, where: e.where.filter((w) => shipped(w.from)) }))
      .filter((e) => e.where.length);
    return { ...all, count: entries.length, entries };
  }
  return read<Words>(ctx, 'grammar.words', { here: true, profile, layers: true });
}

/** The mark of one entry in force in a profile. */
export function markOf(e: DefEntry, profile: string): Mark {
  if (profile === SHIPPED) return 'locked';
  const inner = e.where[0];
  if (inner?.from === labelOf(profile)) return e.where.length > 1 ? 'overrides' : 'own';
  return !inner || shipped(inner.from) ? 'locked' : 'inherited';
}

/** Each shipped word's parent, for the words that are variants of another (kind:key → parent key). */
const VARIANT_OF = new Map(
  WORDS.filter((w) => w.variantOf).map((w) => [`${w.kind}:${w.key}`, w.variantOf as string]),
);

function entryNode(e: DefEntry, profile: string, base: string): DefNode {
  const mark = markOf(e, profile);
  const of = (e as { variantOf?: string }).variantOf ?? VARIANT_OF.get(`${e.kind}:${e.key}`);
  const inner = e.where[0];
  return {
    name: e.key,
    pointer: `${base}/${e.key}`,
    kind: 'entry',
    defKind: e.kind,
    mark,
    ...(inner ? { from: inner.from } : {}),
    ...(inner?.file ? { file: inner.file } : {}),
    detail: preview(e.about) ?? '',
    ...(typeof (e as { example?: unknown }).example === 'string'
      ? { example: (e as { example: string }).example }
      : {}),
    ...(of ? { of } : {}),
    expandable: false,
    ...(mark === 'locked' ? { readOnly: LOCKED } : {}),
  };
}

/**
 * Settings carry their value: PlayBlocks' default, then each settings block down the profile's folder
 * chain (the master block, then Pega, then Pega/Claims); the innermost block that sets one gives it.
 * Its mark follows the same rule as every entry: own (overrides PlayBlocks' default) where this
 * profile's block sets it, inherited where a block above does, locked where none does.
 */
async function settingValues(ctx: OpContext, nodes: DefNode[], profile: string) {
  const shown = await read<{
    defaults: Record<string, unknown>;
    project: Record<string, unknown>;
    runWide: string[];
  }>(ctx, 'settings.show');
  const chain =
    profile === SHIPPED
      ? []
      : [
          'default',
          ...(profile === 'default' ? [] : profile.split('/').map((_, k, a) => a.slice(0, k + 1).join('/'))),
        ];
  const blocks = chain.map((name) => ({
    name,
    values: name === 'default' ? (shown.project ?? {}) : profileSettings(ctx.cwd, name),
  }));
  for (const n of nodes) {
    const key = n.name;
    n.runWide = shown.runWide.includes(key);
    n.chain = blocks
      .filter((b) => key in b.values)
      .map((b) => ({ at: b.name === 'default' ? 'project' : `project/${b.name}`, value: b.values[key] }));
    const giver = [...blocks].reverse().find((b) => key in b.values);
    if (!giver) {
      n.value = shown.defaults[key];
      continue;
    }
    n.value = giver.values[key];
    n.from = labelOf(giver.name);
    n.file = undefined;
    n.mark = giver.name === profile ? (key in shown.defaults ? 'overrides' : 'own') : 'inherited';
    if (giver.name === profile) n.readOnly = undefined;
  }
}

async function children(ctx: OpContext, segs: string[], inherited: boolean, all = false): Promise<DefNode[]> {
  if (!segs.length)
    return [
      {
        name: 'PlayBlocks',
        pointer: SHIPPED,
        kind: 'profile',
        mark: 'locked',
        expandable: true,
        readOnly: LOCKED,
      },
      { name: 'The project', pointer: PROJECT, kind: 'profile', expandable: true },
    ];
  const top = segs[0] === SHIPPED ? SHIPPED : 'default';
  const words = await inForce(ctx, top);
  const kinds = words.kinds ?? [];
  const at = (await resolve(ctx, segs, kinds))!;
  const here = at.profile === top ? words : await inForce(ctx, at.profile);
  const base = pointerOf(at.profile);
  if (at.key) return [];
  // Entries the profile itself takes out, from where they are defined.
  const removed = async (kind?: string) => {
    if (at.profile === SHIPPED) return [];
    const all = await read<Words>(ctx, 'grammar.words', kind ? { kind } : {});
    return all.entries.filter((e) => e.removedIn?.includes(labelOf(at.profile)));
  };
  /** The entries of one kind at the profile: in force (all, or its own only) and the ones it takes out. */
  const entriesOf = async (kind: string, gone: Words['entries']) => {
    const list = here.entries
      .filter((e) => e.kind === kind)
      .map((e) => entryNode(e, at.profile, `${base}/${slug(kind)}`));
    if (kind === 'setting') await settingValues(ctx, list, at.profile);
    const out = list.filter(
      (n) => inherited || n.mark === 'own' || n.mark === 'overrides' || at.profile === SHIPPED,
    );
    for (const e of gone.filter((x) => x.kind === kind))
      out.push({
        name: e.key,
        pointer: `${base}/${slug(kind)}/${e.key}`,
        kind: 'entry',
        defKind: e.kind,
        mark: 'removed',
        from: labelOf(at.profile),
        detail: 'taken out here',
        expandable: false,
      });
    return out;
  };
  if (at.kind) return entriesOf(at.kind, await removed(at.kind));
  // Every entry of every kind at once (the profile tree's search reads them all).
  if (all) {
    const gone = await removed();
    const out: DefNode[] = [];
    for (const k of kinds) out.push(...(await entriesOf(k.key, gone)));
    return out;
  }
  // A profile: its kinds with counts, then the profiles inside it.
  const gone = await removed();
  const out: DefNode[] = [];
  for (const k of kinds) {
    const es = here.entries.filter((e) => e.kind === k.key);
    if (!es.length && !gone.some((e) => e.kind === k.key)) continue;
    let marks = es.map((e) => markOf(e, at.profile));
    if (k.key === 'setting') {
      const nodes = es.map((e) => entryNode(e, at.profile, base));
      await settingValues(ctx, nodes, at.profile);
      marks = nodes.map((n) => n.mark ?? 'locked');
    }
    out.push({
      name: k.name ?? k.key,
      pointer: `${base}/${slug(k.key)}`,
      kind: 'group',
      defKind: k.key,
      detail: k.about,
      counts: {
        own: marks.filter((m) => m === 'own').length,
        overriding: marks.filter((m) => m === 'overrides').length,
        inherited: marks.filter((m) => m === 'inherited' || m === 'locked').length,
      },
      expandable: true,
      ...(at.profile === SHIPPED ? { mark: 'locked' as const, readOnly: LOCKED } : {}),
    });
  }
  if (at.profile === SHIPPED) return out;
  const names = await profileNames(ctx);
  const depth = at.profile === 'default' ? 0 : at.profile.split('/').length;
  for (const n of names)
    if (n.split('/').length === depth + 1 && (depth === 0 || n.startsWith(`${at.profile}/`)))
      out.push({ name: n.split('/').at(-1)!, pointer: `${PROJECT}/${n}`, kind: 'profile', expandable: true });
  out.push({ name: '+ New profile…', pointer: `${base}/+new`, kind: 'new', expandable: false });
  return out;
}

/** Every entry whose key holds the text, at the innermost place that defines it; and profiles by name. */
async function findDefs(ctx: OpContext, text: string, limit = 40): Promise<DefNode[]> {
  const q = text.toLowerCase();
  const all = await read<Words>(ctx, 'grammar.words', { find: text });
  const out: DefNode[] = [];
  for (const n of await profileNames(ctx))
    if (n.toLowerCase().includes(q))
      out.push({ name: n, pointer: `${PROJECT}/${n}`, kind: 'profile', expandable: true });
  for (const e of all.entries) {
    const w = e.where.at(-1)!;
    const profile = shipped(w.from)
      ? SHIPPED
      : w.from === PROJECT
        ? 'default'
        : w.from.replace(/^profile /, '');
    out.push(entryNode({ ...e, where: [w] }, profile, `${pointerOf(profile)}/${slug(e.kind)}`));
  }
  return out.slice(0, limit);
}

const parse = (at?: string) =>
  (at ?? '')
    .replace(/^defs:/, '')
    .split('/')
    .filter(Boolean);

export const defsTree = defineOp({
  name: 'defs.tree',
  summary:
    'The profile editor, one level at a time, from the registry of definitions (grammar.words for each profile): the profile hierarchy (PlayBlocks, the project, each profile folder nested), then the kinds in force there with counts, then each entry with the file that defines it and its mark (locked, inherited, own, overrides, removed); a setting with its value and the layer that gives it, and whether it is run-wide',
  example: 'npx playblocks defs.tree project/Pega/verb --inherited',
  tags: READ,
  params: {
    at: {
      type: 'string',
      pos: 0,
      desc: 'a pointer: PlayBlocks, project, project/Pega, project/Pega/type, PlayBlocks/verb (empty for the top)',
    },
    inherited: {
      type: 'boolean',
      desc: 'list inherited and built-in entries too (default: own, overriding and removed only)',
    },
    find: {
      type: 'string',
      desc: 'instead of a level: every entry whose key holds this text, and profiles by name',
    },
    all: {
      type: 'boolean',
      desc: 'at a profile: every entry of every kind instead of the kinds (with --inherited, those in force too)',
    },
  },
  async run(i: { at?: string; inherited?: boolean; find?: string; all?: boolean }, ctx) {
    if (i.find) return { find: i.find, nodes: await findDefs(ctx, i.find) };
    const segs = parse(i.at);
    return { at: segs.join('/'), nodes: await children(ctx, segs, !!i.inherited, !!i.all) };
  },
});

export const defsUsage = defineOp({
  name: 'defs.usage',
  summary:
    'What changing an entry where it is defined would reach: the project and the profiles where that definition is the one in force, and the tests that run under them (at least)',
  example: 'npx playblocks defs.usage project/Pega/state/disabled --uses',
  tags: READ,
  params: {
    at: { type: 'string', required: true, pos: 0, desc: 'an entry pointer: project/Pega/type/Thing' },
    uses: {
      type: 'boolean',
      desc: 'list the step lines of tests and flows whose reading holds the entry (switching it off stops them reading)',
    },
  },
  async run(i: { at: string; uses?: boolean }, ctx) {
    const segs = parse(i.at);
    const { kinds = [] } = await read<Words>(ctx, 'grammar.words');
    const at = await resolve(ctx, segs, kinds);
    if (!at?.kind || !at.key || at.profile === SHIPPED)
      throw new PbError(
        'E_INPUT',
        `defs.usage needs an entry of the project or a profile (project/<profile>/<kind>/<key>), not ${i.at}`,
      );
    const owner = labelOf(at.profile);
    const reached: string[] = [];
    for (const n of ['default', ...(await profileNames(ctx))]) {
      if (at.profile !== 'default' && n !== at.profile && !n.startsWith(`${at.profile}/`)) continue;
      const w = await read<Words>(ctx, 'grammar.words', {
        here: true,
        profile: n,
        layers: true,
        kind: at.kind,
      });
      const e = w.entries.find((x) => x.key.toLowerCase() === at.key!.toLowerCase());
      if (e?.where[0]?.from === owner) reached.push(n === 'default' ? PROJECT : n);
    }
    // Tests: every spec runs under the project's profile setting; counted as "at least" because a
    // step may choose its profile at run time.
    const specs = await read<string[]>(ctx, 'spec.list');
    return {
      entry: `${pointerOf(at.profile)}/${slug(at.kind)}/${at.key}`,
      profiles: reached,
      atLeast: { tests: reached.length ? specs.length : 0 },
      ...(i.uses ? { uses: await linesUsing(ctx, specs, at.key, QUOTED.has(at.kind)) } : {}),
      note: 'tests counted as at least: a step may choose its profile when it runs',
    };
  },
});

/** Kinds a step names in quotes (`press the "Copy" shortcut`, `open the "Notepad" App`). */
const QUOTED = new Set(['shortcut', 'program']);
/** The most step lines defs.usage lists. */
const MOST_LINES = 200;
/**
 * The step lines of the project's tests and flows whose reading holds a key: one rule for every
 * kind, a part of the reading (a word, a type, a state, a template) equal to the key, any case.
 * Quoted names keep their quotes in a reading, so a name matches only for a kind steps name in
 * quotes.
 */
async function linesUsing(ctx: OpContext, files: string[], key: string, quoted = false) {
  const want = key.toLowerCase();
  const holds = (v: unknown): boolean =>
    typeof v === 'string'
      ? v.toLowerCase() === want || (quoted && v.toLowerCase() === `"${want}"`)
      : Array.isArray(v)
        ? v.some(holds)
        : v !== null && typeof v === 'object' && Object.values(v).some(holds);
  const out: { file: string; line: number; text: string }[] = [];
  for (const file of files) {
    let text: string;
    try {
      text = readFileSync(join(ctx.cwd, file), 'utf8');
    } catch {
      continue;
    }
    const { blocks } = await read<{ blocks: unknown[] }>(ctx, 'spec.parse', { text });
    const sentences: string[] = [];
    const walk = (b: unknown) => {
      if (Array.isArray(b)) for (const x of b) walk(x);
      else if (b && typeof b === 'object') {
        const o = b as Record<string, unknown>;
        if (o.kind === 'step' && typeof o.sentence === 'string') sentences.push(o.sentence);
        for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v);
      }
    };
    walk(blocks);
    const lines = text.split('\n');
    for (const sentence of new Set(sentences)) {
      let reading: unknown;
      try {
        reading = (await read<{ reading?: unknown }>(ctx, 'grammar.read', { line: sentence })).reading;
      } catch {
        continue;
      }
      if (!holds(reading)) continue;
      lines.forEach((l, n) => {
        if (out.length < MOST_LINES && l.includes(sentence.slice(0, 40)))
          out.push({ file, line: n + 1, text: sentence });
      });
    }
  }
  return out;
}

/** The kinds kept in a map of the settings block, by section: "off" there switches one off. */
const MAP_SECTIONS: Record<string, string> = {
  signal: 'signals',
  trigger: 'whenever',
  'verb way': 'verbs',
  shortcut: 'shortcuts',
  program: 'programs',
  icon: 'icons',
  service: 'services',
};
/** The kinds kept in a list of the settings block: an entry replacing one by name switches it off. */
const LIST_SECTIONS: Record<string, string> = { cause: 'causes', 'secret field': 'secretFields' };
/** The name of an entry of a list section (what `replaces` names). */
const listKey = (kind: string, e: Record<string, unknown>) =>
  kind === 'cause' ? String(e.replaces ?? e.cause ?? '') : secretFieldKey(e as never);

/**
 * Where each kind is added: the operation that owns its file, and the input it takes. Element types
 * and value types are word kinds too, with files of their own, so they are routed first.
 */
function routeOf(
  kind: string,
  wordKinds: Set<string>,
  profile: string,
  key: string,
  value: Record<string, unknown>,
): { op: string; input: Record<string, unknown> } | undefined {
  const inProfile = profile === 'default' ? {} : { profile };
  if (kind === 'type') return { op: 'categories.set', input: { ...value, name: key, ...inProfile } };
  if (kind === 'valuetype') return { op: 'valuetypes.save', input: { ...value, name: key, ...inProfile } };
  if (wordKinds.has(kind))
    return { op: 'profile.grammar', input: { name: profile, action: 'word', key, kind, value } };
  if (kind === 'template')
    return { op: 'profile.grammar', input: { name: profile, action: 'template', key, value } };
  if (kind === 'word kind')
    return { op: 'profile.grammar', input: { name: profile, action: 'kind', key, value } };
  if (kind === 'setting') return { op: 'settings.set', input: { key, value: value.value, ...inProfile } };
  if (kind === 'signal')
    return { op: 'settings.set', input: { key: 'signals', entry: key, value, ...inProfile } };
  if (kind !== 'service' && kind !== 'trigger' && MAP_SECTIONS[kind])
    return {
      op: 'settings.set',
      input: { key: MAP_SECTIONS[kind], entry: key, value: value.value ?? value, ...inProfile },
    };
  if (kind === 'cause')
    return {
      op: 'settings.set',
      input: { key: 'causes', append: true, value: { ...value, cause: value.cause ?? key }, ...inProfile },
    };
  return undefined;
}

export const defsAdd = defineOp({
  name: 'defs.add',
  summary:
    "Add a definition to the project or a profile, written to the file that holds its kind there: words, templates and word kinds to the grammar file (profile.grammar), element types to the selector file (categories.set), value types to the value types file (valuetypes.save), settings and signals to the settings block (settings.set), services and secret fields to the profile's own services and secretFields, triggers as whenever lines in the profile's body. Each goes through the operation that owns the file, with that operation's checks (a word that would make a line read two ways is refused)",
  example:
    'npx playblocks defs.add project/Pega --kind state --key archived --value \'{"about":"Moved to the archive.","example":"ensure the \\"Case\\" Row is archived"}\'',
  tags: WRITE,
  params: {
    at: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'the profile: project, or project/Pega (nested: project/Pega/Claims)',
    },
    kind: {
      type: 'string',
      required: true,
      desc: 'its kind: a word kind (verb, state …), template, word kind, element type, value type, setting, signal, trigger, secret field, service',
    },
    key: {
      type: 'string',
      required: true,
      desc: "its key: the word, the template's id, the type's name, the setting …",
    },
    value: {
      type: 'json',
      desc: "its definition as the owning operation takes it (a setting: { value }); a word's about and example belong in it",
    },
  },
  async run(i: { at: string; kind: string; key: string; value?: Record<string, unknown> }, ctx) {
    const all = await read<Words>(ctx, 'grammar.words');
    const kinds = all.kinds ?? [];
    const segs = parse(i.at);
    const at = await resolve(ctx, segs, kinds);
    if (!at || at.profile === SHIPPED || at.kind)
      throw new PbError(
        'E_INPUT',
        `defs.add adds to the project or a profile (project, project/Pega), not ${i.at}`,
      );
    const wanted = i.kind.trim().toLowerCase().replaceAll('-', ' ');
    const kind = kinds.find((k) => k.key === wanted || (k.name ?? '').toLowerCase() === wanted)?.key;
    if (!kind)
      throw new PbError('E_INPUT', `no kind ${i.kind}`, { candidates: kinds.map((k) => k.name ?? k.key) });
    const value = (i.value ?? {}) as Record<string, unknown>;
    if (typeof value !== 'object' || Array.isArray(value))
      throw new PbError('E_INPUT', 'the --value of a definition is a map');
    const where = { at: pointerOf(at.profile), kind, key: i.key };
    // What a service is and which fields are secret are parts of the profile's own file.
    if (kind === 'service')
      return {
        ...where,
        via: 'profile services',
        file: writeSettingsBlock(ctx.cwd, i.key, value as never, at.profile),
      };
    // A trigger is a whenever line: standalone in the profile's body, it reaches wherever the profile is in force.
    if (kind === 'trigger') {
      let row: unknown;
      try {
        row = parseSentence(i.key).actions[0]?.whenever;
      } catch {}
      if (!row)
        throw new PbError('E_INPUT', `a trigger is a whenever line: ${i.key}`, {
          possibleCause:
            'the key may not read as one: whenever <condition>, <step> (whenever the page loads, log "loaded")',
        });
      return { ...where, via: 'profile body', file: addWheneverLine(ctx.cwd, at.profile, i.key) };
    }
    if (kind === 'secret field')
      return { ...where, via: 'profile secretFields', file: writeSecretField(ctx.cwd, value, at.profile) };
    const wordKinds = new Set(kinds.filter((k) => k.layer).map((k) => k.key));
    const route = routeOf(kind, wordKinds, at.profile, i.key, value);
    if (!route)
      throw new PbError('E_INPUT', `a ${kind} is PlayBlocks' own code: it is not added to a project`);
    const r = (await read<Record<string, unknown>>(ctx, route.op, route.input)) ?? {};
    return { ...where, via: route.op, ...(typeof r.file === 'string' ? { file: r.file } : {}) };
  },
});

/**
 * Copy an entry, as it is in force where it is now, into a profile as that profile's own: no link
 * back, so later changes where it came from do not reach the copy. The definition is read from the
 * registry (an element type from its selector file, a setting with its value) and written through
 * defs.add, with that operation's checks.
 */
export const defsCopy = defineOp({
  name: 'defs.copy',
  summary:
    'Copy an entry into the project or a profile as its own (a built-in one overridden there, or one copied across from another profile): the definition as it is in force where it is now, written through defs.add; no link back to where it came from',
  example: 'npx playblocks defs.copy project/verb/click --to project/Pega',
  tags: WRITE,
  params: {
    from: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'an entry pointer: PlayBlocks/verb/click, project/Pega/type/Picker',
    },
    to: { type: 'string', required: true, desc: 'the profile it becomes the own of: project, project/Pega' },
    key: { type: 'string', desc: 'a new key for the copy (to keep both versions under two names)' },
  },
  async run(i: { from: string; to: string; key?: string }, ctx) {
    const all = await read<Words>(ctx, 'grammar.words');
    const kinds = all.kinds ?? [];
    const at = await resolve(ctx, parse(i.from), kinds);
    if (!at?.kind || !at.key)
      throw new PbError('E_INPUT', `defs.copy copies an entry (<profile>/<kind>/<key>), not ${i.from}`);
    const words = await inForce(ctx, at.profile === SHIPPED ? SHIPPED : at.profile);
    const e = words.entries.find((x) => x.kind === at.kind && x.key.toLowerCase() === at.key!.toLowerCase());
    if (!e) throw new PbError('E_NOT_FOUND', `no ${at.kind} ${at.key} in ${i.from}`);
    const {
      key: _k,
      kind: _kind,
      where: _w,
      group: _g,
      removedIn: _r,
      ...rest
    } = e as unknown as Record<string, unknown>;
    let value: Record<string, unknown> = rest;
    if (at.kind === 'type') {
      const def = await read<Record<string, unknown>>(ctx, 'categories.show', { name: e.key });
      const { query, routes } = def as Record<string, unknown>;
      const where = (def.settings as { where?: string } | undefined)?.where;
      value = {
        ...(typeof query === 'string' ? { query } : {}),
        ...(typeof where === 'string' ? { where } : {}),
        ...(routes ? { routes } : {}),
      };
    } else if (at.kind === 'setting') {
      const st = await read<{ defaults: Record<string, unknown>; project: Record<string, unknown> }>(
        ctx,
        'settings.show',
      );
      value = { value: st.project?.[e.key] ?? st.defaults?.[e.key] };
    }
    const key = i.key ?? e.key;
    const to = await resolve(ctx, parse(i.to), kinds);
    if (!to || to.kind || to.profile === SHIPPED)
      throw new PbError('E_INPUT', `defs.copy copies into the project or a profile, not ${i.to}`);
    // A word already in force there is replaced: taken out first, then given again as the copy (the
    // grammar is proved each time; if the copy is refused the word is put back).
    const wordKinds = new Set(kinds.filter((k) => k.layer).map((k) => k.key));
    const here = await inForce(ctx, to.profile);
    const replacing =
      wordKinds.has(at.kind) &&
      at.kind !== 'type' &&
      at.kind !== 'valuetype' &&
      here.entries.some((x) => x.kind === at.kind && x.key.toLowerCase() === key.toLowerCase());
    if (replacing) await read(ctx, 'profile.grammar', { name: to.profile, action: 'remove', key });
    try {
      const r = await read<Record<string, unknown>>(ctx, 'defs.add', { at: i.to, kind: at.kind, key, value });
      return { ...r, from: i.from, ...(replacing ? { replaced: true } : {}) };
    } catch (err) {
      if (replacing)
        await read(ctx, 'profile.grammar', { name: to.profile, action: 'restore', key }).catch(() => {});
      throw err;
    }
  },
});

export const defsChange = defineOp({
  name: 'defs.change',
  summary:
    "Switch an entry off in the project or a profile (off: it is not there, for it and the profiles inside it), or take back what is given there (inherit: the one from above is in force again, or one switched off comes back). Words, element types, value types, templates and word kinds go through the profile's grammar (what rests on one goes with it: a word's variants, a kind's words); a kind kept in a map of the settings block (signals, whenever rows, verb ways, shortcuts, programs, icons, services) is written \"off\" there; one kept in a list (causes, secret fields) gets an entry replacing it with off; a setting, which always has a value, gets PlayBlocks' own value here. Operations are the program's and never switched off",
  example: 'npx playblocks defs.change project/Pega/verb/click --action off',
  tags: WRITE,
  params: {
    at: { type: 'string', required: true, pos: 0, desc: 'an entry pointer: project/Pega/verb/click' },
    action: { type: 'string', required: true, enum: ['off', 'inherit'], desc: 'off or inherit' },
  },
  async run(i: { at: string; action: 'off' | 'inherit' }, ctx) {
    const { kinds = [] } = await read<Words>(ctx, 'grammar.words');
    const at = await resolve(ctx, parse(i.at), kinds);
    if (!at?.kind || !at.key || at.profile === SHIPPED)
      throw new PbError(
        'E_INPUT',
        `defs.change changes an entry of the project or a profile (project/<profile>/<kind>/<key>), not ${i.at}`,
      );
    const { profile, kind } = at as Required<At>;
    // The key as the registry spells it (Button for button): words and types are kept in that case.
    const all = await read<Words>(ctx, 'grammar.words', { kind });
    const key = all.entries.find((e) => e.key.toLowerCase() === at.key!.toLowerCase())?.key ?? at.key!;
    const inProfile = profile === 'default' ? {} : { profile };
    const done = (via: string) => ({ entry: i.at, action: i.action, via });
    const grammar = (action: string) =>
      read(ctx, 'profile.grammar', { name: profile, action, key }).then(() =>
        done(`profile.grammar ${action}`),
      );
    const wordKinds = new Set(kinds.filter((k) => k.layer).map((k) => k.key));
    const isWord = wordKinds.has(kind) || kind === 'type' || kind === 'valuetype';
    if (i.action === 'off') {
      if (isWord || kind === 'template' || kind === 'word kind') return grammar('remove');
      if (MAP_SECTIONS[kind]) {
        await read(ctx, 'settings.set', { key: MAP_SECTIONS[kind], entry: key, value: 'off', ...inProfile });
        return done(`settings.set ${MAP_SECTIONS[kind]} ${key}: off`);
      }
      if (LIST_SECTIONS[kind]) {
        const value =
          kind === 'cause' ? { replaces: key, when: '', cause: 'off' } : { replaces: key, off: true };
        await read(ctx, 'settings.set', { key: LIST_SECTIONS[kind], append: true, value, ...inProfile });
        return done(`settings.set ${LIST_SECTIONS[kind]}: ${key} off`);
      }
      if (kind === 'setting') {
        // A setting always has a value: off is PlayBlocks' own value, given here.
        const st = await read<{ defaults: Record<string, unknown> }>(ctx, 'settings.show');
        if (!(key in st.defaults))
          throw new PbError(
            'E_INPUT',
            `${key} has no value of PlayBlocks' own to give here: set one with settings.set`,
          );
        await read(ctx, 'settings.set', { key, value: st.defaults[key], ...inProfile });
        return done(`settings.set ${key}: PlayBlocks' default`);
      }
      throw new PbError(
        'E_INPUT',
        `an ${kind} is part of the program, not of a profile: it is never switched off`,
      );
    }
    // inherit: a word switched off here comes back first.
    const g = await read<{
      remove?: string[];
      words?: { key: string }[];
      templates?: { key?: string; id?: string }[];
      kinds?: { key: string }[];
    }>(ctx, 'profile.grammar', { name: profile, action: 'show' });
    const lower = key.toLowerCase();
    const inList = (l?: { key?: string; id?: string }[]) =>
      l?.some((x) => (x.key ?? x.id ?? '').toLowerCase() === lower);
    if (
      g.remove?.some((x) => x.toLowerCase() === lower) ||
      inList(g.words) ||
      inList(g.templates) ||
      inList(g.kinds)
    )
      return grammar('restore');
    if (kind === 'type') {
      try {
        await read(ctx, 'categories.reset', { name: key, ...inProfile });
        return done('categories.reset');
      } catch (err) {
        if (!('profile' in inProfile) || (err as PbError).code !== 'E_NOT_FOUND') throw err;
        await read(ctx, 'profile.entry', { name: profile, section: 'types', key, action: 'reset' });
        return done('profile.entry reset');
      }
    }
    if (kind === 'valuetype') {
      await read(ctx, 'valuetypes.remove', { name: key, ...inProfile });
      return done('valuetypes.remove');
    }
    if (kind === 'setting') {
      await read(ctx, 'settings.set', { key, unset: true, ...inProfile });
      return done('settings.set --unset');
    }
    if (MAP_SECTIONS[kind]) {
      await read(ctx, 'settings.set', { key: MAP_SECTIONS[kind], entry: key, unset: true, ...inProfile });
      return done('settings.set --unset');
    }
    if (LIST_SECTIONS[kind]) {
      const section = LIST_SECTIONS[kind];
      const block = (
        profile === 'default' ? readMaster(ctx.cwd).header : profileSettings(ctx.cwd, profile)
      ) as Record<string, unknown>;
      const list = Array.isArray(block[section]) ? (block[section] as Record<string, unknown>[]) : [];
      const rest = list.filter((e) => listKey(kind, e).toLowerCase() !== lower);
      if (rest.length === list.length)
        throw new PbError('E_NOT_FOUND', `nothing given for ${key} in ${pointerOf(profile)} to take back`);
      await read(
        ctx,
        'settings.set',
        rest.length
          ? { key: section, value: rest, ...inProfile }
          : { key: section, unset: true, ...inProfile },
      );
      return done(`settings.set ${section}`);
    }
    throw new PbError('E_NOT_FOUND', `nothing given for ${key} in ${pointerOf(profile)} to take back`);
  },
});

/** PlayBlocks' own values as this project last saw them, to tell what an upgrade changed. */
const SEEN = (cwd: string) => join(cwd, '.playblocks', 'defaults-seen.json');
/** PlayBlocks' own values now: its settings' defaults and its Playwright defaults, flat by key. */
async function defaultsNow(ctx: OpContext): Promise<Record<string, unknown>> {
  const st = await read<{ defaults: Record<string, unknown> }>(ctx, 'settings.show');
  const pw = defaultConfig() as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(st.defaults ?? {})) out[`setting:${k}`] = v;
  // Its plumbing (reporter, run start and end, what it never reads) is not a value a project picks.
  for (const k of ['timeout', 'retries', 'fullyParallel', 'outputDir'])
    if (k in pw) out[`playwright:${k}`] = pw[k];
  for (const [k, v] of Object.entries((pw.use as Record<string, unknown>) ?? {}))
    if (k !== 'channel') out[`playwright:use.${k}`] = v;
  return out;
}
export const defaultsChanges = defineOp({
  name: 'defaults.changes',
  summary:
    "What PlayBlocks' own values (its settings' defaults and its Playwright defaults) are now that differ from the ones this project last saw, after an upgrade: each with its value then and now, to keep the new one or pin the old one (settings.set, pwconfig.set). --seen takes the values now as seen. The first time, it only takes them as seen",
  example: 'npx playblocks defaults.changes',
  tags: READ,
  params: { seen: { type: 'boolean', desc: 'take the values now as seen (the list is answered)' } },
  async run(i: { seen?: boolean }, ctx) {
    const now = await defaultsNow(ctx);
    const file = SEEN(ctx.cwd);
    const write = () => {
      mkdirSync(join(ctx.cwd, '.playblocks'), { recursive: true });
      writeFileSync(file, `${JSON.stringify(now, null, 2)}\n`);
    };
    if (!existsSync(file)) {
      write();
      return { changed: [], first: true };
    }
    let was: Record<string, unknown> = {};
    try {
      was = JSON.parse(readFileSync(file, 'utf8'));
    } catch {}
    const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
    const changed = [...new Set([...Object.keys(was), ...Object.keys(now)])]
      .filter((k) => !same(was[k], now[k]))
      .map((k) => {
        const [where, key] = [k.slice(0, k.indexOf(':')), k.slice(k.indexOf(':') + 1)];
        return { where, key, was: was[k], now: now[k] };
      });
    if (i.seen) write();
    return { changed };
  },
});

export const defsOps: OpDef[] = [defsTree, defsUsage, defsAdd, defsCopy, defsChange, defaultsChanges];
