// The backbone's commands: `npx playblocks grammar.prove`, `grammar.lookup`, `grammar.read`,
// `grammar.templates` and `grammar.tags`. Each reads what the project's steps are read with: the
// shipped definitions and the project's own on top, those of the profile in force or of one named
// (`--profile Pega`), and one definition's file to try (`--try gesture.ts`); only the proof is of the
// shipped ones alone when neither is named. Reading a project's profiles is not this module's: the one that does hands
// their definitions in (`onProjectGrammar`).
import { defineOp, type OpContext, type OpDef, PbError } from '../registry/index.ts';
import { DEFINITIONS } from './definitions.ts';
import { type Engine, type ReadingNode, read, show } from './engine.ts';
import { type Hit, indexOf, lookup, makesOf } from './lookup.ts';
import { type ProjectDefinitions, proveProject } from './project.ts';
import { engineFor, prove } from './prove.ts';
import { scopes, type Under } from './scope.ts';
import { tagLibrary } from './tags.ts';

const READ = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

/** Whose definitions a command reads with. */
interface Whose {
  profile?: string;
  try?: string;
}
const WHOSE = {
  profile: {
    type: 'string',
    desc: "the profile whose words, templates and kinds stand on the shipped ones (default for the project's own; without it, the one in force)",
  },
  try: {
    type: 'string',
    desc: "one definition's file (define(<kind>, <name>, { … })) to try on top, before it is put in a profile",
  },
} as const;

/** How a project's own definitions are read. */
interface ProjectGrammar {
  /** A layer for each profile of the chain, outermost first. */
  layers(cwd: string, whose: Whose): Promise<ProjectDefinitions[]>;
  /** What the project's steps are read with there, its element types and value types known. */
  engine(cwd: string, whose: Whose): Promise<Engine>;
}
let projectGrammar: ProjectGrammar | undefined;
/** Say how a project's own definitions are read: the module that reads its profiles does. */
export function onProjectGrammar(read: ProjectGrammar): void {
  projectGrammar = read;
}

/** The engine a command reads with: what the project's steps are read with, or the shipped one where nothing reads a project's profiles. */
const engineOf = async (i: Whose, ctx: OpContext): Promise<Engine> =>
  projectGrammar || i.profile || i.try ? projects().engine(ctx.cwd, i) : engineFor();

function projects(): ProjectGrammar {
  if (!projectGrammar) throw new PbError('E_STATE', 'nothing here reads the profiles of a project');
  return projectGrammar;
}

const under = (u: Under) => ({
  openers: u.openers.map((o) => ({
    opener: show(o.opener),
    reach: o.reach,
    ...(o.inside.length ? { foundIn: o.inside.map((x) => show(x)) } : {}),
  })),
  conditions: u.conditions.map((c) => ({
    branch: c.branch,
    condition: c.cond ? show(c.cond) : 'the `if` of the line before',
  })),
  modes: u.modes,
});

