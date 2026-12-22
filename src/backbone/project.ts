// A project's own definitions on top of the shipped ones: more kinds, templates and words, written
// in the same shape. The merged set goes through the same proof; a set that does not pass never
// loads.
//
// What a project may do:
//   - add a kind, a template or a word;
//   - take a shipped word, template or kind out (`remove`), and so replace it: take it out and give
//     it again. What rests on what is taken out goes with it, unless it is given again: a word's
//     variants (they only narrow it), a kind's words and the templates bound to it.
// What it may not do:
//   - take out a word that is marked fixed, or a word of a structure kind;
//   - give a word, a template or a kind under a name that is already taken. Nothing is replaced
//     without being named under `remove`, so a project never loses a shipped word by accident.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import type { Problem } from './compile.ts';
import { ENGINE_VERSION, type Engine } from './engine.ts';
import type { Definitions, KindDef, TagDef, TemplateDef, WordDef } from './language.ts';
import {
  type Counts,
  checkExamples,
  countsOf,
  type ExampleProblem,
  engineFor,
  hashOf,
  readStored,
  type StoredProof,
} from './prove.ts';

export interface ProjectDefinitions {
  kinds?: KindDef[];
  templates?: TemplateDef[];
  words?: WordDef[];
  /** Keys of shipped words, ids of shipped templates and kinds, the project takes out. */
  remove?: string[];
  /** More of the narrowing tree, for slots the project adds. */
  within?: Record<string, string | string[]>;
  /** Lines of the project that must read. */
  examples?: string[];
  /** Lines that must stay refused. */
  refused?: string[];
  /**
   * What words mean here (the lexicon reads these; the proof does not, as a meaning never changes
   * how a line reads): "<kind>:<word>" to its definition as data, e.g. "mode:verify": { "ifItFails": "stop" }.
   */
  meanings?: Record<string, Record<string, unknown>>;
  /**
   * Tags the project adds to the tag library (or changes, unless PlayBlocks locks them). Changing a
   * tag already in the library may leave out its `about`, which it keeps.
   */
  tags?: Record<string, Partial<TagDef>>;
  /** Tags given to words by key, shipped words included, on top of their own: "Price": ["money"]. */
  tagged?: Record<string, string[]>;
}

/** What a part of a definition holds. */
type Holds = 'text' | 'list' | 'map' | 'text or map' | 'true or false';

/** The parts a project's or profile's grammar may give, with what each holds. */
const PARTS = {
  kinds: 'list',
  templates: 'list',
  words: 'list',
  remove: 'list',
  within: 'map',
  examples: 'list',
  refused: 'list',
  meanings: 'map',
  tags: 'map',
  tagged: 'map',
} as const satisfies Record<keyof ProjectDefinitions, Holds>;
export const PROJECT_PARTS: readonly string[] = Object.keys(PARTS);

/** What a word, a template and a kind are made of, and the parts none does without. */
const ENTRIES: Record<
  'words' | 'templates' | 'kinds',
  { is: string; needs: string[]; parts: Record<string, Holds> }
> = {
  words: {
    is: 'word',
    needs: ['key', 'kind'],
    parts: {
      key: 'text',
      kind: 'text',
      forms: 'map',
      aliases: 'list',
      uses: 'list',
      variantOf: 'text',
      appliesTo: 'map',
      fixed: 'text',
      about: 'text',
      example: 'text',
      tags: 'list',
      needs: 'text or map',
      supplies: 'text',
      opposite: 'text',
      ends: 'text',
      gives: 'map',
    } satisfies Record<keyof WordDef, Holds>,
  },
  templates: {
    is: 'template',
    needs: ['id', 'makes', 'pattern'],
    parts: {
      id: 'text',
      makes: 'text',
      pattern: 'text',
      about: 'text',
      example: 'text',
      family: 'text',
      boundTo: 'text',
      choices: 'map',
      partner: 'list',
      miss: 'text',
      list: 'map',
      shapes: 'list',
      seq: 'true or false',
      pass: 'true or false',
      inline: 'true or false',
      opens: 'true or false',
      run: 'true or false',
      implied: 'map',
      attach: 'text',
      like: 'list',
      adverbOn: 'text',
    } satisfies Record<keyof TemplateDef, Holds>,
  },
  kinds: {
    is: 'word kind',
    needs: ['id', 'layer', 'roles'],
    parts: {
      id: 'text',
      layer: 'text',
      about: 'text',
      example: 'text',
      roles: 'list',
      stem: 'text',
      complete: 'list',
    } satisfies Record<keyof KindDef, Holds>,
  },
};

