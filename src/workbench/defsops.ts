// The Definitions explorer: the registry of definitions as a tree. The profile hierarchy first
// (PlayBlocks, the project, each profile folder nested inside it), then the kinds in force there,
// then each entry, whatever file it lives in, with that file and its mark (locked, inherited, own,
// overrides, removed). It reads `grammar.words` for each profile through the op registry and never
// writes; `defs.add` adds a definition by routing it to the operation that owns its file.
import {
  type DefEntry,
  defineOp,
  type OpContext,
  type OpDef,
  PbError,
  type Registry,
} from '../registry/index.ts';
import { addWheneverLine, parseSentence, writeSecretField, writeSettingsBlock } from '../steps/index.ts';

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
  /** Group rows: own, overriding and inherited entries. */
  counts?: { own: number; overriding: number; inherited: number };
  expandable: boolean;
  /** Why it is not changed here. */
  readOnly?: string;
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
  if (!r) throw new PbError('E_STATE', 'the Definitions explorer needs the op registry');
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

function entryNode(e: DefEntry, profile: string, base: string): DefNode {
  const mark = markOf(e, profile);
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
    expandable: false,
    ...(mark === 'locked' ? { readOnly: LOCKED } : {}),
  };
}

async function children(ctx: OpContext, segs: string[], inherited: boolean): Promise<DefNode[]> {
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
  if (at.kind) {
    const out = here.entries
      .filter((e) => e.kind === at.kind)
      .map((e) => entryNode(e, at.profile, `${base}/${slug(at.kind!)}`))
      .filter((n) => inherited || n.mark === 'own' || n.mark === 'overrides' || at.profile === SHIPPED);
    for (const e of await removed(at.kind))
      out.push({
        name: e.key,
        pointer: `${base}/${slug(at.kind)}/${e.key}`,
        kind: 'entry',
        defKind: e.kind,
        mark: 'removed',
        from: labelOf(at.profile),
        detail: 'taken out here',
        expandable: false,
      });
    return out;
  }
  // A profile: its kinds with counts, then the profiles inside it.
  const gone = await removed();
  const out: DefNode[] = [];
  for (const k of kinds) {
    const es = here.entries.filter((e) => e.kind === k.key);
    if (!es.length && !gone.some((e) => e.kind === k.key)) continue;
    const marks = es.map((e) => markOf(e, at.profile));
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
    'The Definitions explorer, one level at a time, from the registry of definitions (grammar.words for each profile): the profile hierarchy (PlayBlocks, the project, each profile folder nested), then the kinds in force there with counts, then each entry with the file that defines it and its mark (locked, inherited, own, overrides, removed)',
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
  },
  async run(i: { at?: string; inherited?: boolean; find?: string }, ctx) {
    if (i.find) return { find: i.find, nodes: await findDefs(ctx, i.find) };
    const segs = parse(i.at);
    return { at: segs.join('/'), nodes: await children(ctx, segs, !!i.inherited) };
  },
});

export const defsUsage = defineOp({
  name: 'defs.usage',
  summary:
    'What changing an entry where it is defined would reach: the project and the profiles where that definition is the one in force, and the tests that run under them (at least)',
  tags: READ,
  params: {
    at: { type: 'string', required: true, pos: 0, desc: 'an entry pointer: project/Pega/type/Thing' },
  },
  async run(i: { at: string }, ctx) {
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
      note: 'tests counted as at least: a step may choose its profile when it runs',
    };
  },
});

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

export const defsOps: OpDef[] = [defsTree, defsUsage, defsAdd];
