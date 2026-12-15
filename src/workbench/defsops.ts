// The Definitions tree (GUI plan W6, 4.4): one lazily read tree over the master block, the grammar
// (locked law, read only), PlayBlocks' built-in profiles and the project's profiles, each profile's
// groups and their entries with a provenance mark. It is a view over the ops that own each part
// (profile.*, valuetypes.*, grammar.words, attention.rules): it reads them through the registry
// and never writes, so what an agent reads here is exactly what the person's tree shows.
import { PACKS } from '../describe/index.ts';
import { defineOp, type OpContext, type OpDef, PbError, type Registry } from '../registry/index.ts';

const READ = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

/** One row of the tree. */
export interface DefNode {
  name: string;
  /** Its stable pointer, without the "defs:" prefix: Pega/Claims/types/Dropdown. */
  pointer: string;
  kind:
    | 'master'
    | 'grammar'
    | 'category'
    | 'word'
    | 'builtins'
    | 'builtin'
    | 'profiles'
    | 'profile'
    | 'group'
    | 'entry'
    | 'new';
  /** Provenance (4.4): locked, inherited, own, overrides, conditional, removed, repointed, clash. */
  mark?: Mark;
  /** Where it comes from (the layer), for inherited and locked rows. */
  from?: string;
  detail?: string;
  /** Group rows: "12 own · 3 overriding · +141 inherited". */
  counts?: { own: number; overriding: number; inherited: number };
  expandable: boolean;
  /** Not editable in the GUI yet: shipped law, or a word kind whose storage is not decided. */
  readOnly?: string;
}
export type Mark =
  | 'locked'
  | 'inherited'
  | 'own'
  | 'overrides'
  | 'conditional'
  | 'removed'
  | 'repointed'
  | 'clash';

const SECTIONS: [string, string][] = [
  ['settings', 'Settings block'],
  ['types', 'Element types'],
  ['valuetypes', 'Value types'],
  ['verbs', 'Verbs'],
  ['words', 'Words and meanings'],
  ['shortcuts', 'Shortcuts'],
  ['programs', 'Programs'],
  ['icons', 'Icons'],
  ['services', 'Services'],
  ['causes', 'Possible causes'],
  ['secretFields', 'Secret fields'],
];
const LAW = 'the grammar is locked law, read only';

interface Effective {
  section: string;
  key: string;
  value: unknown;
  from: string;
  own: boolean;
  entry?: { removed?: boolean; from?: string; when?: string };
  layers: { from: string; value: unknown }[];
}

function registryOf(ctx: OpContext): Registry {
  const r = ctx.services.registry as Registry | undefined;
  if (!r) throw new PbError('E_STATE', 'the Definitions tree needs the op registry');
  return r;
}
async function read<T>(ctx: OpContext, op: string, input: Record<string, unknown> = {}): Promise<T> {
  return (await registryOf(ctx)
    .get(op)
    .run(input as never, ctx)) as T;
}

const builtIn = (from: string) =>
  from === 'PlayBlocks' || from.startsWith('builtin:') || /^built-in/.test(from);
/** The mark of one effective entry (4.4's table, in its order of strength). */
export function markOf(e: Effective): Mark {
  if (e.entry?.removed) return 'removed';
  if (e.entry?.when) return 'conditional';
  if (e.entry?.from) return 'repointed';
  if (e.own) return e.layers.length > 1 ? 'overrides' : 'own';
  return builtIn(e.from) ? 'locked' : 'inherited';
}
const preview = (v: unknown) => {
  const s = typeof v === 'string' ? v : JSON.stringify(v);
  return s && s.length > 60 ? `${s.slice(0, 59)}…` : s;
};

/** The profile names, nested by "/", as the project's folders hold them. */
async function profileNames(ctx: OpContext): Promise<string[]> {
  // profile.list names the top-level profiles; a nested profile (Pega/Claims) is a folder inside one.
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
  return [...names].sort((a, b) => a.localeCompare(b));
}