const isMap = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

const holds = (v: unknown, what: Holds): boolean =>
  what === 'list'
    ? Array.isArray(v)
    : what === 'true or false'
      ? typeof v === 'boolean'
      : (what !== 'map' && typeof v === 'string') || (what !== 'text' && isMap(v));

/** What is wrong with the parts of a map, by what each may hold. */
function partProblem(
  v: Record<string, unknown>,
  parts: Record<string, Holds>,
  is: string,
): string | undefined {
  for (const [k, x] of Object.entries(v)) {
    if (!Object.hasOwn(parts, k))
      return `says "${k}", which is no part of a ${is} (its parts: ${Object.keys(parts).join(', ')})`;
    if (!holds(x, parts[k])) return `gives its "${k}" as ${JSON.stringify(x)}, where a ${parts[k]} goes`;
  }
  return undefined;
}

/**
 * What a project's definitions say that no definition can, naming the entry: a part it does not
 * have, one it needs and lacks, or one that holds something else. Undefined: they are made as
 * definitions are, and what they define is the merge's and the proof's to judge.
 */
export function projectProblem(data: unknown): string | undefined {
  if (!isMap(data)) return `it is no map of definitions (${PROJECT_PARTS.join(', ')})`;
  const whole = partProblem(data, PARTS, "project's definitions");
  if (whole) return `it ${whole}`;
  for (const [part, { is, needs, parts }] of Object.entries(ENTRIES))
    for (const [i, x] of ((data[part] ?? []) as unknown[]).entries()) {
      const at = `${part}[${i}]`;
      if (!isMap(x)) return `${at} is ${JSON.stringify(x)}, where a ${is} goes ({ ${needs.join(', ')}, … })`;
      const lacks = needs.find((k) => !x[k]);
      if (lacks)
        return `${at} has no "${lacks}", which every ${is} needs (it says ${Object.keys(x).join(', ') || 'nothing'})`;
      const wrong = partProblem(x, parts, is);
      if (wrong) return `${at}, "${x[needs[0]]}", ${wrong}`;
    }
  return undefined;
}

interface Merged {
  defs: Definitions;
  /** What the project asked for that it may not do. */
  problems: Problem[];
}

