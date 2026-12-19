// The registry of definitions, gathered: every entry of every kind (src/registry/definitions.ts),
// read from where that kind is defined. Words, templates and word kinds come from the grammar in
// force (the backbone's own, the project's grammar.json and each profile's); element types from the
// catalog, the built-in profiles and the project's selector files; value types from their
// definitions; settings, signals, triggers, services and secret fields from their tables and the
// project's settings; operations from the operation registry. Nothing is copied: each call reads the
// sources again.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { DEFINITIONS, type Definitions, type WordDef } from '../backbone/index.ts';
import { catalog } from '../data/index.ts';
import { CATALOG, ICON_MEANINGS, PACKS } from '../describe/index.ts';
import { SECRET_FIELD_DEFAULTS, type SecretFieldDef, secretFieldKey, shortcutList } from '../driver/index.ts';
import { definitionOf, valueTypeDef } from '../lexicon/index.ts';
import { DEFAULT_SIGNALS, type SignalDef } from '../records/index.ts';
import {
  type DefEntry,
  type DefinedAt,
  kindId,
  lazyModule,
  MAP_SECTIONS,
  type OpDef,
  opEntry,
} from '../registry/index.ts';
import { BUILT_IN_PROGRAMS } from './apps.ts';
import { BUILTIN_CAUSES } from './causes.ts';
import { GRAMMAR_FILE, profileGrammarFile, stepDefinitions } from './core.ts';
import { PROFILES_DIR, profileSettings, readProfileFolder } from './profiles.ts';
import { MASTER_FILE, readMaster } from '../settings/index.ts';
import { DEFAULT_ROWS, settingEntries } from '../settings/index.ts';
import { settingsBlocks } from './settingsblocks.ts';
import { toPosix } from '../paths/index.ts';

const SHIPPED = 'PlayBlocks';
const FILES = {
  grammar: 'src/backbone/definitions.ts',
  catalog: 'src/describe/catalog.ts',
  packs: 'src/describe/packs.ts',
  valueTypes: 'src/lexicon/valuetypes.ts',
  settings: 'src/settings/table.ts',
  whenever: 'src/settings/whenever.ts',
  signals: 'src/records/signals.ts',
  services: 'src/steps/settingsblocks.ts',
  secretFields: 'src/driver/secret.ts',
  shortcuts: 'src/driver/shortcuts.ts',
  icons: 'src/describe/icons.ts',
  causes: 'src/steps/causes.ts',
  programs: 'src/steps/apps.ts',
};

const lower = (s: string) => s.toLowerCase();
const title = (k: string): string => k.replace(/(^|[\s-])([a-z])/g, (_, a, b) => `${a}${b.toUpperCase()}`);

/** What an element type says of itself: the catalog's own words, by its name in any case. */
function typeText(key: string): { about?: string; example?: string } {
  const c = CATALOG[lower(key)];
  return c ? { about: c.about, example: c.example } : {};
}

/** A word's explanation: its own, or its element type's, or its value type's. */
function explain(w: WordDef): { about: string; example: string } {
  if (w.about || w.example || !['type', 'valuetype'].includes(w.kind))
    return { about: w.about ?? '', example: w.example ?? '' };
  if (w.kind === 'type') {
    const t = typeText(w.key);
    return { about: t.about ?? '', example: t.example ?? '' };
  }
  const v = valueTypeDef(w.key, []);
  return { about: v?.about ?? '', example: v?.examples?.[0] ?? '' };
}

/** Where a shipped word is written: its element type or value type when it is one. */
function shippedFile(w: WordDef): string {
  if (w.kind === 'type' && CATALOG[lower(w.key)] && !w.about) return FILES.catalog;
  if (w.kind === 'valuetype' && !w.about && valueTypeDef(w.key, [])?.about) return FILES.valueTypes;
  return FILES.grammar;
}

/** Every profile folder by its name, nested ones as Pega/Claims. */
function profileFolders(cwd: string): string[] {
  const out: string[] = [];
  const walk = (dir: string, at: string[]) => {
    let names: string[];
    try {
      names = readdirSync(dir).sort();
    } catch {
      return;
    }
    for (const n of names) {
      if (n.startsWith('.') || n === 'node_modules') continue;
      const full = join(dir, n);
      try {
        if (!statSync(full).isDirectory()) continue;
      } catch {
        continue;
      }
      out.push([...at, n].join('/'));
      if (at.length < 6) walk(full, [...at, n]);
    }
  };
  walk(join(cwd, PROFILES_DIR), []);
  return out;
}