async function children(ctx: OpContext, segs: string[], inherited: boolean): Promise<DefNode[]> {
  const p = (...s: string[]) => [...segs, ...s].join('/');
  if (!segs.length)
    return [
      { name: 'Master block (project settings)', pointer: 'master', kind: 'master', expandable: false },
      {
        name: 'Grammar (locked law, read only)',
        pointer: 'grammar',
        kind: 'grammar',
        expandable: true,
        readOnly: LAW,
      },
      {
        name: 'PlayBlocks built-in profiles',
        pointer: 'builtin',
        kind: 'builtins',
        mark: 'locked',
        expandable: true,
      },
      { name: 'Project profiles', pointer: 'profiles', kind: 'profiles', expandable: true },
      // The project's own definitions outside any profile (its root files): what categories.set and
      // valuetypes.save write without --profile.
      {
        name: "The project's own (outside profiles)",
        pointer: 'project',
        kind: 'profiles',
        expandable: true,
      },
    ];
  const [top, ...rest] = segs;
  if (top === 'grammar') {
    const inv = await read<{
      kinds: { key: string; layer?: string; about: string }[];
      entries: { key: string; kind: string }[];
    }>(ctx, 'grammar.words');
    if (!rest.length)
      return inv.kinds
        .filter((c) => c.layer)
        .map((c) => ({
          name: c.key,
          pointer: p(c.key),
          kind: 'category',
          mark: 'locked',
          detail: `${c.layer} · ${inv.entries.filter((e) => e.kind === c.key).length} words`,
          expandable: true,
          readOnly: LAW,
        }));
    return inv.entries
      .filter((e) => e.kind === rest[0])
      .map((e) => ({
        name: e.key,
        pointer: p(e.key),
        kind: 'word',
        mark: 'locked',
        detail: e.kind,
        expandable: false,
        readOnly: LAW,
      }));
  }
  if (top === 'builtin') {
    // profile.tree prints the shipped tree as indented lines; read its names and nesting.
    const tr = await read<{ lines: string[] } | { lines: string[] }[]>(ctx, 'profile.tree');
    const t = Array.isArray(tr) ? tr[0] : tr;
    const rows = t.lines
      .map((l) => /^( *)[*-] ([^:(]+?)(?:: (.*)| \((.*)\))?$/.exec(l))
      .filter((m): m is RegExpExecArray => !!m)
      .map((m) => ({ depth: m[1].length / 2, name: m[2].trim(), detail: (m[3] ?? m[4] ?? '').trim() }));
    // A built-in profile's own entries: after its name, a group (types, prefixes, …).
    const groupAt = rest.findIndex((x) => BUILTIN_GROUPS.includes(x));
    if (groupAt > 0) return builtinEntries(ctx, rest.slice(0, groupAt), rest[groupAt], p);
    // The path below "builtin" names a row by its ancestors; list that row's direct children.
    let from = 0;
    let depth = 0;
    for (const seg of rest) {
      const k = rows.findIndex((r, j) => j >= from && r.depth === depth && r.name === seg);
      if (k < 0) throw new PbError('E_NOT_FOUND', `no built-in profile ${rest.join('/')}`);
      from = k + 1;
      depth++;
    }
    const out: DefNode[] = [];
    for (let j = from; j < rows.length && rows[j].depth >= depth; j++) {
      if (rows[j].depth !== depth) continue;
      out.push({
        name: rows[j].name,
        pointer: p(rows[j].name),
        kind: 'builtin',
        mark: 'locked',
        detail: rows[j].detail,
        expandable: rows[j + 1]?.depth === depth + 1,
        readOnly: 'shipped with PlayBlocks: copy an entry into a project profile to change it',
      });
    }
    if (rest.length) out.push(...builtinGroups(rest.at(-1)!, p));
    return out;
  }
  if (top === 'project') return projectChildren(ctx, rest, p);
  if (top !== 'profiles') throw new PbError('E_NOT_FOUND', `no Definitions node ${segs.join('/')}`);
  const names = await profileNames(ctx);
  // A profile path is the longest prefix of rest that names a profile; what follows is group/entry.
  let k = rest.length;
  while (k > 0 && !names.includes(rest.slice(0, k).join('/'))) k--;
  const profile = rest.slice(0, k).join('/');
  const tail = rest.slice(k);
  if (!tail.length) {
    const nested = names.filter((n) => n.split('/').length === k + 1 && (!k || n.startsWith(`${profile}/`)));
    const out: DefNode[] = nested.map((n) => ({
      name: n.split('/').at(-1)!,
      pointer: `profiles/${n}`,
      kind: 'profile',
      expandable: true,
    }));
    if (profile)
      out.unshift(
        ...SECTIONS.map(([id, name]) => ({
          name,
          pointer: p(id),
          kind: 'group' as const,
          expandable: id !== 'settings',
        })),
      );
    if (!k && rest.length) throw new PbError('E_NOT_FOUND', `no profile ${rest.join('/')}`);
    out.push({ name: '+ New profile…', pointer: p('+new'), kind: 'new', expandable: false });
    return out;
  }
  const [group, ...leaf] = tail;
  if (group === 'valuetypes') {
    // Value types follow the chain too: the profile's own, then the
    // project's, then PlayBlocks'.
    type V = { name: string; of?: string; from?: string; description?: string; profile?: string };
    const vts = await read<V[]>(ctx, 'valuetypes.list', { profile });
    const shipped = new Set(
      (await read<V[]>(ctx, 'valuetypes.list', {})).filter((v) => v.from === 'PlayBlocks').map((v) => v.name),
    );
    const under = leaf.length ? leaf.at(-1) : undefined;
    const markV = (v: V): { mark: Mark; from: string } =>
      v.profile === profile
        ? { mark: shipped.has(v.name) ? 'overrides' : 'own', from: profile }
        : v.profile
          ? { mark: 'inherited', from: v.profile }
          : v.from === 'PlayBlocks'
            ? { mark: 'locked', from: 'PlayBlocks' }
            : profile === 'default'
              ? { mark: 'own', from: 'the project' }
              : { mark: 'inherited', from: 'the project' };
    return vts
      .filter((v) => (under ? v.of === under : !v.of || !vts.some((x) => x.name === v.of)))
      .filter((v) => inherited || under || ['own', 'overrides'].includes(markV(v).mark))
      .map((v) => ({
        name: v.name,
        pointer: p(v.name),
        kind: 'entry' as const,
        ...markV(v),
        detail: v.description ? preview(v.description) : '',
        expandable: vts.some((x) => x.of === v.name),
      }));
  }
  if (group === 'words') {
    // The profile's own words and meanings (profile.grammar), each layer of its chain read the same
    // way; with inherited, every word of the grammar in force too, locked.
    type G = {
      chain: string[];
      words: { key: string; kind: string }[];
      remove: string[];
      meanings: Record<string, unknown>;
    };
    const own = await read<G>(ctx, 'profile.grammar', { name: profile, action: 'show' });
    const out: DefNode[] = [];
    const removed = new Set(own.remove);
    for (const w of own.words)
      out.push({
        name: w.key,
        pointer: p(w.key),
        kind: 'entry',
        mark: removed.has(w.key) ? 'overrides' : 'own',
        detail: `${w.kind} word`,
        expandable: false,
      });
    for (const k of own.remove)
      if (!own.words.some((w) => w.key === k))
        out.push({
          name: k,
          pointer: p(k),
          kind: 'entry',
          mark: 'removed',
          detail: 'taken out here',
          expandable: false,
        });
    for (const [k, v] of Object.entries(own.meanings))
      out.push({
        name: k,
        pointer: p(k),
        kind: 'entry',
        mark: 'overrides',
        detail: `means ${preview(v)}`,
        expandable: false,
      });
    for (const above of own.chain.filter((n) => n !== profile))
      if (inherited) {
        const up = await read<G>(ctx, 'profile.grammar', { name: above, action: 'show' }).catch(
          () => undefined,
        );
        for (const w of up?.words ?? [])
          if (!out.some((o) => o.name === w.key))
            out.push({
              name: w.key,
              pointer: p(w.key),
              kind: 'entry',
              mark: 'inherited',
              from: above,
              detail: `${w.kind} word`,
              expandable: false,
            });
        for (const [k, v] of Object.entries(up?.meanings ?? {}))
          if (!out.some((o) => o.name === k))
            out.push({
              name: k,
              pointer: p(k),
              kind: 'entry',
              mark: 'inherited',
              from: above,
              detail: `means ${preview(v)}`,
              expandable: false,
            });
      }
    if (inherited) {
      const inv = await read<{
        kinds: { key: string; layer?: string }[];
        entries: { key: string; kind: string }[];
      }>(ctx, 'grammar.words', { from: 'PlayBlocks' });
      const wordKinds = new Set(inv.kinds.filter((k) => k.layer).map((k) => k.key));
      for (const t of inv.entries.filter((e) => wordKinds.has(e.kind)).map((e) => e.key))
        if (!out.some((o) => o.name === t))
          out.push({
            name: t,
            pointer: p(t),
            kind: 'word',
            mark: 'locked',
            from: 'PlayBlocks',
            expandable: false,
          });
    }
    return out;
  }
  if (!SECTIONS.some(([id]) => id === group))
    throw new PbError('E_NOT_FOUND', `no group ${group} in a profile`);
  const eff = await read<{ entries: Effective[] }>(ctx, 'profile.effective', {
    name: profile,
    section: group,
  });
  if (leaf.length) {
    // An element type's children are its variants, nested as the definition nests them.
    if (group !== 'types') return [];
    const e = eff.entries.find((x) => x.key.toLowerCase() === leaf[0].toLowerCase());
    if (!e) throw new PbError('E_NOT_FOUND', `no element type ${leaf[0]} in ${profile}`);
    type V = { name?: string; find?: string; query?: string; ref?: string; usual?: string; variants?: V[] };
    let vs = ((e.value as { variants?: V[] })?.variants ?? []) as V[];
    const nameOf = (v: V, k: number) => v.name ?? v.usual ?? v.ref ?? `variant ${k + 1}`;
    for (const seg of leaf.slice(1)) {
      const v = vs.find((x, k) => nameOf(x, k).toLowerCase() === seg.toLowerCase());
      if (!v) throw new PbError('E_NOT_FOUND', `no variant ${leaf.join('/')}`);
      vs = v.variants ?? [];
    }
    return vs.map((v, k) => ({
      name: nameOf(v, k),
      pointer: p(nameOf(v, k)),
      kind: 'entry' as const,
      mark: markOf(e),
      from: e.from,
      detail: v.ref ? `uses ${v.ref}` : v.usual ? `the usual ${v.usual}` : preview(v.find ?? v.query ?? ''),
      expandable: !!v.variants?.length,
    }));
  }
  return eff.entries
    .filter((e) => inherited || e.own || e.entry)
    .map((e) => ({
      name: e.key,
      pointer: p(e.key),
      kind: 'entry' as const,
      mark: markOf(e),
      from: e.from,
      detail: preview(e.value),
      expandable: group === 'types' && !!(e.value as { variants?: unknown[] })?.variants?.length,
    }));
}

type RawVariant = {
  name?: string;
  find?: string;
  query?: string;
  ref?: string;
  usual?: string;
  variants?: RawVariant[];
};
const variantName = (v: RawVariant, k: number) => v.name ?? v.usual ?? v.ref ?? `variant ${k + 1}`;

/** The project's own element types and value types, from its root files. */
async function projectChildren(
  ctx: OpContext,
  rest: string[],
  p: (...s: string[]) => string,
): Promise<DefNode[]> {
  if (!rest.length)
    return [
      { name: 'Element types', pointer: p('types'), kind: 'group', expandable: true },
      { name: 'Value types', pointer: p('valuetypes'), kind: 'group', expandable: true },
    ];
  const [group, ...leaf] = rest;
  if (group === 'types') {
    const own = (
      await read<{ name: string; source: string; query?: string }[]>(ctx, 'categories.list')
    ).filter((c) => c.source === 'project' || c.source === 'project copy');
    if (!leaf.length) {
      const out: DefNode[] = [];
      for (const c of own) {
        const d = await read<{ variants?: RawVariant[] }>(ctx, 'categories.show', { name: c.name });
        out.push({
          name: c.name,
          pointer: p(c.name),
          kind: 'entry',
          mark: c.source === 'project copy' ? 'overrides' : 'own',
          from: 'the project',
          detail: preview(c.query ?? ''),
          expandable: !!d.variants?.length,
        });
      }
      return out;
    }
    const d = await read<{ variants?: RawVariant[] }>(ctx, 'categories.show', { name: leaf[0] });
    let vs = d.variants ?? [];
    for (const seg of leaf.slice(1)) {
      const v = vs.find((x, k) => variantName(x, k).toLowerCase() === seg.toLowerCase());
      if (!v) throw new PbError('E_NOT_FOUND', `no variant ${leaf.join('/')}`);
      vs = v.variants ?? [];
    }
    return vs.map((v, k) => ({
      name: variantName(v, k),
      pointer: p(variantName(v, k)),
      kind: 'entry' as const,
      mark: 'own' as const,
      from: 'the project',
      detail: v.ref ? `uses ${v.ref}` : v.usual ? `the usual ${v.usual}` : preview(v.find ?? v.query ?? ''),
      expandable: !!v.variants?.length,
    }));
  }
  if (group === 'valuetypes') {
    const vts = await read<{ name: string; from?: string; description?: string; profile?: string }[]>(
      ctx,
      'valuetypes.list',
      {},
    );
    return vts
      .filter((v) => v.from && v.from !== 'PlayBlocks' && !v.profile && !v.from.startsWith('profiles/'))
      .map((v) => ({
        name: v.name,
        pointer: p(v.name),
        kind: 'entry' as const,
        mark: 'own' as const,
        from: 'the project',
        detail: v.description ? preview(v.description) : '',
        expandable: false,
      }));
  }
  throw new PbError('E_NOT_FOUND', `no group ${group} in the project's own definitions`);
}

const BUILTIN_GROUPS = ['types', 'prefixes', 'attributes', 'area'];
const SHIPPED = 'shipped with PlayBlocks: copy an entry into a project profile to change it';

/** The groups a built-in profile holds: the global profile the element catalog; a platform profile its own types, name prefixes, name attributes and main area. */
function builtinGroups(name: string, p: (...s: string[]) => string): DefNode[] {
  const pack = PACKS[name];
  const g = (id: string, label: string, detail?: string): DefNode => ({
    name: label,
    pointer: p(id),
    kind: 'group',
    mark: 'locked',
    ...(detail ? { detail } : {}),
    expandable: true,
    readOnly: SHIPPED,
  });
  if (name === 'global') return [g('types', 'Element types', 'the element catalog')];
  if (!pack) return [];
  const out: DefNode[] = [];
  if (pack.types && Object.keys(pack.types).length)
    out.push(g('types', 'Element types', `${Object.keys(pack.types).length}`));
  if (pack.prefixes?.length) out.push(g('prefixes', 'Name prefixes', pack.prefixes.join(', ')));
  if (pack.nameAttributes?.length)
    out.push(g('attributes', 'Name attributes', pack.nameAttributes.join(', ')));
  if (pack.mainArea) out.push(g('area', 'Main area', pack.mainArea));
  return out;
}

async function builtinEntries(
  ctx: OpContext,
  path: string[],
  group: string,
  p: (...s: string[]) => string,
): Promise<DefNode[]> {
  const name = path.at(-1)!;
  const leaf = (n: string, detail?: string): DefNode => ({
    name: n,
    pointer: p(n),
    kind: 'entry',
    mark: 'locked',
    from: 'PlayBlocks',
    ...(detail ? { detail: preview(detail) } : {}),
    expandable: false,
    readOnly: SHIPPED,
  });
  if (group === 'types' && name === 'global') {
    const all = await read<{ name: string; source: string; query?: string }[]>(ctx, 'categories.list');
    return all.filter((c) => c.source === 'built-in').map((c) => leaf(c.name, c.query));
  }
  const pack = PACKS[name];
  if (!pack) throw new PbError('E_NOT_FOUND', `no built-in profile ${path.join('/')} with ${group}`);
  if (group === 'types')
    return Object.entries(pack.types ?? {}).map(([k, v]) => leaf(k, (v as { query?: string }).query ?? ''));
  if (group === 'prefixes') return (pack.prefixes ?? []).map((x) => leaf(x));
  if (group === 'attributes') return (pack.nameAttributes ?? []).map((x) => leaf(x));
  return pack.mainArea ? [leaf('main area', pack.mainArea)] : [];
}

/** Where each built-in profile sits in the tree, by name (global/browser/pega). */
async function builtinPaths(ctx: OpContext): Promise<Map<string, string>> {
  const tr = await read<{ lines: string[] } | { lines: string[] }[]>(ctx, 'profile.tree');
  const t = Array.isArray(tr) ? tr[0] : tr;
  const stack: string[] = [];
  const out = new Map<string, string>();
  for (const l of t.lines) {
    const m = /^( *)[*-] ([^:(]+?)(?:: .*| \(.*\))?$/.exec(l);
    if (!m) continue;
    const d = m[1].length / 2;
    stack.length = d;
    stack.push(m[2].trim());
    out.set(m[2].trim(), stack.join('/'));
  }
  return out;
}

/** Counts on a group row: own, overriding, inherited. */
async function groupCounts(ctx: OpContext, profile: string, group: string) {
  const eff = await read<{ entries: Effective[] }>(ctx, 'profile.effective', {
    name: profile,
    section: group,
  });
  const marks = eff.entries.map(markOf);
  return {
    own: marks.filter((m) => m === 'own').length,
    overriding: marks.filter((m) => m === 'overrides').length,
    inherited: marks.filter((m) => m === 'inherited' || m === 'locked').length,
  };
}

/** Every node whose name holds the text: grammar words, value types, profiles and their own entries. */
async function findDefs(ctx: OpContext, text: string, limit = 40): Promise<DefNode[]> {
  const q = text.toLowerCase();
  const has = (s: string) => s.toLowerCase().includes(q);
  const out: DefNode[] = [];
  const inv = await read<{
    kinds: { key: string; layer?: string }[];
    entries: { key: string; kind: string }[];
  }>(ctx, 'grammar.words', { find: text });
  const wordKinds = new Set(inv.kinds.filter((k) => k.layer).map((k) => k.key));
  for (const e of inv.entries)
    if (has(e.key) && wordKinds.has(e.kind))
      out.push({
        name: e.key,
        pointer: `grammar/${e.kind}/${e.key}`,
        kind: 'word',
        mark: 'locked',
        detail: e.kind,
        expandable: false,
        readOnly: LAW,
      });
  for (const v of await read<{ name: string; from?: string }[]>(ctx, 'valuetypes.list'))
    if (has(v.name))
      out.push({
        name: v.name,
        pointer: `profiles/default/valuetypes/${v.name}`,
        kind: 'entry',
        mark: v.from === 'PlayBlocks' ? 'locked' : 'own',
        detail: 'value type',
        expandable: false,
      });
  // Built-in profiles' entries: the global catalog and each platform profile's own types.
  const paths = await builtinPaths(ctx);
  for (const c of await read<{ name: string; source: string }[]>(ctx, 'categories.list'))
    if (c.source === 'built-in' && has(c.name))
      out.push({
        name: c.name,
        pointer: `builtin/${paths.get('global') ?? 'global'}/types/${c.name}`,
        kind: 'entry',
        mark: 'locked',
        from: 'PlayBlocks',
        detail: 'built-in element type',
        expandable: false,
      });
  for (const [name, pack] of Object.entries(PACKS))
    for (const t of Object.keys(pack.types ?? {}))
      if (has(t) && paths.has(name))
        out.push({
          name: t,
          pointer: `builtin/${paths.get(name)}/types/${t}`,
          kind: 'entry',
          mark: 'locked',
          from: name,
          detail: `element type of ${name}`,
          expandable: false,
        });
  for (const c of await read<{ name: string; source: string }[]>(ctx, 'categories.list'))
    if ((c.source === 'project' || c.source === 'project copy') && has(c.name))
      out.push({
        name: c.name,
        pointer: `project/types/${c.name}`,
        kind: 'entry',
        mark: 'own',
        detail: "the project's element type",
        expandable: false,
      });
  for (const n of await profileNames(ctx)) {
    if (has(n)) out.push({ name: n, pointer: `profiles/${n}`, kind: 'profile', expandable: true });
    const eff = await read<{ entries: Effective[] }>(ctx, 'profile.effective', { name: n });
    for (const e of eff.entries)
      if ((e.own || e.entry) && has(e.key))
        out.push({
          name: e.key,
          pointer: `profiles/${n}/${e.section}/${e.key}`,
          kind: 'entry',
          mark: markOf(e),
          from: e.from,
          detail: `${e.section} in ${n}`,
          expandable: false,
        });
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
    'The Definitions tree, one level at a time: the master block, the grammar (read only), built-in profiles, project profiles, their groups and entries, each with its provenance mark (own, overrides, inherited, locked, conditional, removed, re-pointed)',
  tags: READ,
  params: {
    at: {
      type: 'string',
      pos: 0,
      desc: 'a pointer: profiles/Pega/types, grammar/action-verb, builtin/global (empty for the top)',
    },
    inherited: { type: 'boolean', desc: 'list inherited entries too (default: own and overriding only)' },
    counts: { type: 'boolean', desc: "count each group's own, overriding and inherited entries (slower)" },
    find: {
      type: 'string',
      desc: "instead of a level: every node whose name holds this text (words, value types, profiles, profiles' own entries)",
    },
  },
  async run(i: { at?: string; inherited?: boolean; counts?: boolean; find?: string }, ctx) {
    if (i.find) return { find: i.find, nodes: await findDefs(ctx, i.find) };
    const segs = parse(i.at);
    const nodes = await children(ctx, segs, !!i.inherited);
    if (i.counts)
      for (const n of nodes)
        if (
          n.kind === 'group' &&
          // Counts are per profile; the project's own groups (project/types, Grok r2 Fix 6) have none.
          n.pointer.startsWith('profiles/') &&
          !['settings', 'valuetypes', 'words'].includes(n.pointer.split('/').at(-1)!)
        ) {
          const ps = n.pointer.split('/');
          n.counts = await groupCounts(ctx, ps.slice(1, -1).join('/'), ps.at(-1)!);
        }
    return { at: segs.join('/'), nodes };
  },
});

export const defsUsage = defineOp({
  name: 'defs.usage',
  summary:
    'What changing a profile entry at its source would reach: the profiles that inherit it without overriding it, and the tests and flows that run under them (at least)',
  tags: READ,
  params: {
    at: { type: 'string', required: true, pos: 0, desc: 'an entry pointer: profiles/Pega/types/Dropdown' },
  },
  async run(i: { at: string }, ctx) {
    const segs = parse(i.at);
    if (segs[0] !== 'profiles' || segs.length < 4)
      throw new PbError(
        'E_INPUT',
        `defs.usage needs an entry pointer (profiles/<profile>/<group>/<key>), not ${i.at}`,
      );
    const key = segs.at(-1)!.toLowerCase();
    const section = segs.at(-2)!;
    const owner = segs.slice(1, -2).join('/');
    const names = await profileNames(ctx);
    const reached: string[] = [];
    for (const n of names) {
      const eff = await read<{ chain: string[]; entries: Effective[] }>(ctx, 'profile.effective', {
        name: n,
        section,
      });
      const e = eff.entries.find((x) => x.key.toLowerCase() === key);
      if (e && e.from === owner && (n === owner || eff.chain.includes(owner))) reached.push(n);
    }
    // Tests and flows: every spec runs under the project's profile setting; counted as "at least"
    // because a step may choose its profile at run time.
    const specs = await read<string[]>(ctx, 'spec.list');
    return {
      entry: `${owner}/${section}/${key}`,
      profiles: reached,
      atLeast: { tests: reached.length ? specs.length : 0 },
      note: 'tests counted as at least: a step may choose its profile when it runs',
    };
  },
});

export const defsOps: OpDef[] = [defsTree, defsUsage];