export function withProject(base: Definitions, project: ProjectDefinitions): Merged {
  const problems: Problem[] = [];
  const layerOf = new Map(base.kinds.map((k) => [k.id, k.layer]));
  const shipped = new Map(base.words.map((w) => [w.key, w]));
  const locked = (key: string): string | undefined => {
    const w = shipped.get(key);
    if (!w) return undefined;
    if (w.fixed) return `it is fixed: ${w.fixed}`;
    if (layerOf.get(w.kind) === 'structure') return 'it is part of the structure of the grammar';
    return undefined;
  };
  const refuse = (key: string, what: string, why: string): void => {
    problems.push({ kind: 'fixed', message: `a project may not ${what} "${key}": ${why}`, subjects: [key] });
  };

  const removed = new Set<string>();
  const removedTemplates = new Set<string>();
  const removedKinds = new Set<string>();
  const shippedTemplates = new Set(base.templates.map((t) => t.id));
  for (const key of project.remove ?? []) {
    const why = locked(key);
    if (why) refuse(key, 'take out', why);
    else if (shipped.has(key)) removed.add(key);
    else if (shippedTemplates.has(key)) removedTemplates.add(key);
    else if (layerOf.has(key)) {
      if (layerOf.get(key) === 'structure')
        refuse(key, 'take out', 'it is part of the structure of the grammar');
      else removedKinds.add(key);
    } else
      problems.push({
        kind: 'definition',
        message: `"${key}" is not a shipped word, template or kind, so it cannot be taken out`,
        subjects: [key],
      });
  }
  const added: WordDef[] = [];
  for (const w of project.words ?? []) {
    const was = shipped.get(w.key);
    const why = locked(w.key);
    if (why) refuse(w.key, 'redefine', why);
    else if (was && !removed.has(w.key))
      problems.push({
        kind: 'definition',
        message: `"${w.key}" is already a word (a ${was.kind}); to replace it, list it under remove as well`,
        subjects: [w.key],
      });
    else added.push(w);
  }
  const taken = <T extends { id: string }>(what: string, mine: T[], theirs: T[] = []): T[] => {
    const ids = new Set(mine.map((x) => x.id));
    const fresh: T[] = [];
    for (const x of theirs) {
      if (ids.has(x.id))
        problems.push({
          kind: 'definition',
          message: `the ${what} ${x.id} is already defined; a project adds ${what}s under names of its own`,
          subjects: [x.id],
        });
      else fresh.push(x);
      ids.add(x.id);
    }
    return [...mine, ...fresh];
  };
  // What rests on what is taken out goes with it, unless it is given again: a kind's words and the
  // templates bound to it, then every variant of a word taken out (a variant only narrows its parent).
  const givenAgain = new Set(added.map((w) => w.key));
  for (const w of base.words) if (removedKinds.has(w.kind) && !givenAgain.has(w.key)) removed.add(w.key);
  for (const t of base.templates) if (t.boundTo && removedKinds.has(t.boundTo)) removedTemplates.add(t.id);
  for (let more = true; more; ) {
    more = false;
    for (const w of base.words)
      if (w.variantOf && removed.has(w.variantOf) && !givenAgain.has(w.variantOf) && !removed.has(w.key)) {
        removed.add(w.key);
        more = true;
      }
  }
  // A state taken out is no word another word may point at: a state's opposite and the state a verb
  // ends in go from the words that named it.
  const gone = (k: string | undefined) => !!k && removed.has(k) && !givenAgain.has(k);
  const kept = base.words
    .filter((w) => !removed.has(w.key))
    .map((w) => {
      if (!gone(w.opposite) && !gone(w.ends?.replace(/^not /, ''))) return w;
      const { opposite, ends, ...rest } = w;
      return {
        ...rest,
        ...(opposite !== undefined && !gone(opposite) ? { opposite } : {}),
        ...(ends !== undefined && !gone(ends.replace(/^not /, '')) ? { ends } : {}),
      };
    });
  const defs: Definitions = {
    ...base,
    kinds: taken(
      'kind',
      base.kinds.filter((k) => !removedKinds.has(k.id)),
      project.kinds,
    ),
    templates: taken(
      'template',
      base.templates.filter((t) => !removedTemplates.has(t.id)),
      project.templates,
    ),
    words: [...kept, ...added],
    within: { ...base.within, ...(project.within ?? {}) },
  };
  const tagged = withTags(defs, base, project, problems);
  return { defs: tagged, problems };
}

/**
 * The tag library and every word's tags, with the project's: a project adds tags and changes its
 * own or PlayBlocks' unlocked ones, and gives tags to words; a locked tag is PlayBlocks' alone. Every
 * tag a word carries is in the library.
 */
function withTags(
  defs: Definitions,
  base: Definitions,
  project: ProjectDefinitions,
  problems: Problem[],
): Definitions {
  const library: Record<string, TagDef> = { ...(base.tags ?? {}) };
  const isLocked = (t: string) => !!base.tags?.[t]?.locked;
  for (const [name, def] of Object.entries(project.tags ?? {})) {
    if (isLocked(name)) {
      problems.push({
        kind: 'fixed',
        message: `a project may not change the tag "${name}": PlayBlocks locks it`,
        subjects: [name],
      });
      continue;
    }
    if (def.locked)
      problems.push({
        kind: 'definition',
        message: `the tag "${name}" cannot be locked: only PlayBlocks' own tags are`,
        subjects: [name],
      });
    const about = def.about ?? library[name]?.about;
    if (about === undefined) {
      problems.push({ kind: 'definition', message: `the tag "${name}" needs an about`, subjects: [name] });
      continue;
    }
    const verbs = { ...(library[name]?.verbs ?? {}), ...(def.verbs ?? {}) };
    library[name] = {
      about,
      ...(def.hidden ? { hidden: true } : {}),
      ...(def.menus === false ? { menus: false } : {}),
      ...(Object.keys(verbs).length ? { verbs } : {}),
    };
  }
  const projectWords = new Set((project.words ?? []).map((w) => w.key));
  const extra = project.tagged ?? {};
  const keys = new Set(defs.words.map((w) => w.key));
  for (const key of Object.keys(extra))
    if (!keys.has(key))
      problems.push({
        kind: 'definition',
        message: `"${key}" is tagged, but it is not a word`,
        subjects: [key],
      });
  const words = defs.words.map((w) => {
    const given = extra[w.key] ?? [];
    for (const t of [...given, ...(projectWords.has(w.key) ? (w.tags ?? []) : [])]) {
      if (!library[t])
        problems.push({
          kind: 'definition',
          message: `"${w.key}" is tagged "${t}", which is not in the tag library`,
          subjects: [w.key, t],
        });
      else if (isLocked(t))
        problems.push({
          kind: 'fixed',
          message: `a project may not give "${w.key}" the tag "${t}": PlayBlocks locks it`,
          subjects: [w.key, t],
        });
    }
    const tags = [...new Set([...(w.tags ?? []), ...given])];
    return tags.length ? { ...w, tags } : w;
  });
  return { ...defs, words, tags: library };
}