/** The chain a profile stands in: the project's default profile, then each level down to it. */
const chainTo = (name: string): string[] => {
  const parts = name.split('/');
  return [...new Set(['default', ...parts.map((_, i) => parts.slice(0, i + 1).join('/'))])];
};

class Book {
  readonly entries = new Map<string, DefEntry>();
  add(e: Omit<DefEntry, 'where'>, at: DefinedAt): void {
    const id = `${e.kind}\u0000${e.key}`;
    const had = this.entries.get(id);
    if (had) {
      if (!had.where.some((w) => w.from === at.from && w.file === at.file)) had.where.push(at);
      if (!had.about && e.about) had.about = e.about;
      if (!had.example && e.example) had.example = e.example;
      return;
    }
    this.entries.set(id, { ...e, where: [at] });
  }
  removed(kind: string, key: string, label: string): void {
    const e = this.entries.get(`${kind}\u0000${key}`);
    if (e) e.removedIn = [...(e.removedIn ?? []), label];
  }
  list(): DefEntry[] {
    return [...this.entries.values()].sort(
      (a, b) => a.key.localeCompare(b.key) || a.kind.localeCompare(b.kind),
    );
  }
}

// ---------- the grammar ----------

const wordEntry = (w: WordDef): Omit<DefEntry, 'where'> => ({
  key: w.key,
  kind: w.kind,
  ...explain(w),
  ...(w.group ? { group: w.group } : {}),
});

/** A reserved word with no meaning in force: the grammar keeps its place, and nothing offers it. */
function unmeant(w: WordDef): boolean {
  return !!w.tags?.includes('reserved') && !definitionOf('coupling', w.key);
}

function grammarEntries(d: Definitions): {
  words: Omit<DefEntry, 'where'>[];
  templates: Omit<DefEntry, 'where'>[];
  kinds: Omit<DefEntry, 'where'>[];
} {
  return {
    // A reserved word (`where`) is listed only once something gives it a meaning.
    words: d.words.filter((w) => !unmeant(w)).map(wordEntry),
    templates: d.templates.map((t) => ({
      key: t.id,
      kind: 'template',
      about: t.about,
      example: t.example ?? '',
      ...(t.family ? { group: t.family } : {}),
    })),
    kinds: d.kinds.map((k) => ({ key: k.id, kind: 'word kind', about: k.about, example: k.example ?? '' })),
  };
}

/**
 * The tag library as entries: each tag people see (not the hidden ones), grouped by whether the step
 * menus offer its words.
 */
function tagEntries(d: Definitions): Omit<DefEntry, 'where'>[] {
  return Object.entries(d.tags ?? {})
    .filter(([, t]) => !t.hidden)
    .map(([key, t]) => ({
      key,
      kind: 'tag',
      about: t.about,
      example: `npx playblocks grammar.tags`,
      group: t.menus === false ? 'not in menus' : 'in menus',
    }));
}

/** The file of the project that gives a word, template or kind the grammar has from the project. */
function projectFileOf(cwd: string, e: Omit<DefEntry, 'where'>): string {
  const inFile = (f: string) => {
    try {
      const j = JSON.parse(readFileSync(join(cwd, f), 'utf8')) as Record<
        string,
        { key?: string; id?: string }[]
      >;
      const list = e.kind === 'template' ? j.templates : e.kind === 'word kind' ? j.kinds : j.words;
      return (list ?? []).some((x) => (x.key ?? x.id) === e.key);
    } catch {
      return false;
    }
  };
  if (inFile(GRAMMAR_FILE)) return GRAMMAR_FILE;
  const own = toPosix(join(PROFILES_DIR, 'default', GRAMMAR_FILE));
  if (inFile(own)) return own;
  if (e.kind === 'type') return selectorFileOf(cwd, e.key) ?? '';
  if (e.kind === 'valuetype') {
    const from = valueTypeDef(e.key, ['default'])?.from;
    return from ? toPosix(relative(cwd, from)) : '';
  }
  return '';
}

const YAML = lazyModule<typeof import('yaml')>('yaml');

