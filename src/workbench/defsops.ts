// The profile editor's operations: the registry of definitions as a tree. The profile hierarchy
// first (PlayBlocks, the project, each profile folder nested inside it), then the kinds in force
// there, then each entry, whatever file it lives in, with that file and its mark (locked, inherited,
// own, overrides, removed); a setting also with its value. `defs.tree` reads `grammar.words` for each
// profile through the op registry and never writes. The changes are the same for every kind: a
// definition is a file of its own in its profile's folder (`definitionstore.ts` writes it), but for the
// few a kind keeps on the profile's block (`keeps`), and nothing here names a kind for them: `defs.show`
// gives one as it is written, `defs.add` adds, `defs.copy` makes an entry a profile's own, `defs.change`
// switches one off or takes back what a profile gives, `defs.usage` says what a change would reach.
import {
  checkDefinition,
  type DefEntry,
  defineOp,
  holdsCode,
  isCode,
  type KindDef,
  type KindWrite,
  nameKey,
  type OpContext,
  type OpDef,
  partsOfKind,
  PbError,
  type Registry,
  withArticle,
} from '../registry/index.ts';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defaultConfig } from '../config/index.ts';
import { codeGiven } from '../data/index.ts';
import { DEFINITIONS, WORDS } from '../backbone/index.ts';
import {
  chainTo,
  copiedFrom,
  CUSTOM_STEP,
  definitionInForce,
  definitionsOf,
  kindsHere,
  ownDefinition as definitionFile,
  profileFolders,
  profileSettings,
  quietProblems,
  readClaim,
  readUnder,
  refusedUnder,
  removeDefinition,
  slotLost,
  stepEngine,
  writeDefinition,
  withoutWrong,
  writtenDefinition,
} from '../steps/index.ts';
import { stepCalls } from '../spec-steps/index.ts';
import { stepsFiles } from './stepsfiles.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;
const WRITE = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' } as const;

/** One row of the tree. */
interface DefNode {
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
  /** Why it is not in force, though the profile gives it: something is wrong with it. */
  refused?: string;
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
  /** A word tag: whether the step menus offer the words carrying it. */
  menus?: boolean;
}
type Mark = 'locked' | 'inherited' | 'own' | 'overrides' | 'removed';

const SHIPPED = 'PlayBlocks';
const PROJECT = 'project';
const LOCKED =
  'shipped with PlayBlocks: adding it again in the project or a profile makes its own copy there';