/** A project's definitions from a JSON file. */
export function readProject(file: string): ProjectDefinitions {
  if (!existsSync(file)) throw new Error(`no definitions file at ${file}`);
  let data: unknown;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`${file} is no JSON: ${(e as Error).message}`);
  }
  const wrong = projectProblem(data);
  if (wrong) throw new Error(`${file}: ${wrong}`);
  return data as ProjectDefinitions;
}

type Loaded = { ok: true; engine: Engine } | { ok: false; problems: Problem[] };

/** The engine for the shipped definitions and a project's: only when every check passes. */
export function loadProject(base: Definitions, project: ProjectDefinitions): Loaded {
  const merged = withProject(base, project);
  const engine = engineFor(merged.defs);
  const problems = [...merged.problems, ...engine.problems];
  return problems.length ? { ok: false, problems } : { ok: true, engine };
}

/** Where a project's passing proof is kept: beside its definitions. */
export function proofFileOf(file: string): string {
  return `${file.replace(/\.json$/i, '')}.proof.json`;
}

interface ProjectProof {
  ok: boolean;
  hash: string;
  from: 'stored' | 'run';
  stored: 'current' | 'stale' | 'missing';
  counts: Counts;
  problems: Problem[];
  /** The project's own lines. */
  examples: { read: number; of: number; refused: number; refusedOf: number; problems: ExampleProblem[] };
  /**
   * Shipped example lines whose outcome the project changed: a line that no longer reads, or a
   * refused line that now reads. For the project to see; not a failure, since a project may take a
   * word out or add a name on purpose.
   */
  changed: ExampleProblem[];
}

interface ProjectProofOptions {
  /** Where the proof is kept. */
  file?: string;
  /** Keep the passing proof. */
  write?: boolean;
  force?: boolean;
}

/** The proof for the shipped definitions and a project's, with the project's own lines. */
export function proveProject(
  base: Definitions,
  project: ProjectDefinitions,
  opts: ProjectProofOptions = {},
): ProjectProof {
  const merged = withProject(base, project);
  const lines = { examples: project.examples ?? [], refused: project.refused ?? [] };
  const hash = createHash('sha256').update(hashOf(merged.defs)).update(JSON.stringify(lines)).digest('hex');
  const stored = opts.file ? readStored(opts.file) : undefined;
  if (!opts.force && !merged.problems.length && stored?.hash === hash)
    return {
      ok: true,
      hash,
      from: 'stored',
      stored: 'current',
      counts: stored.counts,
      problems: [],
      examples: {
        read: stored.examples,
        of: stored.examples,
        refused: stored.refused,
        refusedOf: stored.refused,
        problems: [],
      },
      changed: [],
    };
  const engine = engineFor(merged.defs);
  const problems = [...merged.problems, ...engine.problems];
  const own = checkExamples(
    engine,
    lines.examples.map((text) => ({ text, group: 'project' })),
    lines.refused.map((text) => ({ text, why: 'the project lists it as refused' })),
  );
  const changed = problems.length ? [] : checkExamples(engine).problems;
  const ok = problems.length === 0 && own.problems.length === 0;
  const counts = countsOf(engine);
  let state: ProjectProof['stored'] = stored ? 'stale' : 'missing';
  if (ok && opts.write && opts.file) {
    const record: StoredProof = {
      hash,
      engine: ENGINE_VERSION,
      mode: 'lalr',
      counts,
      examples: own.of,
      refused: own.refusedOf,
    };
    writeFileSync(opts.file, `${JSON.stringify(record, null, 2)}\n`);
    state = 'current';
  }
  return { ok, hash, from: 'run', stored: state, counts, problems, examples: own, changed };
}