/** One line a person can read for each thing found. */
function brief(h: Hit): string {
  switch (h.is) {
    case 'word': {
      const forms = h.forms
        .map((f) => `${f.role} "${f.text}"${f.tags ? ` (${f.tags.join(', ')})` : ''}`)
        .join(', ');
      const fills = h.fills.map((f) => f.id).join(', ');
      const open = h.open.map((f) => f.id).join(', ');
      return [
        `"${h.text}": the ${h.role} form of the ${h.kind} "${h.key}" (${h.layer}; ${h.kindAbout})`,
        `where: ${h.where}`,
        `forms: ${forms}`,
        fills ? `fills: ${fills}` : '',
        open ? `open to its kind: ${open}` : '',
        h.fixed ? `fixed: ${h.fixed}` : '',
        h.carries ? `tags: ${h.carries.join(', ')}` : '',
        h.needs ? `needs ${h.needs} of what it is said of` : '',
        h.opposite ? `opposite: ${h.opposite}` : '',
        h.ends ? `ends in: ${h.ends}` : '',
        h.gives ? `gives back: ${h.gives}` : '',
        h.about ?? '',
        h.example ? `e.g. ${h.example}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    case 'fixed word':
      return `"${h.text}": a fixed word of the grammar${h.what ? `. ${h.what}` : ''} · in: ${h.templates.map((t) => t.id).join(', ')}`;
    case 'template':
      return `${h.template.id}: a template that makes ${h.template.makes} · ${h.template.pattern} · ${h.template.about}${h.template.example ? ` · e.g. ${h.template.example}` : ''}${h.words.length ? ` · filled by: ${h.words.map((w) => w.key).join(', ')}` : ''}`;
    case 'family':
      return `${h.id}: a family of templates (${h.templates.map((t) => t.id).join(', ')}) · filled by: ${h.words.join(', ')}`;
    case 'kind':
      return `${h.id}: a kind of word (${h.layer}; ${h.about}) · forms: ${h.roles.map((r) => r.id).join(', ')} · words: ${h.words.join(', ')}`;
    case 'slot':
      return `${h.name}: built by ${h.madeBy.map((t) => t.id).join(', ')}${h.usedIn.length ? ` · taken by: ${h.usedIn.join(', ')}` : ''}`;
    case 'lexeme':
      return `${h.name}: ${h.what} e.g. ${h.example}`;
    case 'custom step':
      return `${h.key}: a custom step of the project's, an action${h.slots.length ? ` · its slots: ${h.slots.map((s) => `${s.name} (${s.kind})`).join(', ')}` : ''}`;
    case 'joiner class':
      return `${h.name}: a joiner class · ${h.what} (${h.begins.join(', ')})`;
  }
}

/** The proof for a project's definitions on top of the shipped ones. */
function projectProof(layers: ProjectDefinitions[]) {
  const r = proveProject(DEFINITIONS, ...layers);
  return {
    ok: r.ok,
    proved: r.ok
      ? `every line has at most one reading (${r.counts.states} states, no conflict)`
      : `${r.problems.length + r.examples.problems.length} problems`,
    hash: r.hash,
    counts: r.counts,
    examples: `${r.examples.read} of ${r.examples.of} of the examples of its words read`,
    problems: [...r.problems, ...r.examples.problems],
    changed: r.changed.map((c) =>
      c.kind === 'reads' ? `now reads: ${c.text}` : `no longer reads: ${c.text} (${c.message})`,
    ),
  };
}

const grammarProve = defineOp({
  name: 'grammar.prove',
  group: 'grammar',
  summary:
    "Prove the grammar backbone: build the parser from the templates and words and report every conflict, naming the words or templates that collide; answers from the proof kept in Git when no definition changed. With --profile or --try, the same for a project's own definitions on top, the examples of its words read too",
  example: 'npx playblocks grammar.prove --force',
  tags: READ,
  params: {
    force: { type: 'boolean', desc: 'build and check even when the kept proof has the same hash' },
    tables: {
      type: 'string',
      enum: ['lalr', 'lr1'],
      desc: 'which tables to build: lalr (default, small) or lr1 (the exact ones, much larger)',
    },
    ...WHOSE,
  },
  run: async (i: Whose & { force?: boolean; tables?: 'lalr' | 'lr1' }, ctx) => {
    if (i.profile || i.try) return projectProof(await projects().layers(ctx.cwd, i));
    const r = prove(DEFINITIONS, { force: i.force, mode: i.tables });
    return {
      ok: r.ok,
      proved: r.ok
        ? `every line has at most one reading (${r.from === 'stored' ? 'the proof kept in Git has this hash' : `built now, ${r.counts.states} states, no conflict`})`
        : `${r.problems.length + r.examples.problems.length} problems`,
      hash: r.hash,
      from: r.from,
      stored: r.stored,
      mode: r.mode,
      counts: r.counts,
      examples: `${r.examples.read} of ${r.examples.of} read; ${r.examples.refused} of ${r.examples.refusedOf} refused as they should be`,
      problems: [...r.problems, ...r.examples.problems],
    };
  },
});

const grammarLookup = defineOp({
  name: 'grammar.lookup',
  group: 'grammar',
  summary:
    'Look up any word, form, alias, fixed word, mark, template, family, kind, slot or custom step of the grammar backbone: what it is, its forms, and the templates it fills',
  example: 'npx playblocks grammar.lookup containing',
  tags: READ,
  params: {
    word: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'what to look up, e.g. contains, "more than", then, claimverb, relation, Claim',
    },
    ...WHOSE,
  },
  run: async (i: Whose & { word: string }, ctx) => {
    const { defs, customSteps } = await engineOf(i, ctx);
    const a = lookup(i.word, { ...indexOf(defs), customSteps });
    return {
      query: a.query,
      found: a.hits.length,
      brief: a.hits.length
        ? a.hits.map(brief)
        : [`nothing is called "${a.query}"${a.near.length ? `; close: ${a.near.join(', ')}` : ''}`],
      hits: a.hits,
      near: a.near,
    };
  },
});

const grammarRead = defineOp({
  name: 'grammar.read',
  group: 'grammar',
  summary:
    'Read one line with the grammar backbone: its one reading and what each step stands under (openers, conditions), or where it stops, what could stand there, and the nearest lines that do read',
  example: 'npx playblocks grammar.read \'click the "Save" Button\'',
  tags: READ,
  params: {
    line: { type: 'string', required: true, pos: 0, desc: 'the line to read' },
    ...WHOSE,
  },
  run: async (i: Whose & { line: string }, ctx) => {
    const r = read(await engineOf(i, ctx), i.line);
    if (!r.ok)
      return {
        ok: false,
        at: r.at,
        stopsAt: i.line.slice(r.at, r.at + 24),
        message: r.message,
        couldBe: r.expected,
        tryThis: r.tryThis,
      };
    const s = scopes(r.reading);
    return {
      ok: true,
      shown: show(r.reading),
      needsBefore: r.needsBefore,
      steps: s.steps.map((st) => ({ at: st.at, step: show(st.step as ReadingNode), ...under(st) })),
      handsDown: s.down ? under(s.down) : undefined,
      reading: r.reading,
    };
  },
});

const grammarTemplates = defineOp({
  name: 'grammar.templates',
  group: 'grammar',
  summary:
    'List the templates of the grammar backbone, all or those that make one thing or are filled by one kind',
  tags: READ,
  params: {
    makes: { type: 'string', desc: 'only the templates that make this (Claim, Filter, Action …)' },
    kind: { type: 'string', desc: 'only the templates the words of this kind fill' },
    ...WHOSE,
  },
  run: async (i: Whose & { makes?: string; kind?: string }, ctx) => {
    const ts = (await engineOf(i, ctx)).defs.templates.filter(
      (t) =>
        (!i.makes ||
          makesOf(t).some((m) => m.toLowerCase() === i.makes?.toLowerCase()) ||
          t.makes.replace('@', '').toLowerCase() === i.makes.toLowerCase()) &&
        (!i.kind || t.boundTo === i.kind),
    );
    return {
      count: ts.length,
      templates: ts.map((t) => ({
        id: t.id,
        makes: t.makes,
        pattern: t.pattern,
        about: t.about,
        example: t.example,
        family: t.family,
        filledBy: t.boundTo,
      })),
    };
  },
});

const grammarTags = defineOp({
  name: 'grammar.tags',
  group: 'grammar',
  summary:
    'List the tag library in force: each tag, what it means, the words and the types carrying it, the words needing it, and for the verbs and states among those the state a verb ends in and each opposite (a profile defines a tag of its own, and the words that carry it)',
  example: 'npx playblocks grammar.tags --hidden',
  tags: READ,
  params: {
    word: { type: 'string', pos: 0, desc: "only this word's tags" },
    hidden: { type: 'boolean', desc: "include PlayBlocks' hidden tags (metadata)" },
    ...WHOSE,
  },
  run: async (i: Whose & { word?: string; hidden?: boolean }, ctx) => {
    const { defs } = await engineOf(i, ctx);
    const shown = tagLibrary(defs, { hidden: i.hidden });
    if (i.word === undefined) return { tags: shown };
    const w = defs.words.find((x) => x.key === i.word);
    if (!w) throw new PbError('E_NOT_FOUND', `no word "${i.word}"`);
    return {
      word: w.key,
      tags: shown.filter((t) => t.words.includes(w.key) || t.types.includes(w.key)).map((t) => t.name),
      needs: shown.filter((t) => t.needs.includes(`${w.kind} ${w.key}`)).map((t) => t.name),
    };
  },
});

export const ops: OpDef[] = [grammarProve, grammarLookup, grammarRead, grammarTemplates, grammarTags];