/** The element types the project's own *.selectors files define (not those of a profile folder). */
function projectTypes(
  cwd: string,
): { key: string; def?: { removed?: boolean; about?: string; example?: string }; file: string }[] {
  let files: string[] = [];
  try {
    files = [...catalog(cwd).values()].filter((e) => e.kind === 'selectors').map((e) => e.file);
  } catch {
    return [];
  }
  const out: { key: string; def?: { removed?: boolean; about?: string; example?: string }; file: string }[] =
    [];
  for (const f of files) {
    const rel = toPosix(relative(cwd, f));
    if (rel.startsWith(`${PROFILES_DIR}/`) && !rel.startsWith(`${PROFILES_DIR}/default/`)) continue;
    let doc: { categories?: Record<string, unknown> } | undefined;
    try {
      doc = YAML.parse(readFileSync(f, 'utf8'));
    } catch {
      continue;
    }
    for (const [key, def] of Object.entries(doc?.categories ?? {}))
      out.push({ key, def: def && typeof def === 'object' ? (def as never) : undefined, file: rel });
  }
  return out;
}

/** The project's selector file that defines an element type (the categories of a *.selectors file). */
function selectorFileOf(cwd: string, key: string): string | undefined {
  let files: string[] = [];
  try {
    files = [...catalog(cwd).values()].filter((e) => e.kind === 'selectors').map((e) => e.file);
  } catch {
    return undefined;
  }
  for (const f of files) {
    let text: string;
    try {
      text = readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    const at = text.indexOf('categories:');
    if (at < 0) continue;
    const names = [...text.slice(at).matchAll(/^\s{2}['"]?([^'":\n]+?)['"]?\s*:/gm)].map((m) => lower(m[1]));
    if (names.includes(lower(key))) return toPosix(relative(cwd, f));
  }
  return undefined;
}

// ---------- the other kinds ----------

function signalEntry(key: string, s: SignalDef): Omit<DefEntry, 'where'> {
  return {
    key,
    kind: 'signal',
    about: s.about,
    example: s.example ?? '',
    ...(s.level ? { group: s.level } : {}),
  };
}

function secretEntry(d: SecretFieldDef): Omit<DefEntry, 'where'> {
  return { key: secretFieldKey(d), kind: 'secret field', about: d.about ?? '', example: d.example ?? '' };
}

/** A key block as text: "mac Meta+A, otherwise Control+A". */
function keysText(keys: Record<string, string | undefined>): string {
  return Object.entries(keys)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
}

/** What a settings-block section's entry says of itself. */
function sectionText(kind: string, v: unknown): string {
  if (kind === 'verb way') return `Done here as: ${String(v)}`;
  if (kind === 'icon') return `Icon names: ${(Array.isArray(v) ? v : [v]).join(', ')}`;
  if (v && typeof v === 'object') return keysText(v as Record<string, string>);
  return String(v);
}

/** Each profile's settings block as written: the root profile (the project's) and every named one. */
function projectSettings(cwd: string): { label: string; file: string; s: Record<string, unknown> }[] {
  const out: { label: string; file: string; s: Record<string, unknown> }[] = [];
  try {
    out.push({ label: 'project', file: MASTER_FILE, s: readMaster(cwd).header });
  } catch {}
  // The project's default profile is the root profile, read above as the project's.
  for (const n of profileFolders(cwd).filter((x) => x !== 'default'))
    try {
      const s = profileSettings(cwd, n);
      if (Object.keys(s).length)
        out.push({ label: `profile ${n}`, file: toPosix(join(PROFILES_DIR, n, 'profile.ts')), s });
    } catch {}
  return out;
}

function otherKinds(cwd: string, book: Book, ops: OpDef[]): void {
  for (const { key, ...d } of settingEntries())
    book.add(
      { key, kind: 'setting', about: d.about, example: d.example, group: key.split('.')[0] },
      { from: SHIPPED, file: FILES.settings },
    );
  for (const [key, s] of Object.entries(DEFAULT_SIGNALS))
    book.add(signalEntry(key, s), { from: SHIPPED, file: FILES.signals });
  // PlayBlocks' default whenever rows, each by its name.
  for (const [key, r] of Object.entries(DEFAULT_ROWS))
    book.add(
      { key, kind: 'trigger', about: r.about, example: r.example },
      { from: SHIPPED, file: FILES.whenever },
    );
  for (const d of SECRET_FIELD_DEFAULTS)
    book.add(secretEntry(d), { from: SHIPPED, file: FILES.secretFields });
  for (const sc of shortcutList().filter((x) => x.builtIn))
    book.add(
      {
        key: sc.name,
        kind: 'shortcut',
        about: keysText(sc.keys),
        example: `press the "${sc.name}" shortcut`,
      },
      { from: SHIPPED, file: FILES.shortcuts },
    );
  for (const [key, m] of Object.entries(ICON_MEANINGS))
    book.add(
      {
        key,
        kind: 'icon',
        about: `Icon names: ${m.names.slice(0, 6).join(', ')}`,
        example: `click the "${key}" Icon`,
      },
      { from: SHIPPED, file: FILES.icons },
    );
  const programs = new Map<string, Record<string, string>>();
  for (const [platform, names] of Object.entries(BUILT_IN_PROGRAMS))
    for (const [name, file] of Object.entries(names))
      programs.set(name, { ...(programs.get(name) ?? {}), [platform]: file });
  for (const [key, where] of programs)
    book.add(
      { key, kind: 'program', about: keysText(where), example: `open the "${key}" App` },
      { from: SHIPPED, file: FILES.programs },
    );
  for (const c of BUILTIN_CAUSES.filter((x) => x.id))
    book.add(
      { key: c.id!, kind: 'cause', about: c.cause, example: `when ${c.when}` },
      { from: SHIPPED, file: FILES.causes },
    );
  // Every profile's own, and what it switches off. One rule for every kind: in a map of the
  // settings block, the value "off" switches off the entry of that name (signals, whenever rows,
  // verbs, shortcuts, programs, icons, services); in a list (causes, secret fields), an entry
  // that replaces one by its name with "off" does.
  const MAPS: [string, string][] = Object.entries(MAP_SECTIONS).map(([kind, section]) => [section, kind]);
  for (const p of projectSettings(cwd)) {
    for (const [section, kind] of MAPS) {
      const m = p.s[section];
      if (!m || typeof m !== 'object' || Array.isArray(m)) continue;
      for (const [key, v] of Object.entries(m as Record<string, unknown>)) {
        if (v === 'off') book.removed(kind, key, p.label);
        else if (kind === 'signal')
          book.add(signalEntry(key, v as SignalDef), { from: p.label, file: p.file });
        else if (kind === 'trigger') continue;
        else if (kind === 'service') continue;
        else
          book.add({ key, kind, about: sectionText(kind, v), example: '' }, { from: p.label, file: p.file });
      }
    }
    const sf = p.s.secretFields;
    for (const d of Array.isArray(sf) ? (sf as SecretFieldDef[]) : [])
      if (d.replaces && d.off) book.removed('secret field', d.replaces, p.label);
      else if (!d.usual) book.add(secretEntry(d), { from: p.label, file: p.file });
    const cs = p.s.causes;
    for (const c of Array.isArray(cs) ? (cs as { when?: string; cause?: string; replaces?: string }[]) : [])
      if (c.replaces && /^off$/i.test(String(c.cause ?? '').trim()))
        book.removed('cause', c.replaces, p.label);
      else
        book.add(
          {
            key: c.replaces ?? String(c.cause ?? ''),
            kind: 'cause',
            about: String(c.cause ?? ''),
            example: `when ${c.when ?? ''}`,
          },
          { from: p.label, file: p.file },
        );
  }
  let blocks: ReturnType<typeof settingsBlocks> = [];
  try {
    blocks = settingsBlocks(cwd);
  } catch {}
  for (const b of blocks)
    book.add(
      { key: b.key, kind: 'service', about: b.help ?? '', example: b.example ?? '' },
      b.builtIn
        ? { from: SHIPPED, file: FILES.services }
        : { from: !b.profile || b.profile === 'default' ? 'project' : `profile ${b.profile}`, file: b.file },
    );
  for (const op of ops) book.add(opEntry(op), { from: SHIPPED });
}

// ---------- everything ----------

interface DefQuery {
  /** The operations to list (the caller's registry); none: no operation entries. */
  ops?: OpDef[];
}

/**
 * Every entry defined anywhere in the project: PlayBlocks' own, the project's and every profile's,
 * each with every place that defines it and the profiles that take it out.
 */
export function definitionsAnywhere(cwd: string, q: DefQuery = {}): DefEntry[] {
  const book = new Book();
  const shipped = grammarEntries(DEFINITIONS);
  const shippedWord = new Map(DEFINITIONS.words.map((w) => [`${w.kind}\u0000${w.key}`, w]));
  for (const e of shipped.words) {
    const w = shippedWord.get(`${e.kind}\u0000${e.key}`)!;
    book.add(e, { from: SHIPPED, file: shippedFile(w) });
  }
  for (const e of [...shipped.templates, ...shipped.kinds])
    book.add(e, { from: SHIPPED, file: FILES.grammar });
  for (const e of tagEntries(DEFINITIONS)) book.add(e, { from: SHIPPED, file: FILES.grammar });
  // The element types the built-in profiles redefine: the same type, the platform's way.
  for (const [pack, p] of Object.entries(PACKS))
    for (const t of Object.keys(p.types ?? {})) {
      const key = title(t);
      book.add({ key, kind: 'type', ...typeText(t) } as Omit<DefEntry, 'where'>, {
        from: `profile ${pack} (built in)`,
        file: FILES.packs,
      });
    }
  const ids = (es: Omit<DefEntry, 'where'>[]) => new Set(es.map((e) => `${e.kind}\u0000${e.key}`));
  const all = (d: Definitions) => {
    const g = grammarEntries(d);
    return [...g.words, ...g.templates, ...g.kinds];
  };
  const shippedAll = [...shipped.words, ...shipped.templates, ...shipped.kinds];
  const layers: { label: string; chain: string[]; parent?: string[] }[] = [
    { label: 'project', chain: ['default'] },
    ...profileFolders(cwd)
      .filter((n) => n !== 'default')
      .map((n) => ({ label: `profile ${n}`, chain: chainTo(n), parent: chainTo(n).slice(0, -1) })),
  ];
  for (const l of layers) {
    let now: Omit<DefEntry, 'where'>[];
    let before: Omit<DefEntry, 'where'>[];
    try {
      now = all(stepDefinitions(cwd, l.chain));
      before = l.parent ? all(stepDefinitions(cwd, l.parent)) : shippedAll;
    } catch {
      continue;
    }
    const had = ids(before);
    const name = l.label.replace(/^profile /, '');
    for (const e of now)
      if (!had.has(`${e.kind}\u0000${e.key}`))
        book.add(e, {
          from: l.label,
          file: l.parent ? toPosix(relative(cwd, profileGrammarFile(cwd, name))) : projectFileOf(cwd, e),
        });
    const after = ids(now);
    for (const e of before) if (!after.has(`${e.kind}\u0000${e.key}`)) book.removed(e.kind, e.key, l.label);
    // Its tags: a tag it adds, or one it changes (switched out of the menus, say).
    try {
      const was = new Map(
        tagEntries(l.parent ? stepDefinitions(cwd, l.parent) : DEFINITIONS).map((e) => [e.key, e]),
      );
      for (const e of tagEntries(stepDefinitions(cwd, l.chain))) {
        const old = was.get(e.key);
        if (!old || old.about !== e.about || old.group !== e.group)
          book.add(e, {
            from: l.label,
            file: toPosix(
              relative(
                cwd,
                l.parent ||
                  (!existsSync(join(cwd, GRAMMAR_FILE)) && existsSync(profileGrammarFile(cwd, 'default')))
                  ? profileGrammarFile(cwd, l.parent ? name : 'default')
                  : join(cwd, GRAMMAR_FILE),
              ),
            ),
          });
      }
    } catch {}
    // The project's own element types (its *.selectors files outside the profile folders): a type it
    // defines, or a built-in one it gives again; one it marks removed is taken out.
    if (!l.parent)
      for (const { key, def, file } of projectTypes(cwd)) {
        if (def?.removed === true) book.removed('type', title(key), l.label);
        else
          book.add(
            { key: title(key), kind: 'type', about: def?.about ?? '', example: def?.example ?? '' },
            { from: l.label, file },
          );
      }
    // A profile folder's own element types (its *.selectors files).
    if (l.parent) {
      let folder: ReturnType<typeof readProfileFolder>;
      try {
        folder = readProfileFolder(cwd, name);
      } catch {
        folder = undefined;
      }
      for (const [t, { def, file }] of Object.entries(folder?.types ?? {}))
        book.add(
          { key: title(t), kind: 'type', about: def.about ?? '', example: def.example ?? '' },
          { from: l.label, file },
        );
    }
  }
  otherKinds(cwd, book, q.ops ?? []);
  return book.list();
}

/**
 * Every entry in force for a profile (the setting's profile when none is named): each key once,
 * with its innermost definition.
 */
export function definitionsHere(cwd: string, profile: string | undefined, q: DefQuery = {}): DefEntry[] {
  return definitionsInForce(cwd, profile, q).map(({ entry, inner }) => ({ ...entry, where: [inner] }));
}

/** One entry in force for a profile: its innermost definition and every layer of the chain that defines it. */
interface InForce {
  entry: DefEntry;
  /** The innermost definition in force. */
  inner: DefinedAt;
  /** Every place in the profile's chain that defines it, innermost first. */
  layers: DefinedAt[];
}

/**
 * Every entry in force for a profile (the project's default profile when none is named), each key
 * once, with every layer of the chain that defines it.
 */
export function definitionsInForce(cwd: string, profile: string | undefined, q: DefQuery = {}): InForce[] {
  return inForceOf(cwd, profile, definitionsAnywhere(cwd, q));
}

/** The same, over entries already gathered with definitionsAnywhere (one gathering for many profiles). */
function inForceOf(cwd: string, profile: string | undefined, anywhere: DefEntry[]): InForce[] {
  const chain = profile && profile !== 'default' ? chainTo(profile) : ['default'];
  const d = stepDefinitions(cwd, chain);
  const inGrammar = new Set(
    [...grammarEntries(d).words, ...grammarEntries(d).templates, ...grammarEntries(d).kinds].map(
      (e) => `${e.kind}\u0000${e.key}`,
    ),
  );
  const labels = new Set([
    SHIPPED,
    'project',
    ...chain.filter((c) => c !== 'default').map((c) => `profile ${c}`),
  ]);
  const grammarKinds = new Set(['template', 'word kind', ...DEFINITIONS.kinds.map((k) => k.id)]);
  const order = [SHIPPED, 'project', ...chain.filter((c) => c !== 'default').map((c) => `profile ${c}`)];
  const out: InForce[] = [];
  for (const e of anywhere) {
    const id = `${e.kind}\u0000${e.key}`;
    // A word is in force when the grammar has it; an element type is a definition of its own (a
    // name no word has still reads as a type), in force unless a layer of the chain takes it out.
    const byGrammar = grammarKinds.has(e.kind) && e.kind !== 'type';
    if (byGrammar && !inGrammar.has(id)) continue;
    const where = e.where.filter((w) => labels.has(w.from));
    if (!where.length) continue;
    if (e.removedIn?.some((r) => labels.has(r)) && !byGrammar) continue;
    // Innermost first: the first is the definition in force.
    const layers = [...where].sort((a, b) => order.indexOf(b.from) - order.indexOf(a.from));
    const { removedIn: _gone, ...rest } = e;
    // A tag as this profile has it: whether the menus offer its words is the chain's to say.
    if (e.kind === 'tag') {
      const t = d.tags?.[e.key];
      if (!t || t.hidden) continue;
      rest.about = t.about;
      rest.group = t.menus === false ? 'not in menus' : 'in menus';
    }
    out.push({ entry: rest as DefEntry, inner: layers[0], layers });
  }
  return out;
}

/** Filter entries the way `grammar.words` does: by kind (an id or its people's name), source and text. */
export function filterEntries(
  entries: DefEntry[],
  f: { kind?: string; from?: string; find?: string },
): DefEntry[] {
  let out = entries;
  if (f.kind) {
    const k = kindId(f.kind);
    out = out.filter((e) => e.kind === k);
  }
  if (f.from) {
    const want = lower(f.from);
    out = out.filter((e) =>
      e.where.some((w) => lower(w.from) === want || lower(w.from) === `profile ${want}`),
    );
  }
  if (f.find) {
    const t = lower(f.find);
    out = out.filter((e) => lower(e.key).includes(t));
  }
  return out;
}