interface Kind {
  key: string;
  /** The name people say for one of it, where that is not its id (`element type` for `type`). */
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

/** The project's profiles (nested ones as Pega/Claims), its default profile left out: that is the project. */
const profileNames = (cwd: string): string[] =>
  profileFolders(cwd)
    .filter((n) => n !== 'default')
    .sort((a, b) => a.localeCompare(b));

/** A pointer read: the profile (PlayBlocks, default, or a folder name), then a kind and a key. */
interface At {
  profile: string;
  kind?: string;
  key?: string;
}
function resolve(ctx: OpContext, segs: string[], kinds: Kind[]): At | undefined {
  if (!segs.length) return undefined;
  // A kind by its id or by the name people say, with spaces or dashes: element-type is type.
  const plain = (s: string) => s.trim().toLowerCase().replaceAll('-', ' ');
  const kindOf = (s: string) =>
    kinds.find((k) => [k.key, k.name ?? k.key].some((n) => plain(n) === plain(s)))?.key;
  const tail = (rest: string[], profile: string): At => {
    if (!rest.length) return { profile };
    const kind = kindOf(rest[0]);
    if (!kind)
      throw new PbError('E_NOT_FOUND', `no kind ${rest[0]} in ${profile}`, {
        candidates: kinds.map((k) => slug(k.name ?? k.key)),
        ...(existsSync(join(ctx.cwd, 'profiles', ...segs.slice(1, 2)))
          ? {
              possibleCause: `this may be because profiles/${segs[1]} is only a folder: one is a profile when it holds a profile.ts (profile.new makes it)`,
            }
          : {}),
      });
    return { profile, kind, ...(rest.length > 1 ? { key: rest.slice(1).join('/') } : {}) };
  };
  if (segs[0] === SHIPPED) return tail(segs.slice(1), SHIPPED);
  if (segs[0] !== PROJECT)
    throw new PbError('E_NOT_FOUND', `no Definitions node ${segs.join('/')}`, {
      candidates: [SHIPPED, PROJECT],
    });
  const rest = segs.slice(1);
  const names = profileNames(ctx.cwd);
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
function markOf(e: DefEntry, profile: string): Mark {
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
    ...(e.kind === 'tag' ? { menus: e.group !== 'not in menus' } : {}),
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
  const chain = profile === SHIPPED ? [] : chainTo(ctx.cwd, profile);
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
  const at = resolve(ctx, segs, kinds)!;
  const here = at.profile === top ? words : await inForce(ctx, at.profile);
  const base = pointerOf(at.profile);
  if (at.key) return [];
  // Entries the profile itself takes out, from where they are defined.
  const removed = async (kind?: string) => {
    if (at.profile === SHIPPED) return [];
    const all = await read<Words>(ctx, 'grammar.words', kind ? { kind } : {});
    return all.entries.filter((e) => e.removedIn?.includes(labelOf(at.profile)));
  };
  // Its own that something is wrong with: they are not in force, and opened here to be mended.
  const wrong =
    at.profile === SHIPPED
      ? []
      : refusedUnder(ctx.cwd, at.profile).filter(({ own }) =>
          definitionsOf(ctx.cwd, at.profile).some((d) => d.path === own.path),
        );
  /** The entries of one kind at the profile: in force (all, or its own only), the ones it takes out and those refused. */
  const entriesOf = async (kind: string, gone: Words['entries']) => {
    const refused = wrong.filter((r) => r.own.kind === kind);
    const list = here.entries
      .filter(
        (e) => e.kind === kind && !refused.some((r) => nameKey(e.kind, r.own.key) === nameKey(e.kind, e.key)),
      )
      .map((e) => entryNode(e, at.profile, `${base}/${slug(kind)}`));
    for (const { own, error } of refused)
      list.push({
        name: own.key,
        pointer: `${base}/${slug(kind)}/${own.key}`,
        kind: 'entry',
        defKind: kind,
        mark: 'own',
        from: labelOf(at.profile),
        file: own.file,
        detail: preview(String(own.parts.about ?? '')) ?? '',
        refused: error.message,
        expandable: false,
      });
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
    const refused = wrong.filter((r) => r.own.kind === k.key);
    const es = here.entries.filter(
      (e) => e.kind === k.key && !refused.some((r) => nameKey(e.kind, r.own.key) === nameKey(e.kind, e.key)),
    );
    if (!es.length && !refused.length && !gone.some((e) => e.kind === k.key)) continue;
    let marks: Mark[] = [...es.map((e) => markOf(e, at.profile)), ...refused.map(() => 'own' as const)];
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
  const names = profileNames(ctx.cwd);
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
  for (const n of profileNames(ctx.cwd))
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

const defsTree = defineOp({
  name: 'defs.tree',
  group: 'definitions',
  summary:
    'The profile editor, one level at a time: the profiles (PlayBlocks, the project, each folder nested), the kinds in force with counts, then each entry with its file and mark (locked, inherited, own, overrides, removed) and, where it is not in force because something is wrong with it, why (refused); a setting with its value, the layers that set it and whether it is run-wide',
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

const defsUsage = defineOp({
  name: 'defs.usage',
  group: 'definitions',
  summary:
    'What changing an entry where it is defined would reach: the project and the profiles where that definition is the one in force, and the tests that run under them (at least)',
  example: 'npx playblocks defs.usage project/Pega/state/disabled --uses',
  tags: READ,
  params: {
    at: { type: 'string', required: true, pos: 0, desc: 'an entry pointer: project/Pega/type/Thing' },
    uses: {
      type: 'boolean',
      desc: "list the step lines of tests, of flows and of definitions' code whose reading holds the entry (switching it off stops them reading)",
    },
  },
  async run(i: { at: string; uses?: boolean }, ctx) {
    const segs = parse(i.at);
    const { kinds = [] } = await read<Words>(ctx, 'grammar.words');
    const at = resolve(ctx, segs, kinds);
    if (!at?.kind || !at.key || at.profile === SHIPPED)
      throw new PbError(
        'E_INPUT',
        `defs.usage needs an entry of the project or a profile (project/<profile>/<kind>/<key>), not ${i.at}`,
      );
    const owner = labelOf(at.profile);
    const reached: string[] = [];
    for (const n of ['default', ...profileNames(ctx.cwd)]) {
      if (at.profile !== 'default' && n !== at.profile && !n.startsWith(`${at.profile}/`)) continue;
      const w = await read<Words>(ctx, 'grammar.words', {
        here: true,
        profile: n,
        layers: true,
        kind: at.kind,
      });
      const e = w.entries.find((x) => nameKey(at.kind!, x.key) === nameKey(at.kind!, at.key!));
      if (e?.where[0]?.from === owner) reached.push(n === 'default' ? PROJECT : n);
    }
    // Tests: every spec runs under the project's profile setting; counted as "at least" because a
    // step may choose its profile at run time.
    const specs = await read<string[]>(ctx, 'spec.list');
    return {
      entry: `${pointerOf(at.profile)}/${slug(at.kind)}/${at.key}`,
      profiles: reached,
      atLeast: { tests: reached.length ? specs.length : 0 },
      ...(i.uses ? { uses: await linesUsing(ctx, at.key, kindOf(ctx, at.kind)) } : {}),
      note: 'tests counted as at least: a step may choose its profile when it runs',
    };
  },
});

/** The most step lines defs.usage lists. */
const MOST_LINES = 200;
/**
 * The step lines of the project whose reading holds a key, those of its tests, its flows and the code of its
 * definitions: one rule for every kind, a part of the reading (a word, a type, a state, a template) equal to the
 * key, any case. Quoted names keep their quotes in a reading, so a name matches only for a kind steps name in
 * quotes. A kind that no line writes by its name says itself which ones a line writes.
 */
async function linesUsing(ctx: OpContext, key: string, kind?: KindDef) {
  const quoted = kind?.step === 'name';
  const want = key.toLowerCase();
  const holds = (v: unknown): boolean =>
    typeof v === 'string'
      ? v.toLowerCase() === want || (quoted && v.toLowerCase() === `"${want}"`)
      : Array.isArray(v)
        ? v.some(holds)
        : v !== null && typeof v === 'object' && Object.values(v).some(holds);
  const out: { file: string; line: number; text: string }[] = [];
  for (const { file, profile } of stepsFiles(ctx.cwd))
    for (const c of stepCalls(readFileSync(join(ctx.cwd, file), 'utf8'))) {
      const { sentence, line, how } = c;
      if (sentence === undefined || out.length >= MOST_LINES) continue;
      const under = c.profile ?? profile;
      let reading: unknown;
      try {
        // What `pb.test` asks is a claim, which reads as the check it is.
        ({ reading } =
          how === 'test'
            ? readUnder(ctx.cwd, under, () => readClaim(sentence, stepEngine(ctx.cwd)))
            : await read<{ reading?: unknown }>(ctx, 'grammar.read', {
                line: sentence,
                ...(under === undefined ? {} : { profile: under }),
              }));
      } catch {
        continue;
      }
      const uses = kind?.written
        ? !!reading && kind.written(sentence).includes(nameKey(kind.id, key))
        : holds(reading);
      if (uses) out.push({ file, line, text: sentence });
    }
  return out;
}

/** A kind in force in a profile, by its id or the name people say for it. */
function kindOf(ctx: OpContext, name: string, profile = 'default'): KindDef | undefined {
  const plain = (s: string) => s.trim().toLowerCase().replaceAll('-', ' ');
  const wanted = plain(name);
  return kindsHere(ctx.cwd, chainTo(ctx.cwd, profile === SHIPPED ? undefined : profile)).find((k) =>
    [k.id, k.said ?? k.id].some((n) => plain(n) === wanted),
  );
}
/** What a kind that keeps its own definitions is handed to write, switch off or take back one. */
const writeTo = (ctx: OpContext, profile: string, key: string): Omit<KindWrite, 'value'> => ({
  cwd: ctx.cwd,
  profile,
  inProfile: profile === 'default' ? {} : { profile },
  key,
  call: async (op, input) => (await read<Record<string, unknown>>(ctx, op, input)) ?? {},
});

/** Put code given as text into a definition's parts, each piece at its path (`meaning.compare`). */
function putCode(value: Record<string, unknown>, code: Record<string, string>, kept?: string): void {
  if (kept) throw new PbError('E_INPUT', `${withArticle(kept)} is kept as plain values: it takes no code`);
  for (const [path, text] of Object.entries(code)) {
    if (typeof text !== 'string') throw new PbError('E_INPUT', `the code of ${path} is given as text`);
    const steps = path.split('.');
    const last = steps.pop()!;
    let at = value;
    for (const s of steps) at = (at[s] ??= {}) as Record<string, unknown>;
    if (!at || typeof at !== 'object')
      throw new PbError('E_INPUT', `${path} stands in a part that holds no parts`);
    at[last] = codeGiven(text, last);
  }
}

const defsAdd = defineOp({
  name: 'defs.add',
  group: 'definitions',
  summary:
    "Add a definition to the project or a profile, or give it again. Its kind says what one is made of (a part that is not the kind's, or a value that is not the part's, is refused and the parts are named), and every kind has the parts `above` (start from the definition above, or a layer's by its name) and `while` (in force only while this holds). It is a file of its own in the profile's folder, define(<kind>, <name>, { … }), but for settings, signals and whenever lines, which go on the profile's block. The whole chain is tried first: what a run would stop at (a word that would make a line read two ways, a type that leads nowhere, an example that does not hold) is refused and nothing is written",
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
      desc: 'its kind, by its id or the name people say (state, element type, setting …): grammar.words lists the kinds',
    },
    key: {
      type: 'string',
      required: true,
      desc: "its key: the word, the template's id, the type's name, the setting …",
    },
    value: {
      type: 'json',
      desc: "its definition: a map of the kind's parts (a word: about, example …; a setting: { value })",
    },
    keep: {
      type: 'boolean',
      desc: 'change only the parts given: the others stay as the profile has them, or as the definition above has them',
    },
    code: {
      type: 'json',
      desc: 'the parts that are code, which a value cannot hold: each by its path, with the code as text ({"meaning.compare":"(have, want) => have.length > want.length"})',
    },
    parked: {
      type: 'json',
      desc: 'the loose parts kept beside it and never in force, a list of maps ([{"variants":[…]}]), in place of those there; left out, those stay',
    },
  },
  async run(
    i: {
      at: string;
      kind: string;
      key: string;
      value?: Record<string, unknown>;
      keep?: boolean;
      code?: Record<string, string>;
      parked?: Record<string, unknown>[];
    },
    ctx,
  ) {
    const all = await read<Words>(ctx, 'grammar.words');
    const kinds = all.kinds ?? [];
    const segs = parse(i.at);
    const at = resolve(ctx, segs, kinds);
    if (!at || at.profile === SHIPPED || at.kind)
      throw new PbError(
        'E_INPUT',
        `defs.add adds to the project or a profile (project, project/Pega), not ${i.at}`,
      );
    const kind = kindOf(ctx, i.kind, at.profile);
    if (!kind)
      throw new PbError('E_INPUT', `no kind ${i.kind}`, { candidates: kinds.map((k) => k.name ?? k.key) });
    const said = kind.said ?? kind.id;
    if (kind.program)
      throw new PbError('E_INPUT', `${withArticle(said)} is part of the program: none is added to a project`);
    const value = (i.value ?? {}) as Record<string, unknown>;
    if (typeof value !== 'object' || Array.isArray(value))
      throw new PbError('E_INPUT', 'the --value of a definition is a map');
    if (i.parked && !(Array.isArray(i.parked) && i.parked.every((p) => p && typeof p === 'object')))
      throw new PbError('E_INPUT', 'the --parked of a definition is a list of maps');
    const { keeps } = kind;
    const code = Object.entries(i.code ?? {});
    const ofParked = ([path]: [string, string]) => path.startsWith('parked.');
    const put = (into: Record<string, unknown>, some: [string, string][]) => {
      if (some.length) putCode(into, Object.fromEntries(some), keeps && !keeps.section ? said : undefined);
    };
    const parts = { ...value };
    put(
      parts,
      code.filter((c) => !ofParked(c)),
    );
    const asText = partsOfKind(kind)
      .flatMap(({ key, runs }) => (runs === true ? [key] : (runs ?? []).map((k) => `${key}.${k}`)))
      .find((path) => typeof path.split('.').reduce<any>((v, k) => v?.[k], parts) === 'string');
    if (asText)
      throw new PbError(
        'E_INPUT',
        `"${asText}" is code, which a value cannot hold: it is given beside it, --code '{"${asText}":"…"}'`,
      );
    // The code of the parked parts comes with them (`parked.0.run`); without them, those there stay.
    const { parked } = i;
    if (parked) put({ parked }, code.filter(ofParked));
    if (!keeps) {
      const place = { cwd: ctx.cwd, profile: at.profile, kind, key: i.key };
      // A custom step of the same words with other slots is the same one, given again.
      const was = definitionFile(place)?.key;
      const file = writeDefinition(place, parts, { keep: i.keep, parked });
      const replaced =
        was !== undefined && was.toLowerCase() !== i.key.toLowerCase() ? { replaced: was } : {};
      return { at: pointerOf(at.profile), kind: kind.id, key: i.key, via: 'its own file', file, ...replaced };
    }
    const problems = checkDefinition(kind, parts);
    if (problems.length)
      throw new PbError('E_INPUT', `not ${withArticle(said)}: ${problems.join('; ')}`, {
        possibleCause: `the value may name a part another kind has: ${withArticle(said)} is made of ${
          partsOfKind(kind)
            .map((p) => p.key)
            .join(', ') || 'its key alone'
        }`,
      });
    const written = await keeps.add({ ...writeTo(ctx, at.profile, i.key), value: parts });
    return { at: pointerOf(at.profile), kind: kind.id, key: i.key, ...written };
  },
});

/** The code among a definition's parts, each piece by its path, and the parts without it. */
function codeApart(parts: Record<string, unknown>): {
  parts: Record<string, unknown>;
  code: Record<string, string>;
} {
  const code: Record<string, string> = {};
  const plain = (v: unknown, path: string): unknown => {
    if (isCode(v)) {
      code[path] = v.code;
      return undefined;
    }
    if (!holdsCode(v)) return v;
    if (Array.isArray(v)) return v.map((x, k) => plain(x, `${path}.${k}`) ?? null);
    return Object.fromEntries(
      Object.entries(v as object).flatMap(([k, x]) => {
        const said = plain(x, path ? `${path}.${k}` : k);
        return said === undefined ? [] : [[k, said]];
      }),
    );
  };
  return { parts: plain(parts, '') as Record<string, unknown>, code };
}

const defsShow = defineOp({
  name: 'defs.show',
  group: 'definitions',
  summary:
    'One definition as it is written: its parts (the code among them apart, each piece by its path, `parked.0.run` in a parked one), the layer that gives it (from) and whether the profile gives it itself (own), its file, the loose parts parked in it, what stands beside it that nothing reads (outside), and why it is not in force when it is refused. What defs.add takes is what this gives',
  example: 'npx playblocks defs.show project/Pega/type/Picker',
  tags: READ,
  params: {
    at: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'an entry pointer: project/Pega/verb/archive, PlayBlocks/type/Button',
    },
  },
  async run(i: { at: string }, ctx) {
    const { kinds = [] } = await read<Words>(ctx, 'grammar.words');
    const at = resolve(ctx, parse(i.at), kinds);
    if (!at?.kind || !at.key)
      throw new PbError('E_INPUT', `defs.show shows an entry (<profile>/<kind>/<key>), not ${i.at}`);
    const kind = kindOf(ctx, at.kind, at.profile)!;
    if (kind.program || kind.keeps)
      throw new PbError(
        'E_INPUT',
        `${withArticle(kind.said ?? kind.id)} is no file of its own: defs.tree shows it with its value`,
      );
    const d = writtenDefinition(ctx.cwd, at.profile === SHIPPED ? undefined : at.profile, kind, at.key);
    if (!d)
      throw new PbError('E_NOT_FOUND', `no ${kind.said ?? kind.id} "${at.key}" in ${pointerOf(at.profile)}`);
    const { parts, parked, ...rest } = d;
    const said = parts && codeApart(parts);
    const beside = parked && codeApart({ parked });
    return {
      kind: kind.id,
      key: at.key,
      ...rest,
      ...(said ? { parts: said.parts } : { off: true }),
      ...beside?.parts,
      code: { ...said?.code, ...beside?.code },
    };
  },
});

/**
 * Copy an entry, as it is in force where it is now, into a profile as that profile's own: no link
 * back, so later changes where it came from do not reach the copy, which says what it was copied from.
 */
const defsCopy = defineOp({
  name: 'defs.copy',
  group: 'definitions',
  summary:
    'Copy an entry into the project or a profile as its own (a built-in one overridden there, or one copied across from another profile): the definition as it is in force where it is now, whole, with where it was copied from; no link back',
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
    const at = resolve(ctx, parse(i.from), kinds);
    if (!at?.kind || !at.key)
      throw new PbError('E_INPUT', `defs.copy copies an entry (<profile>/<kind>/<key>), not ${i.from}`);
    const words = await inForce(ctx, at.profile === SHIPPED ? SHIPPED : at.profile);
    const kind = kindOf(ctx, at.kind, at.profile)!;
    const listed = words.entries.find(
      (x) => x.kind === at.kind && nameKey(x.kind, x.key) === nameKey(x.kind, at.key!),
    );
    const from = kind.keeps
      ? undefined
      : definitionInForce(
          ctx.cwd,
          at.profile === SHIPPED ? undefined : at.profile,
          kind,
          listed?.key ?? at.key,
        );
    // An element type the profile takes from another is in force there and no entry of its own.
    const e = listed ?? from;
    if (!e) throw new PbError('E_NOT_FOUND', `no ${at.kind} ${at.key} in ${i.from}`);
    const to = resolve(ctx, parse(i.to), kinds);
    if (!to || to.kind || to.profile === SHIPPED)
      throw new PbError('E_INPUT', `defs.copy copies into the project or a profile, not ${i.to}`);
    const key = i.key ?? e.key;
    const renamed = nameKey(kind.id, key) !== nameKey(kind.id, e.key);
    // Its other names, and what is PlayBlocks' alone (a word's being fixed, a locked tag), stay with the
    // name they are of.
    const own = (value: Record<string, unknown>) => {
      if (!renamed) return value;
      const { fixed: _f, tags, ...rest } = value;
      for (const part of kind.names ?? []) delete rest[part];
      const free = (tags as string[] | undefined)?.filter((t) => !DEFINITIONS.tags?.[t]?.locked);
      return { ...rest, ...(free?.length ? { tags: free } : {}) };
    };
    if (kind.keeps) {
      const {
        key: _k,
        kind: _kind,
        where: _w,
        group: _g,
        removedIn: _r,
        ...rest
      } = e as unknown as Record<string, unknown>;
      const value = kind.keeps.definition
        ? await kind.keeps.definition(writeTo(ctx, at.profile, e.key))
        : rest;
      const r = await read<Record<string, unknown>>(ctx, 'defs.add', {
        at: i.to,
        kind: at.kind,
        key,
        value: own(value),
      });
      return { ...r, from: i.from };
    }
    if (!from) throw new PbError('E_INPUT', `${e.key} is part of the program: it has no definition to copy`);
    if (renamed && from.parts.above === 'PlayBlocks')
      throw new PbError(
        'E_INPUT',
        `the ${kind.said ?? kind.id} "${e.key}" is read by code of PlayBlocks' own, which is not copied under another name`,
        {
          possibleCause: `this may be a new one to make as a variant of it (${key}, of: '${e.key}'), which keeps all of it`,
        },
      );
    const lost = kind.id === CUSTOM_STEP ? slotLost(e.key, key, from.parts) : undefined;
    if (lost !== undefined)
      throw new PbError(
        'E_INPUT',
        `the code of "${e.key}" reads its slot "${lost}", and "${key}" has none of that name`,
        {
          possibleCause:
            'this may be because the copy calls its slots otherwise: its words may be others, and a slot its code reads keeps its name',
        },
      );
    const replaced = !!definitionInForce(ctx.cwd, to.profile, kind, key);
    const file = writeDefinition(
      { cwd: ctx.cwd, profile: to.profile, kind, key },
      { ...own(from.parts), copied: copiedFrom(from.from) },
      { code: from.code },
    );
    return {
      at: pointerOf(to.profile),
      kind: kind.id,
      key,
      via: 'its own file',
      file,
      from: i.from,
      ...(replaced ? { replaced: true } : {}),
    };
  },
});

/** What only a step would show of the definitions of every profile, each by its file. */
const ledNowhere = (cwd: string): string[] =>
  profileFolders(cwd).flatMap((name) => {
    try {
      return quietProblems(cwd, chainTo(cwd, name)).map((p) => `${p.own.file}: ${p.problem}`);
    } catch {
      // A profile that does not load says so itself.
      return [];
    }
  });

const defsChange = defineOp({
  name: 'defs.change',
  group: 'definitions',
  summary:
    'Switch an entry off in the project or a profile (off: gone here and in the profiles inside), or take back what is given there (inherit: the one from above again). Off, its file says so and keeps the parts it had, parked; what rests on a word goes with it. A setting gets PlayBlocks\' own value, a signal and a whenever row are written "off" on the profile\'s block. A definition that then leads nowhere is listed under leaves (defs.usage --uses lists the lines of tests that say the entry). A kind that is part of the program (an operation) is never switched off',
  example: 'npx playblocks defs.change project/Pega/verb/click --action off',
  tags: WRITE,
  params: {
    at: { type: 'string', required: true, pos: 0, desc: 'an entry pointer: project/Pega/verb/click' },
    action: { type: 'string', required: true, enum: ['off', 'inherit'], desc: 'off or inherit' },
  },
  async run(i: { at: string; action: 'off' | 'inherit' }, ctx) {
    const { kinds = [] } = await read<Words>(ctx, 'grammar.words');
    const at = resolve(ctx, parse(i.at), kinds);
    if (!at?.kind || !at.key || at.profile === SHIPPED)
      throw new PbError(
        'E_INPUT',
        `defs.change changes an entry of the project or a profile (project/<profile>/<kind>/<key>), not ${i.at}`,
      );
    const { profile } = at as Required<At>;
    const kind = kindOf(ctx, at.kind, profile)!;
    // The key as the registry spells it (Button for button): words and types are kept in that case.
    const all = await read<Words>(ctx, 'grammar.words', { kind: at.kind });
    const key = all.entries.find((e) => nameKey(e.kind, e.key) === nameKey(e.kind, at.key!))?.key ?? at.key!;
    if (kind.program)
      throw new PbError(
        'E_INPUT',
        `${withArticle(kind.said ?? kind.id)} is part of the program, not of a profile: it is never switched off`,
      );
    const place = { cwd: ctx.cwd, profile, kind, key };
    const { keeps } = kind;
    // What the profile's block keeps, no definition names.
    const before = keeps ? [] : ledNowhere(ctx.cwd);
    const leaves = () => {
      const now = ledNowhere(ctx.cwd).filter((x) => !before.includes(x));
      return now.length ? { leaves: now } : {};
    };
    const ownWay = i.action === 'off' ? keeps?.off : keeps?.inherit;
    // One a file switches off is taken back there, wherever its kind keeps what it gives.
    const offHere = i.action === 'inherit' && keeps && definitionFile(place)?.off;
    if (ownWay && !offHere) {
      const { via, file } = await ownWay(writeTo(ctx, profile, key));
      return { entry: i.at, action: i.action, via, ...(file ? { file } : {}) };
    }
    const file = i.action === 'off' ? writeDefinition(place, 'off') : removeDefinition(place);
    return { entry: i.at, action: i.action, via: 'its own file', file, ...leaves() };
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
const defaultsChanges = defineOp({
  name: 'defs.changed',
  group: 'definitions',
  summary:
    'After a PlayBlocks upgrade, which of its own values (settings, Playwright defaults) changed since this project last saw them, then and now; --seen takes them as seen',
  example: 'npx playblocks defs.changed',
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

/** An operation on definitions as far as the project can be read: one that is wrong is told of as refused, and hides no other. */
const asFarAsItReads = (op: OpDef): OpDef => ({
  ...op,
  run: (input, ctx) => withoutWrong(ctx.cwd, () => op.run(input, ctx)),
});

export const defsOps: OpDef[] = [
  ...[defsTree, defsUsage, defsShow, defsAdd, defsCopy, defsChange].map(asFarAsItReads),
  defaultsChanges,
];
