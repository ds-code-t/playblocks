// A project's own definitions on top of the shipped ones: more kinds, templates and words, made as
// the shipped ones are. They come from the files of its profiles (the steps module reads those) and
// from a block's own profile, a layer each. The merged set goes through the same proof; a set that
// does not pass never loads.
//
// What a project may do:
//   - add a kind, a template or a word;
//   - take a shipped word, template or kind out (`remove`), and so replace it: take it out and give
//     it again. What rests on what is taken out goes with it, unless it is given again: a word's
//     variants (they only narrow it), a kind's words and the templates bound to it, and what only that
//     word's lines could hold (what a thing is opened with, once nothing opens one).
// What it may not do:
//   - take out a word that is marked fixed, or a word of a structure kind;
//   - give a word, a template or a kind under a name that is already taken. Nothing is replaced
//     without being named under `remove`, so a project never loses a shipped word by accident.
import type { Problem } from './compile.ts';
import type { Engine } from './engine.ts';
import type { Definitions, KindDef, TagDef, TemplateDef, WordDef } from './language.ts';
import { type Counts, checkExamples, countsOf, type ExampleProblem, engineFor, hashOf } from './prove.ts';

/** What a word means, as its parts; several when it means something else of some things than of others. */
type Meaning = Record<string, unknown>;

/** One thing taken out, by what it is. */
export interface TakenOut {
  is: 'word' | 'template' | 'word kind';
  name: string;
}

export interface ProjectDefinitions {
  kinds?: KindDef[];
  templates?: TemplateDef[];
  words?: WordDef[];
  /**
   * Keys of shipped words, ids of shipped templates and kinds, the project takes out: a name alone is
   * a word's before a template's or a kind's (`any` is a word and a template), one with what it is is that.
   */
  remove?: (string | TakenOut)[];
  /** More of the narrowing tree, for slots the project adds. */
  within?: Record<string, string | string[]>;
  /**
   * What words mean here (the lexicon reads these; the proof does not, as a meaning never changes
   * how a line reads): "<kind>:<word>" to its definition as data, e.g. "mode:verify": { "ifItFails": "stop" }.
   */
  meanings?: Record<string, Meaning | Meaning[]>;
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
      way: 'text',
    } satisfies Record<Exclude<keyof WordDef, 'has' | 'held'>, Holds>,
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
  for (const out of project.remove ?? []) {
    const { is, name: key } = typeof out === 'string' ? { is: undefined, name: out } : out;
    const why = is && is !== 'word' ? undefined : locked(key);
    if (why) refuse(key, 'take out', why);
    else if ((is ?? 'word') === 'word' && shipped.has(key)) removed.add(key);
    else if ((is ?? 'template') === 'template' && shippedTemplates.has(key)) removedTemplates.add(key);
    else if ((is ?? 'word kind') === 'word kind' && layerOf.has(key)) {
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
    // A verb of the project's own reads only when something says what it does.
    else if (w.kind === 'verb' && !w.way && (!was || was.way))
      problems.push({
        kind: 'definition',
        message: `the verb "${w.key}" says nothing of what it does: its way is the steps it runs`,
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
  for (const id of unwritten(base, removed, removedTemplates, added)) removedTemplates.add(id);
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

/** The names a template's pattern is made of: other templates' results, kinds and lexemes. */
const partsNamed = (pattern: string): string[] => pattern.replace(/'[^']*'/g, ' ').match(/[A-Z]\w*/g) ?? [];

/**
 * The templates no line could be written with once words are taken out: each made what only those
 * words' lines took (`open … having …`), and what only such a template took in its turn.
 */
function unwritten(
  base: Definitions,
  removed: ReadonlySet<string>,
  gone: ReadonlySet<string>,
  added: readonly WordDef[],
): string[] {
  if (!removed.size) return [];
  const out = new Set<string>();
  const left = () => base.templates.filter((t) => !gone.has(t.id) && !out.has(t.id));
  // What a word's templates take where it fills them: what it narrows a slot to, else the widest.
  const picks = (ws: readonly WordDef[]) =>
    ws.flatMap((w) =>
      (w.uses ?? []).flatMap((u) =>
        base.templates
          .filter((t) => t.id === u.template || t.family === u.template)
          .flatMap((t) =>
            Object.entries(t.choices ?? {}).map(([slot, list]) => u.accepts?.[slot] ?? list[0]),
          ),
      ),
    );
  const words = [...base.words.filter((w) => !removed.has(w.key)), ...added];
  let lost = picks(base.words.filter((w) => removed.has(w.key)));
  while (lost.length) {
    const taken = new Set([
      ...picks(words),
      ...Object.values(base.joinClasses).flat(),
      ...left().flatMap((t) => partsNamed(t.pattern)),
    ]);
    const now = left().filter((t) => lost.includes(t.makes) && !taken.has(t.makes));
    for (const t of now) out.add(t.id);
    lost = now.flatMap((t) => partsNamed(t.pattern));
  }
  return [...out];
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
  // A locked tag stays with the word it was PlayBlocks' to give to, one given again over it too.
  const had = new Map(base.words.map((w) => [w.key, w.tags ?? []]));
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
      else if (isLocked(t) && !had.get(w.key)?.includes(t))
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

type Loaded = { ok: true; engine: Engine } | { ok: false; problems: Problem[] };

/** Every layer of a project on top of the shipped definitions, outermost first. */
function merge(base: Definitions, layers: ProjectDefinitions[]): Merged {
  const problems: Problem[] = [];
  let defs = base;
  for (const l of layers) {
    const m = withProject(defs, l);
    problems.push(...m.problems);
    defs = m.defs;
  }
  return { defs, problems };
}

/** The engine for the shipped definitions and a project's: only when every check passes. */
export function loadProject(base: Definitions, ...layers: ProjectDefinitions[]): Loaded {
  const merged = merge(base, layers);
  const engine = engineFor(merged.defs);
  const problems = [...merged.problems, ...engine.problems];
  return problems.length ? { ok: false, problems } : { ok: true, engine };
}

interface ProjectProof {
  ok: boolean;
  hash: string;
  counts: Counts;
  problems: Problem[];
  /** The examples of the project's own words. */
  examples: { read: number; of: number; problems: ExampleProblem[] };
  /**
   * Shipped example lines whose outcome the project changed: a line that no longer reads, or a
   * refused line that now reads. For the project to see; not a failure, since a project may take a
   * word out or add a name on purpose.
   */
  changed: ExampleProblem[];
}

/** The proof for the shipped definitions and a project's: the example of every word it gives must read. */
export function proveProject(base: Definitions, ...layers: ProjectDefinitions[]): ProjectProof {
  const merged = merge(base, layers);
  const engine = engineFor(merged.defs);
  const problems = [...merged.problems, ...engine.problems];
  const lines = layers
    .flatMap((l) => l.words ?? [])
    .flatMap((d) => (d.example ? [{ text: d.example, group: 'project' }] : []));
  const { read, of, problems: unread } = checkExamples(engine, lines, []);
  return {
    ok: problems.length === 0 && unread.length === 0,
    hash: hashOf(merged.defs),
    counts: countsOf(engine),
    problems,
    examples: { read, of, problems: unread },
    changed: problems.length ? [] : checkExamples(engine).problems,
  };
}
