// Workbench operations: spec files as blocks, and collaboration tools. Every tool is a
// registry operation, so agents reach it through the CLI and MCP and the person through
// the GUI. None of them is available to finished tests (no "library" tag).
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
  locate,
  matchesView,
  revealNode,
  type Session,
  type SessionManager,
  sessionsOf,
  viewSentence,
} from '../agent/index.ts';
import { resetCatalog, yaml } from '../data/index.ts';
import { livePicture } from '../driver-browser/index.ts';
import type { SNode, Snapshot } from '../snapshot/index.ts';
import { runInNewContext } from 'node:vm';
import YAML from 'yaml';
import { defineOp, type OpContext, type OpDef, type OpTags, PbError, raceSignal } from '../registry/index.ts';
import { CATALOG, type Collab, describeAction, type Placement, type PlacementKind } from './collab.ts';
import {
  blockLabel,
  emitSpec,
  importedFlows,
  parseSpec,
  quote,
  type SpecModel,
  stepLists,
  stepsInScope,
} from './spec.ts';
import {
  blocksDir,
  checkFile,
  flowFiles,
  frozenDir,
  frozenHtmlInline,
  readFrozen,
  type StepIndex,
  writeFrozen,
  flowTestsFile,
  loadActorFiles,
  loadSelectorFiles,
  ERROR_KINDS,
  parseSentence,
  tagFits,
  withBlockGrammar,
  RECORD_BASE,
  type StepAction,
  withFailureSlot,
  writeSentence,
  writeStep,
  itReachProblems,
  handsDownSubject,
  unsureFormProblems,
  readPieces,
  stepEngine,
  verbRead,
  underTheHood,
  ensureProfile,
} from '../steps/index.ts';
import { setWorkbenchLaunch, type WorkbenchLaunch, workbenchLaunch } from '../config/index.ts';
import { builtInReserved, checkTemplate, templateForms } from '../template/index.ts';
import { pluralOf } from '../lexicon/index.ts';
import {
  categoryNames,
  type Description,
  formatDescription,
  parseDescription,
  typeDefinition,
} from '../describe/index.ts';
import { RESULTS_DIR, type RunRecord } from '../records/index.ts';

type Blocks = SpecModel['blocks'];
const eachStep = (bs: Blocks, fn: (b: Extract<Blocks[number], { kind: 'step' }>) => void) => {
  for (const b of bs) {
    if (b.kind === 'step') fn(b);
    for (const list of stepLists(b)) eachStep(list, fn);
  }
};

/**
 * Each step with whether `it` may reach its parent: a step nested under a step that ends with a
 * colon and has a subject (`for every Row as "r":`, `in the Dialog:`).
 */
const eachStepReach = (
  bs: Blocks,
  fn: (b: Extract<Blocks[number], { kind: 'step' }>, reach: boolean) => void,
  reach = false,
) => {
  for (const b of bs) {
    if (b.kind === 'step') fn(b, reach);
    const header = b.kind === 'step' && /:\s*$/.test(b.sentence) && handsDownSubject(b.sentence);
    for (const list of stepLists(b))
      eachStepReach(list, fn, list === (b as { body?: Blocks }).body && !!header);
  }
};
/** Read a step's sentence. */
const readStep = (sentence: string, _reach?: boolean) => parseSentence(sentence);

/** A one-action group's member lines, and the joiner the writer puts between each pair.
 * Display only. The actions are not rewritten, so an untouched save keeps the typed sentence.
 * A member the writer cannot say leaves the group with nothing to show.
 */
export function groupShown(actions: StepAction[]): { lines: string[]; joins: string[] } {
  const only = actions.length === 1 ? actions[0] : undefined;
  const members = only?.verb === 'group' ? only.group : undefined;
  if (!members?.length) return { lines: [], joins: [] };
  const lines: string[] = [];
  for (const member of members) {
    try {
      const line = writeLineOf(member);
      if (!line) return { lines: [], joins: [] };
      lines.push(line);
    } catch {
      return { lines: [], joins: [] };
    }
  }
  const joins: string[] = [];
  for (let i = 1; i < members.length; i++) {
    try {
      const both = writeSentence(members.slice(0, i + 1));
      const head = writeSentence(members.slice(0, i));
      const tail = lines[i] ?? '';
      joins.push(
        both.startsWith(head) && both.endsWith(tail) && both.length >= head.length + tail.length
          ? both.slice(head.length, both.length - tail.length)
          : ' ',
      );
    } catch {
      joins.push(' ');
    }
  }
  return { lines, joins };
}

/** One action as the writer would show it on its own, including a colon the line writer adds. */
const writeLineOf = (action: StepAction): string => {
  const line = writeSentence([action]);
  return line || writeStep(action);
};

/** Mark each step with its reading (its actions and pieces), or with the reader's reason when the grammar does not read it. */
function annotateSteps(model: SpecModel): void {
  eachStepReach(model.blocks, (b, reach) => {
    try {
      const p = readStep(b.sentence, reach);
      b.phrase = { actions: p.actions, raw: p.raw };
      // The line cut into the pieces its blocks show (the grammar's reading; the pieces give the line back).
      const cut = readPieces(stepEngine(), b.sentence);
      if (cut.ok) b.pieces = cut.pieces;
      // What the step reaches under the hood in human mode (an attribute, a named selector): the
      // line is outlined and says so (CS 27).
      const flat = (as: StepAction[]): StepAction[] =>
        as.flatMap((a) =>
          a.verb === 'group' ? flat(a.group ?? []) : a.cond ? [a, a.cond as StepAction] : [a],
        );
      const hood = [...new Set(flat(p.actions).map(underTheHood).filter(Boolean))];
      if (hood.length) b.hood = hood.join('; ');
      const shown = groupShown(p.actions);
      if (shown.lines.length) b.phrase.shown = shown;
      // Slots and declared slots ('{{x}}', 'Category: {{x}}'): the parser reads their
      // text, the blocks draw them as placeholder pills and write their quotes back.
      const slots = stepSlots(b.sentence);
      if (slots.length) b.phrase.slots = slots;
    } catch (e) {
      b.invalid = (e as Error).message;
    }
  });
}

/** A step's slot forms, parsed only (nothing resolves): what the slot holds and its category. */
function stepSlots(
  sentence: string,
): { form: 'slot' | 'declared'; raw: string; category?: string; written: string; text: string }[] {
  try {
    return templateForms(sentence).flatMap((p) =>
      p.kind === 'ref' && (p.form === 'slot' || p.form === 'declared')
        ? [
            {
              form: p.form,
              raw: p.raw,
              ...(p.category ? { category: p.category } : {}),
              written: p.written,
              // The text the step parser hands the block for it (the quotes taken off).
              text: p.form === 'declared' ? `${p.category}: {{${p.raw}}}` : `{{${p.raw}}}`,
            },
          ]
        : [],
    );
  } catch {
    return [];
  }
}

/** A slot keeps its single quotes when the step is written again from the blocks. */
function keepSlotQuotes(sentence: string, slots: { written: string; text: string }[]): string {
  let out = sentence;
  for (const sl of slots) {
    if (out.includes(sl.written)) continue;
    out = out.replace(`"${sl.text}"`, sl.written);
  }
  return out;
}

/** Turn edited phrase steps back into sentences (unchanged phrases keep their text). */
function writeEditedSteps(model: SpecModel): void {
  eachStepReach(model.blocks, (b, reach) => {
    const p = b.phrase;
    const joins = (p as { joins?: (string | null)[] } | undefined)?.joins;
    // Nothing changed in the block: the sentence stays exactly as typed (a lone colon header such
    // as `for every Row as "r":` does not survive the writer on its own).
    const same =
      p?.edited &&
      JSON.stringify(p.edited) === JSON.stringify(p.actions) &&
      (!joins || joins.every((j, k) => j === null || j === undefined || j === p.raw.joins[k]));
    if (p?.edited && !same) {
      // Joiners chosen in the block (then, and, a comma, _) replace the ones typed.
      const raw = joins ? { ...p.raw, joins: joins.map((j, k) => j ?? p.raw.joins[k]) } : p.raw;
      let sentence = writeSentence(p.edited as StepAction[], raw, p.actions as StepAction[]);
      // The failure-mode word typed in front of the step (verify, try) is not one of its actions:
      // an edit in the blocks keeps it.
      sentence = withFailureSlot(b.sentence, sentence);
      // A colon header edited in the blocks keeps its colon (its nested steps follow it).
      if (/:\s*$/.test(b.sentence) && !/:\s*$/.test(sentence)) sentence = `${sentence}:`;
      const slots = stepSlots(b.sentence);
      if (slots.length) sentence = keepSlotQuotes(sentence, slots);
      try {
        readStep(sentence, reach);
      } catch (e) {
        // A type chosen through Custom * is saved as written: it reads through
        // the unknown-type fallback where a profile turns it on, and is flagged until defined.
        if (!/unknown element category/.test((e as Error).message)) throw e;
      }
      b.sentence = sentence;
    }
    delete b.phrase;
    delete b.pieces;
    delete b.hood;
    delete b.invalid;
  });
}
import { type BuiltDefinition, definitionSource, projectDefinitions, saveDefinition } from './source.ts';
import { openWindow } from './window.ts';
import {
  cardInWindow,
  clearWindow,
  listWindow,
  placeInWindow,
  pointInWindow,
  splitPlacements,
} from './wbguide.ts';
import { makeCall, makeFlow, makeTest, type SeenRequest, type StepValue, stepValues } from './makeinto.ts';
import { relativePosix, toPosix } from '../paths/index.ts';
import { checkSettings, LAUNCH_ENV, launchRows, currentSettings } from '../settings/index.ts';

const SPEC_READ: OpTags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' };
const SPEC_WRITE: OpTags = { ...SPEC_READ, effect: 'write' };
// Collaboration tools talk to the person; they do not act on the page as the agent,
// so human-mode agents may use them.
const COLLAB: OpTags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'write',
};
const COLLAB_READ: OpTags = { ...COLLAB, effect: 'read' };
const sessionParam = { session: { type: 'string', desc: 'session id (default: current)' } } as const;

export function collabOf(ctx: OpContext): Collab {
  const c = ctx.services.collab as Collab | undefined;
  if (!c)
    throw new PbError('E_STATE', 'collaboration tools need the Workbench', {
      possibleCause: 'the Workbench may not be running (npx playblocks workbench starts it)',
    });
  return c;
}

/** The files that open as blocks: every test file, and every file that defines a flow, wherever it is. */
function specFiles(dir: string, out: string[] = [], root = dir): string[] {
  for (const n of readdirSync(dir)) {
    if (n === 'node_modules' || n.startsWith('.') || n === 'playblocks-results' || n === 'dist') continue;
    const p = join(dir, n);
    if (statSync(p).isDirectory()) specFiles(p, out, root);
    // `/` on every OS, like record paths; spec open|save accept it on Windows too.
    else if (/\.(spec|test)\.[cm]?[jt]s$/.test(n)) out.push(relative(root, p).replaceAll(sep, '/'));
  }
  if (dir === root) for (const f of flowFiles(root)) out.push(relative(root, f).replaceAll(sep, '/'));
  // Natural order: tests/2-x before tests/10-x.
  return out.sort(naturalCompare);
}

/** Compare names with their numbers as numbers: "2-a" before "10-a". */
function naturalCompare(a: string, b: string): number {
  return a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' }) || (a < b ? -1 : a > b ? 1 : 0);
}

/** Whether `p` is `root` or inside it. A plain prefix test would also accept a sibling such as `root-other`. */
export function isInside(root: string, p: string): boolean {
  const rel = relative(resolve(root), resolve(p));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
}

function safePath(cwd: string, file: string): string {
  const p = resolve(cwd, file);
  if (!isInside(cwd, p)) throw new PbError('E_INPUT', 'file must be inside the project');
  // PlayBlocks' own files, its shipped definitions included, are never edited from a project:
  // copy a definition into a project profile to override it.
  if (relative(resolve(cwd), p).split(sep).includes('node_modules'))
    throw new PbError('E_INPUT', `${file} is an installed package's file, not the project's`, {
      possibleCause:
        "this may be because PlayBlocks' own definitions are not edited from a project; copy one into a project profile to override it (profile.entry <profile> --section … --key … --action copy)",
    });
  return p;
}

const specList = defineOp({
  name: 'spec.list',
  group: 'sentences',
  summary: 'List spec files in the project',
  tags: SPEC_READ,
  run: (_i, ctx) => specFiles(ctx.cwd),
});

/** Flows a spec imports from the project's own files, so calls to them become blocks. */
function projectFlows(cwd: string, file: string): string[] {
  return importedFlows(readFileSync(file, 'utf8'), (spec) => {
    const base = resolve(dirname(file), spec);
    for (const p of [
      base,
      ...['.ts', '.js', '.mts', '.mjs'].map((e) => base.replace(/\.[cm]?js$/, '') + e),
    ]) {
      if (isInside(cwd, p) && existsSync(p) && statSync(p).isFile()) return readFileSync(p, 'utf8');
    }
    return undefined;
  });
}

/**
 * Lines cut into the pieces the blocks show, each read by the grammar in force for the project.
 * The editor asks before it offers a change (a part clipped onto a query, a new claim, a verb):
 * a line that does not read cannot be built, and the reason is the grammar's own (principle 24).
 */
export const sentenceRead = defineOp({
  name: 'sentence.read',
  group: 'sentences',
  summary:
    "Cut lines into the pieces the Workbench's blocks show (phrases, joins, queries with their parts), or say where each stops",
  tags: SPEC_READ,
  params: {
    lines: { type: 'strings', required: true, pos: 0, desc: 'the lines to read' },
    profile: { type: 'string', desc: 'the profile the lines are under (default: the one in force)' },
  },
  async run(i: { lines: string[]; profile?: string }, ctx) {
    await loadSelectorFiles(ctx.cwd);
    // The profile's own element types (its folder's *.selectors.yaml, their tags) are in force,
    // as they are when the lines run.
    const name = i.profile ?? (currentSettings().profile as string | undefined);
    try {
      ensureProfile(name, ctx.cwd);
    } catch {}
    const parts = String(name ?? '')
      .split(/[\\/]/)
      .filter(Boolean);
    const engine = stepEngine(ctx.cwd, [
      ...new Set(['default', ...parts.map((_, k) => parts.slice(0, k + 1).join('/'))]),
    ]);
    return i.lines.map((line) => {
      // A word that does not fit what it is said of (a tag its type lacks) is refused by the reader
      // like any other line that is no line of the grammar.
      const r = readPieces(engine, line);
      if (!r.ok)
        return { ok: false, at: r.at, message: r.message, ...(r.unknown ? { unknown: r.unknown } : {}) };
      // What the line means is checked too (a colon only where nested steps can stand).
      try {
        readStep(line);
      } catch (e) {
        return { ok: false, at: 0, message: (e as Error).message, pieces: r.pieces };
      }
      return { ok: true, pieces: r.pieces };
    });
  },
});

/**
 * What fits a selected block by tags, both ways, each answer the grammar's own (the one function
 * the reader refuses a line by): for a thing, every word that needs a tag its type does not carry;
 * for a phrase, the element types that do not carry a tag one of its words needs. The tree greys
 * them with the reason.
 */
const sentenceFits = defineOp({
  name: 'sentence.fits',
  group: 'sentences',
  summary:
    'For a thing, the words it does not take, by kind:key (a verb, a state, a place word or a part needs a tag its type does not carry); for a phrase, the element types that do not carry a tag one of its words needs',
  example: 'npx playblocks sentence.fits --thing \'the "Name" Textbox\'',
  tags: SPEC_READ,
  params: {
    thing: { type: 'string', desc: 'a thing as a step writes it (the "Name" Textbox)' },
    phrase: { type: 'string', desc: 'an action phrase (drag the "Card" Card to the "Done" List)' },
    profile: { type: 'string', desc: 'the profile the block is under (default: the one in force)' },
  },
  async run(i: { thing?: string; phrase?: string; profile?: string }, ctx) {
    await loadSelectorFiles(ctx.cwd);
    try {
      ensureProfile(i.profile ?? (currentSettings().profile as string | undefined), ctx.cwd);
    } catch {}
    return tagFits(i);
  },
});

const specOpen = defineOp({
  name: 'spec.open',
  group: 'sentences',
  summary: 'Open a spec file as blocks (code outside the PlayBlocks shape stays as code blocks)',
  example: 'npx playblocks spec.open tests/checkout.spec.ts --outline',
  tags: SPEC_READ,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    outline: { type: 'boolean', desc: 'labels only' },
  },
  async run(i: { file: string; outline?: boolean }, ctx) {
    const file = safePath(ctx.cwd, i.file);
    const model = parseSpec(readFileSync(file, 'utf8'), { flows: projectFlows(ctx.cwd, file) });
    await loadActorFiles(ctx.cwd);
    await loadSelectorFiles(ctx.cwd);
    if (!i.outline) {
      annotateSteps(model);
      annotateCalls(model, ctx.cwd);
      return model;
    }
    const lines: string[] = [];
    const walk = (bs: SpecModel['blocks'], d: number) => {
      for (const b of bs) {
        lines.push(`${'  '.repeat(d)}${b.kind}: ${blockLabel(b)}`);
        if (b.kind === 'if' && b.question) {
          lines.push(`${'  '.repeat(d)}${b.form} these`);
          walk(b.question, d + 1);
          lines.push(`${'  '.repeat(d)}then`);
        }
        if ('body' in b) walk(b.body ?? [], d + 1);
        if (b.kind === 'if' && b.else) {
          lines.push(`${'  '.repeat(d)}else`);
          walk(b.else, d + 1);
        }
        for (const [list, said] of [
          [b.kind === 'log' ? b.doneSteps : undefined, 'when done'],
          [b.kind === 'log' ? b.failedSteps : undefined, 'when it fails'],
        ] as const)
          if (list) {
            lines.push(`${'  '.repeat(d)}${said}`);
            walk(list, d + 1);
          }
      }
    };
    walk(model.blocks, 0);
    return lines;
  },
});

/** Calls to the project's own functions carry their parameter names (read from source) for argument pills. */
function annotateCalls(model: SpecModel, cwd: string): void {
  let defs: Map<string, { params: string[]; map?: boolean }> | undefined;
  const walk = (bs: SpecModel['blocks']) => {
    for (const b of bs) {
      if (b.kind === 'call') {
        defs ??= new Map(
          projectDefinitions(cwd).map((d) => [d.name, { params: d.params.map((p) => p.name), map: d.map }]),
        );
        const d = defs.get(b.name);
        if (d) Object.assign(b, { params: d.params, ...(d.map ? { map: true } : {}) });
      }
      for (const list of stepLists(b)) walk(list);
    }
  };
  walk(model.blocks);
}

/** A new test file with one test in it, or a flow file with one flow, ready to open as blocks (New test, New flow). */
export const specNew = defineOp({
  name: 'spec.new',
  group: 'sentences',
  summary: 'A new test file with one test (tests/<name>.spec.ts), or --flow a flow file (flows/<name>.ts)',
  example: 'npx playblocks spec.new "Checkout with a coupon"',
  tags: SPEC_WRITE,
  params: {
    name: {
      type: 'string',
      required: true,
      pos: 0,
      desc: "the test's or flow's title; the file is named after it",
    },
    dir: { type: 'string', desc: 'the folder for the file (tests, or flows with --flow)' },
    flow: { type: 'boolean', desc: 'a flow file in place of a test file' },
  },
  run(i: { name: string; dir?: string; flow?: boolean }, ctx) {
    const title = i.name.trim();
    if (!title) throw new PbError('E_INPUT', `a new ${i.flow ? 'flow' : 'test'} needs a name`);
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) throw new PbError('E_INPUT', `"${title}" has no letters or digits to name its file`);
    const file = `${(i.dir ?? (i.flow ? 'flows' : 'tests')).replace(/\/+$/, '')}/${slug}${i.flow ? '.ts' : '.spec.ts'}`;
    const p = safePath(ctx.cwd, file);
    if (existsSync(p)) throw new PbError('E_INPUT', `${file} exists already`);
    mkdirSync(dirname(p), { recursive: true });
    // A flow is named in code after its title: Fill the contact is fillTheContact.
    const name = slug.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase()).replace(/^(\d)/, '_$1');
    const text = i.flow
      ? `import { flow, pb } from 'playblocks';\n\nexport const ${name} = flow(${quote(title)}, async () => {\n  await pb('navigate to "https://example.com"');\n});\n`
      : `import { pb, test } from 'playblocks';\n\ntest(${quote(title)}, async () => {\n  await pb('navigate to "https://example.com"');\n});\n`;
    writeFileSync(p, text);
    return { file };
  },
});

const specSave = defineOp({
  name: 'spec.save',
  group: 'sentences',
  summary: 'Save blocks back to the spec file (unchanged blocks keep their exact text)',
  tags: SPEC_WRITE,
  params: { file: { type: 'string', required: true, pos: 0 }, model: { type: 'json', required: true } },
  run(i: { file: string; model: SpecModel }, ctx) {
    // Data blocks must parse before they are written.
    const check = (bs: SpecModel['blocks']) => {
      for (const b of bs) {
        if (b.kind === 'data' && b.format === 'yaml') {
          try {
            yaml(b.text);
          } catch (e) {
            throw new PbError('E_INPUT', `YAML data "${b.name}": ${(e as Error).message}`);
          }
        }
        for (const list of stepLists(b)) check(list);
      }
    };
    check(i.model.blocks);
    writeEditedSteps(i.model);
    // Templates must be valid before they are written (unknown functions, bad escapes).
    const known = projectFunctions(ctx.cwd);
    eachStep(i.model.blocks, (b) => {
      const bad = checkTemplate(b.sentence, ctx.cwd, known);
      if (bad.length) throw new PbError('E_INPUT', `step "${b.sentence}": ${bad[0]}`);
    });
    const text = emitSpec(i.model);
    const p = safePath(ctx.cwd, i.file);
    const before = existsSync(p) ? readFileSync(p, 'utf8') : '';
    writeFileSync(p, text);
    return { file: i.file, changed: before !== text, bytes: text.length };
  },
});

/** Every pb() sentence and {{ }} template in a spec, checked; problems with their line. */
/** The project's own $ functions (defineFunction), read from source. */
function projectFunctions(cwd?: string): string[] {
  if (!cwd) return [];
  try {
    return projectDefinitions(cwd)
      .filter((d) => d.kind === 'function')
      .map((d) => d.name);
  } catch {
    return [];
  }
}

function checkSpecText(text: string, cwd?: string): { line: number; problem: string; sentence?: string }[] {
  const out: { line: number; problem: string; sentence?: string }[] = [];
  const known = projectFunctions(cwd);
  const lines = text.split('\n');
  const re = /\bpb(?:\.test)?\(\s*(['"])((?:\\.|(?!\1).)*)\1/g;
  // Each step is read with the grammar the blocks around it give (a block's own unnamed profile),
  // matched to the lines in document order.
  const scoped = new Map<string, Record<string, unknown>[][]>();
  try {
    for (const s of stepsInScope(parseSpec(text))) {
      const q = scoped.get(s.sentence) ?? [];
      q.push(s.grammar);
      scoped.set(s.sentence, q);
    }
  } catch {}
  lines.forEach((l, n) => {
    for (const m of l.matchAll(re)) {
      const sentence = m[2].replace(/\\(.)/g, '$1');
      const grammar = scoped.get(sentence)?.shift() ?? [];
      // A dynamic step's shape is known only when it runs: its grammar is not checked here.
      if (/dynamic:\s*true/.test(l.slice(m.index))) continue;
      try {
        withBlockGrammar(grammar as never, () =>
          parseSentence(
            /^\s*pb\.test/.test(l.slice(m.index)) && !/^(ensure|verify)\b/i.test(sentence)
              ? `ensure ${sentence}`
              : sentence,
          ),
        );
      } catch (e) {
        out.push({ line: n + 1, problem: (e as Error).message, sentence });
      }
      for (const p of checkTemplate(sentence, cwd, known)) out.push({ line: n + 1, problem: p, sentence });
    }
  });
  // `it` over the file's real nesting: under a subjectless header it is an error.
  out.push(...itReachProblems(text));
  return out.sort((a, b) => a.line - b.line);
}

const checkOp = defineOp({
  name: 'check',
  group: 'sentences',
  summary:
    'Check every spec: pb() sentences the grammar does not read, and {{ }} templates with bad syntax or unknown functions',
  tags: SPEC_READ,
  params: { file: { type: 'string', pos: 0, desc: 'one spec (default: all)' } },
  async run(i: { file?: string }, ctx) {
    await loadActorFiles(ctx.cwd);
    await loadSelectorFiles(ctx.cwd);
    const files = i.file ? [i.file] : specFiles(ctx.cwd);
    return [
      ...files.flatMap((f) =>
        checkSpecText(readFileSync(safePath(ctx.cwd, f), 'utf8'), ctx.cwd).map((p) => ({ file: f, ...p })),
      ),
      // Word forms still guessed in the project's definitions: unsure until confirmed.
      ...(i.file ? [] : unsureFormProblems().map((p) => ({ file: 'definitions', line: 0, ...p }))),
    ];
  },
});

/** A short random ID, checked unique against the given text (s + 5 characters). */
function newStepId(taken: string): string {
  for (;;) {
    const id = `s${Math.random().toString(36).slice(2, 7)}`;
    if (!taken.includes(id)) return id;
  }
}

const bookmarkOp = defineOp({
  name: 'bookmark',
  group: 'records',
  summary:
    'Give the pb() step on a line a permanent ID, so other steps can reference what it saved ({{#s7f3k2.id}}); an existing ID is kept',
  tags: SPEC_WRITE,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    line: { type: 'number', required: true, pos: 1 },
    name: { type: 'string', desc: 'also give a readable name' },
  },
  run(i: { file: string; line: number; name?: string }, ctx) {
    const p = safePath(ctx.cwd, i.file);
    const text = readFileSync(p, 'utf8');
    const lines = text.split('\n');
    const l = lines[i.line - 1];
    if (l === undefined) throw new PbError('E_INPUT', `${i.file} has no line ${i.line}`);
    // The call may run over several lines: the sentence, its options object (nested
    // braces and strings included) and steps nested under it after that.
    const lineStart = lines.slice(0, i.line - 1).join('\n').length + (i.line > 1 ? 1 : 0);
    const call = findPbCall(text, lineStart, lineStart + l.length);
    if (!call) throw new PbError('E_INPUT', `line ${i.line} has no pb() call`);
    const opts = call.opts;
    const existing = opts ? /\bid\s*:\s*['"]([\w-]+)['"]/.exec(opts.text)?.[1] : undefined;
    const id = existing ?? newStepId(text);
    if (existing && !i.name) return { file: i.file, line: i.line, id, changed: false };
    // Keep the other options as typed (commas inside their strings included); drop only the
    // id (and the name being replaced), then add ours as quoted string literals.
    const drop = i.name ? '(?:id|name)' : 'id';
    const inner = (opts?.text ?? '{}').slice(1, -1);
    const others = inner
      .replace(new RegExp(`\\b${drop}\\s*:\\s*(['"\`])(?:\\\\.|(?!\\1).)*\\1\\s*,?`, 'g'), '')
      .trim()
      .replace(/,\s*$/, '');
    const fields = [
      ...(others ? [others] : []),
      `id: '${id}'`,
      ...(i.name ? [`name: '${i.name.replace(/[\\']/g, '\\$&').replace(/\n/g, '\\n')}'`] : []),
    ];
    const obj = `{ ${fields.join(', ')} }`;
    const next = opts
      ? text.slice(0, opts.start) + obj + text.slice(opts.end)
      : `${text.slice(0, call.afterSentence)}, ${obj}${text.slice(call.afterSentence)}`;
    writeFileSync(p, next);
    return { file: i.file, line: i.line, id, changed: true };
  },
});

/** A pb() call starting between from and to: where its sentence ends and its options object, if any. */
function findPbCall(
  text: string,
  from: number,
  to: number,
): { afterSentence: number; opts?: { start: number; end: number; text: string } } | undefined {
  const re = /\bpb\(\s*/g;
  re.lastIndex = from;
  const m = re.exec(text);
  if (!m || m.index >= to) return undefined;
  let k = m.index + m[0].length;
  const q = text[k];
  if (q !== "'" && q !== '"' && q !== '`') return undefined;
  for (k++; k < text.length && text[k] !== q; k++) if (text[k] === '\\') k++;
  if (k >= text.length) return undefined;
  const afterSentence = k + 1;
  let j = afterSentence;
  while (/\s/.test(text[j] ?? '')) j++;
  if (text[j] !== ',') return { afterSentence };
  j++;
  while (/\s/.test(text[j] ?? '')) j++;
  if (text[j] !== '{') return { afterSentence };
  const start = j;
  let depth = 0;
  let quote = '';
  for (; j < text.length; j++) {
    const c = text[j];
    if (quote) {
      if (c === '\\') j++;
      else if (c === quote) quote = '';
    } else if (c === "'" || c === '"' || c === '`') quote = c;
    else if (c === '{') depth++;
    else if (c === '}' && --depth === 0)
      return { afterSentence, opts: { start, end: j + 1, text: text.slice(start, j + 1) } };
  }
  return undefined;
}

const runsLog = defineOp({
  name: 'runs.log',
  group: 'records',
  summary:
    'The latest run of each test in a spec, for the log view: steps with status, each phrase as it ran (time and outcome), the warnings, every resolved value (with its layer), and every save (with its step); live events while a run is going',
  tags: SPEC_READ,
  params: {
    file: { type: 'string', required: true, pos: 0 },
    live: { type: 'boolean', desc: 'also read the events of a run in progress' },
    launch: {
      type: 'string',
      desc: 'one launch only (the run selector); default: the latest run of each test',
    },
  },
  run(i: { file: string; live?: boolean; launch?: string }, ctx) {
    const want = toPosix(i.file);
    const results = process.env.PLAYBLOCKS_RESULTS_DIR ?? join(ctx.cwd, RESULTS_DIR);
    const tests: Record<string, unknown>[] = [];
    const seen = new Set<string>();
    const launches = existsSync(results)
      ? readdirSync(results)
          .filter((d) => !d.startsWith('.') && statSync(join(results, d)).isDirectory())
          .sort()
          .reverse()
      : [];
    // The launches that ran this spec, newest first, for the run selector.
    const ran: { launch: string; startedAt?: string; status: string; tests: number }[] = [];
    for (const l of launches) {
      let n = 0;
      let failed = 0;
      let at: string | undefined;
      for (const d of readdirSync(join(results, l))) {
        const f = join(results, l, d, 'record.json');
        if (!existsSync(f)) continue;
        try {
          const r = JSON.parse(readFileSync(f, 'utf8')) as RunRecord;
          if (toPosix(r.test.file) !== want) continue;
          n++;
          if (!r.ok) failed++;
          at ??= r.startedAt;
        } catch {}
      }
      if (n) ran.push({ launch: l, startedAt: at, status: failed ? `${failed} failed` : 'passed', tests: n });
    }
    for (const l of i.launch ? launches.filter((x) => x === i.launch) : launches) {
      // Within one launch a test may have several attempts: keep the last retry.
      const best = new Map<string, RunRecord>();
      for (const d of readdirSync(join(results, l))) {
        const f = join(results, l, d, 'record.json');
        if (!existsSync(f)) continue;
        let r: RunRecord;
        try {
          r = JSON.parse(readFileSync(f, 'utf8')) as RunRecord;
        } catch {
          continue;
        }
        const id = r.test.id ?? r.test.title;
        if (toPosix(r.test.file) !== want || seen.has(id)) continue;
        const had = best.get(id);
        if (!had || (r.retry ?? 0) > (had.retry ?? 0)) best.set(id, r);
      }
      for (const [id, r] of best) {
        seen.add(id);
        const ev = r.events as { type: string; step?: string; [k: string]: unknown }[];
        const dirOf = readdirSync(join(results, l)).find((d) => {
          try {
            return JSON.parse(readFileSync(join(results, l, d, 'record.json'), 'utf8')).id === r.id;
          } catch {
            return false;
          }
        });
        tests.push({
          id,
          title: r.test.title,
          dir: dirOf,
          attachments: (r.attachments ?? []).filter((a) => a.file && /^image\//.test(a.type)),
          frozen: (r.attachments ?? []).filter((a) => a.file && /^frozen( check)?: /.test(a.name)),
          line: r.test.line,
          retry: r.retry ?? 0,
          status: r.status,
          launch: r.launch,
          startedAt: r.startedAt,
          steps: r.steps.map((x) => ({
            path: x.path,
            title: x.title,
            ok: x.ok,
            err: x.err,
            start: x.start,
            ms: x.ms,
            line: x.line,
          })),
          values: ev
            .filter((e) => e.type === 'resolve')
            .map((e) => ({
              step: e.step,
              at: e.at,
              ref: e.ref,
              value: e.value,
              layers: e.layers,
              ...(e.inputs ? { inputs: e.inputs } : {}),
            })),
          // Each phrase as it ran (its time and how it ended), and the warnings logged on the way:
          // the log view paints them over the phrases.
          phrases: ev
            .filter((e) => e.type === 'phrase')
            .map((e) => ({ step: e.step, at: e.at, phrase: e.phrase, status: e.status, ms: e.ms })),
          notes: (r.logs ?? [])
            .filter((e) => e.level === 'warn' || e.level === 'error')
            .map((e) => ({ step: e.step, at: e.at, level: e.level, msg: e.msg })),
          // Whether each inline if held: the phrases it guards (or its else) were passed over.
          conditions: ev
            .filter((e) => e.type === 'condition')
            .map((e) => ({ step: e.step, at: e.at, text: e.text, holds: e.holds })),
          saves: ev
            .filter((e) => e.type === 'save')
            .map((e) => ({ step: e.step, at: e.at, key: e.key, value: e.value, to: e.to })),
          // Triggers that fired: shown where they fired, never replayed.
          triggers: ev
            .filter((e) => e.type === 'trigger')
            .map((e) => ({
              step: e.step,
              at: e.at,
              name: e.name,
              on: e.on,
              ...(e.stopped ? { stopped: true } : {}),
            })),
        });
      }
    }
    let live: unknown[] | undefined;
    if (i.live) {
      const dir = join(ctx.cwd, 'test-results', '.playblocks-events');
      if (existsSync(dir)) {
        const files = readdirSync(dir)
          .map((n) => ({ n, t: statSync(join(dir, n)).mtimeMs }))
          .filter((x) => Date.now() - x.t < 120_000)
          .sort((a, b) => b.t - a.t);
        if (files[0])
          live = readFileSync(join(dir, files[0].n), 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((l) => JSON.parse(l));
      }
    }
    return { file: i.file, tests, launches: ran, ...(live ? { live } : {}) };
  },
});

const runsAttachment = defineOp({
  name: 'runs.attachment',
  group: 'records',
  summary: 'A screenshot kept with a run record, as a data URL (for the replay bar)',
  tags: SPEC_READ,
  params: {
    launch: { type: 'string', required: true },
    dir: { type: 'string', required: true },
    file: { type: 'string', required: true },
  },
  run(i: { launch: string; dir: string; file: string }, ctx) {
    const results = process.env.PLAYBLOCKS_RESULTS_DIR ?? join(ctx.cwd, RESULTS_DIR);
    const p = resolve(results, i.launch, i.dir, i.file);
    if (!isInside(results, p) || !/\.(png|jpe?g)$/i.test(p) || !existsSync(p))
      throw new PbError('E_NOT_FOUND', 'no such screenshot in the run records');
    const type = /\.png$/i.test(p) ? 'image/png' : 'image/jpeg';
    return { url: `data:${type};base64,${readFileSync(p).toString('base64')}` };
  },
});

/**
 * The flipbook block's data: a run's timeline, frame by frame,
 * with the marks (changes, what appeared, input) and the pointer, for the Workbench player.
 */
const runsFlip = defineOp({
  name: 'runs.flip',
  group: 'records',
  summary: "A run's timeline for the flipbook: its frames (step pictures), marks and the pointer's path",
  tags: SPEC_READ,
  params: {
    launch: { type: 'string', required: true },
    dir: { type: 'string', required: true },
  },
  run(i: { launch: string; dir: string }, ctx) {
    const results = process.env.PLAYBLOCKS_RESULTS_DIR ?? join(ctx.cwd, RESULTS_DIR);
    const p = resolve(results, i.launch, i.dir, 'flip.json');
    if (!isInside(results, p) || !existsSync(p))
      throw new PbError('E_NOT_FOUND', 'no pictures were kept for this run', {
        possibleCause:
          'this may be because step pictures are on by default; a run with visual.keepPictures off keeps none',
      });
    return JSON.parse(readFileSync(p, 'utf8'));
  },
});

// ---------- the launch block ----------
// It replaces the personal preferences file (.playblocks/prefs.json): the person's own choices are
// the launch block's Workbench layer, kept while the Workbench runs and never saved to a file.

const launchShow = defineOp({
  name: 'launch.show',
  group: 'running',
  summary:
    "The launch block: each setting's value for the next Workbench run with the layer it comes from (master, environment, Workbench) and every layer underneath, plus your own choices for Workbench runs (projects, headed, base URL, workers)",
  tags: SPEC_READ,
  params: {},
  run(_i: Record<string, never>, ctx) {
    const own = workbenchLaunch(ctx.cwd);
    const env = { ...process.env, ...(own.settings ? { [LAUNCH_ENV]: JSON.stringify(own.settings) } : {}) };
    const keep = process.env[LAUNCH_ENV];
    // The rows read the environment as a run would see it.
    process.env[LAUNCH_ENV] = env[LAUNCH_ENV] ?? '';
    try {
      return { rows: launchRows(ctx.cwd), own };
    } finally {
      if (keep === undefined) delete process.env[LAUNCH_ENV];
      else process.env[LAUNCH_ENV] = keep;
    }
  },
});

const launchSet = defineOp({
  name: 'launch.set',
  group: 'running',
  summary:
    "Change your own choices for Workbench runs (the launch block's Workbench layer, never saved to a file): projects, headed, base URL, workers, and settings such as the pace between steps (stepPause)",
  example: 'npx playblocks launch.set --headed --baseUrl http://localhost:3000',
  tags: SPEC_WRITE,
  params: {
    projects: { type: 'strings', desc: 'Playwright projects to run (empty: as the config says)' },
    headed: { type: 'boolean' },
    baseUrl: { type: 'string', desc: "your own base URL (empty: the config's)" },
    workers: { type: 'number' },
    settings: { type: 'json', desc: 'PlayBlocks settings for Workbench runs, e.g. {"stepPause": 300}' },
  },
  run(i: WorkbenchLaunch, ctx) {
    const next = { ...workbenchLaunch(ctx.cwd), ...i };
    if (next.settings) checkSettings(next.settings, 'your Workbench choices');
    return setWorkbenchLaunch(ctx.cwd, next);
  },
});

// ---------- field suggestions: schema, then past runs ----------

/** Every path in a value, with a short sample (lists by their first item). */
function pathsOf(v: unknown, at = '', out: { path: string; sample: string }[] = [], depth = 0): typeof out {
  if (depth > 5 || out.length > 200) return out;
  if (Array.isArray(v)) {
    if (at) out.push({ path: at, sample: `${v.length} item${v.length === 1 ? '' : 's'}` });
    if (v.length) pathsOf(v[0], `${at}[0]`, out, depth + 1);
    return out;
  }
  if (v && typeof v === 'object') {
    for (const [k, x] of Object.entries(v)) pathsOf(x, at ? `${at}.${k}` : k, out, depth + 1);
    return out;
  }
  if (at) out.push({ path: at, sample: JSON.stringify(v)?.slice(0, 60) ?? 'nothing' });
  return out;
}

export const fieldsSuggest = defineOp({
  name: 'fields.suggest',
  group: 'data',
  summary:
    'The fields of a named step, to reach into its pill: the base fields every step has, what its action returns (the schema), and fields seen in past runs with a sample value (records are only read)',
  tags: SPEC_READ,
  params: {
    name: { type: 'string', required: true, pos: 0, desc: "the step's name" },
    file: { type: 'string', desc: 'the spec it is in (to find its action)' },
  },
  run(i: { name: string; file?: string }, ctx) {
    const fields: { path: string; label: string; help?: string; sample?: string; from: 'schema' | 'run' }[] =
      RECORD_BASE.map((r) => ({ path: r.field, label: r.label, help: r.help, from: 'schema' as const }));
    // The action: the named step's sentence in the spec, read by the grammar.
    let result: { shape: string; fields?: string[] } | undefined;
    let known = false;
    if (i.file) {
      try {
        const text = readFileSync(safePath(ctx.cwd, i.file), 'utf8');
        const re = new RegExp(
          String.raw`pb\(\s*(['"\`])((?:\\.|(?!\1).)*)\1\s*,\s*\{[^}]*name:\s*(['"\`])${i.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\3`,
        );
        const m = re.exec(text);
        if (m) {
          known = true;
          const plan = parseSentence(m[2].replace(/\\(['"`\\])/g, '$1'));
          const last = plan.actions.at(-1);
          // What the last line's verb says its step gives back (the word's own line).
          result = verbRead(last?.word, ctx.cwd)?.gives;
          for (const f of result?.fields ?? [])
            fields.push({ path: `$RETURN.${f}`, label: `result ${f}`, help: result!.shape, from: 'schema' });
        }
      } catch {}
    }
    // Past runs: the latest record of this name, newest launch first.
    const results = process.env.PLAYBLOCKS_RESULTS_DIR ?? join(ctx.cwd, RESULTS_DIR);
    if (existsSync(results)) {
      const launches = readdirSync(results)
        .filter((d) => !d.startsWith('.'))
        .sort()
        .reverse();
      search: for (const l of launches.slice(0, 20)) {
        const dir = join(results, l);
        if (!statSync(dir).isDirectory()) continue;
        for (const d of readdirSync(dir)) {
          const f = join(dir, d, 'record.json');
          if (!existsSync(f)) continue;
          let r: RunRecord;
          try {
            r = JSON.parse(readFileSync(f, 'utf8')) as RunRecord;
          } catch {
            continue;
          }
          const ev = (
            r.events as { type: string; name?: string; record?: Record<string, unknown> }[]
          ).findLast((e) => e.type === 'step-record' && e.name === i.name);
          if (!ev?.record) continue;
          known = true;
          const have = new Set(fields.map((x) => x.path));
          for (const p of pathsOf(ev.record)) {
            const known = fields.find((x) => x.path === p.path);
            if (known) known.sample ??= p.sample;
            else if (!have.has(p.path))
              fields.push({
                path: p.path,
                label: p.path.replace(/^\$RETURN/, 'result'),
                sample: p.sample,
                from: 'run',
              });
          }
          break search;
        }
      }
    }
    return {
      name: i.name,
      known,
      ...(result ? { result: result.shape } : {}),
      errorKinds: ERROR_KINDS,
      fields,
    };
  },
});

// ---------- reserved objects ----------

const reservedList = defineOp({
  name: 'reserved.list',
  group: 'data',
  summary:
    "The reserved objects: PlayBlocks' own ($INITIATOR, $BROWSERS, $BROWSER, $APPS, $APP) and the project's (defineConstant, defineLive), found by reading its code without running it",
  tags: SPEC_READ,
  params: {},
  run(_i: Record<string, never>, ctx) {
    const out: {
      name: string;
      kind: string;
      builtIn: boolean;
      file?: string;
      example?: string;
      help?: string;
    }[] = [...builtInReserved()];
    const seen = new Set(out.map((r) => r.name));
    const walk = (dir: string, depth: number) => {
      if (depth > 6) return;
      for (const n of readdirSync(dir)) {
        if (n.startsWith('.') || ['node_modules', 'dist', 'test-results', RESULTS_DIR, 'frozen'].includes(n))
          continue;
        const p = join(dir, n);
        if (statSync(p).isDirectory()) walk(p, depth + 1);
        else if (/\.[cm]?[jt]s$/.test(n) && !n.endsWith('.d.ts')) {
          const text = readFileSync(p, 'utf8');
          for (const m of text.matchAll(/define(Constant|Live)\(\s*['"`]([A-Z][A-Z0-9_]*)['"`]/g)) {
            if (seen.has(m[2])) continue;
            seen.add(m[2]);
            out.push({
              name: m[2],
              kind: m[1] === 'Constant' ? 'constant' : 'live',
              builtIn: false,
              file: relative(ctx.cwd, p).replaceAll(sep, '/'),
              help:
                m[1] === 'Constant'
                  ? 'A constant of the project: worked out once, then fixed.'
                  : 'A live value of the project: worked out again when read.',
            });
          }
        }
      }
    };
    walk(ctx.cwd, 0);
    return out;
  },
});

// ---------- picture mode: the frozen page of each step ----------

/** frozen/<spec without its extension>/ for a spec file in the project. */
function specFrozenDir(cwd: string, file: string): string {
  const p = safePath(cwd, file);
  return join(
    frozenDir(cwd),
    relative(cwd, p)
      .replaceAll(sep, '/')
      .replace(/\.[cm]?[jt]s$/, ''),
  );
}

const frozenSteps = defineOp({
  name: 'frozen.steps',
  group: 'snapshots',
  summary:
    'The frozen page of each page step of each test in a spec, as the last run saved them (picture mode)',
  tags: SPEC_READ,
  params: { file: { type: 'string', required: true, pos: 0 } },
  run(i: { file: string }, ctx) {
    const dir = specFrozenDir(ctx.cwd, i.file);
    if (!existsSync(dir)) return { tests: [] };
    const tests: { test: string; title: string; path: string[]; steps: StepIndex['steps'] }[] = [];
    for (const d of readdirSync(dir).sort()) {
      const f = join(dir, d, 'index.json');
      if (!existsSync(f)) continue;
      try {
        const idx = JSON.parse(readFileSync(f, 'utf8')) as StepIndex;
        tests.push({ test: d, title: idx.title ?? d, path: idx.path ?? [idx.title ?? d], steps: idx.steps });
      } catch {}
    }
    return { tests };
  },
});

/** A run's attached frozen page (gzip JSON), checked to be inside the run records. */
function runFrozenFile(cwd: string, launch: string, dir: string, file: string): string {
  const results = process.env.PLAYBLOCKS_RESULTS_DIR ?? join(cwd, RESULTS_DIR);
  const p = resolve(results, launch, dir, file);
  if (!isInside(results, p) || !existsSync(p))
    throw new PbError('E_NOT_FOUND', 'no such page in the run records');
  return p;
}

const frozenPage = defineOp({
  name: 'frozen.page',
  group: 'snapshots',
  summary:
    "One frozen page as HTML with its pictures and styles inlined: a test's saved step (file, test, n), a run's copy (launch, dir, attachment), or a named check (check)",
  tags: SPEC_READ,
  params: {
    file: { type: 'string', desc: 'the spec file (with test and n)' },
    test: { type: 'string', desc: "the test's folder, from frozen.steps" },
    n: { type: 'number', desc: 'the step number' },
    launch: { type: 'string', desc: 'a run (with dir and attachment)' },
    dir: { type: 'string' },
    attachment: { type: 'string', desc: "the attachment's file, from runs.log" },
    check: { type: 'string', desc: 'the name of a frozen-page check' },
  },
  run(
    i: {
      file?: string;
      test?: string;
      n?: number;
      launch?: string;
      dir?: string;
      attachment?: string;
      check?: string;
    },
    ctx,
  ) {
    let p: string;
    if (i.check !== undefined) p = checkFile(i.check, ctx.cwd);
    else if (i.launch && i.dir && i.attachment) p = runFrozenFile(ctx.cwd, i.launch, i.dir, i.attachment);
    else if (i.file && i.test && i.n !== undefined) {
      const base = specFrozenDir(ctx.cwd, i.file);
      p = join(base, i.test, `${String(i.n).padStart(3, '0')}.page.gz`);
      if (!isInside(base, p)) throw new PbError('E_INPUT', 'no such test');
    } else throw new PbError('E_INPUT', 'give file, test and n; or launch, dir and attachment; or check');
    if (!existsSync(p)) throw new PbError('E_NOT_FOUND', 'no frozen page there yet: run the test first');
    const f = readFrozen(p);
    return { html: frozenHtmlInline(f, ctx.cwd), title: f.title, url: f.url, items: f.items, hash: f.hash };
  },
});

const frozenAccept = defineOp({
  name: 'frozen.accept',
  group: 'snapshots',
  summary: "Accept the page a run saw as the check's new saved page (after a frozen-page check failed)",
  tags: SPEC_WRITE,
  params: {
    check: { type: 'string', required: true },
    launch: { type: 'string', required: true },
    dir: { type: 'string', required: true },
    attachment: { type: 'string', required: true },
  },
  run(i: { check: string; launch: string; dir: string; attachment: string }, ctx) {
    const f = readFrozen(runFrozenFile(ctx.cwd, i.launch, i.dir, i.attachment));
    const to = checkFile(i.check, ctx.cwd);
    writeFrozen(to, f);
    return { saved: relative(ctx.cwd, to).replaceAll(sep, '/') };
  },
});

interface MapNode {
  id: string;
  label: string;
  kind: 'test' | 'flow' | 'target';
  file?: string;
}

/** The project as a graph: tests and flows, and which flows each one runs. */
function flowMap(cwd: string): { nodes: MapNode[]; edges: { from: string; to: string; how: string }[] } {
  const nodes = new Map<string, MapNode>();
  const edges: { from: string; to: string; how: string }[] = [];
  const files: string[] = [];
  const walkDir = (dir: string, depth: number) => {
    if (depth > 8) return;
    for (const n of readdirSync(dir)) {
      if (
        n === 'node_modules' ||
        n.startsWith('.') ||
        n === 'playblocks-results' ||
        n === 'dist' ||
        n === 'test-results'
      )
        continue;
      const p = join(dir, n);
      if (statSync(p).isDirectory()) walkDir(p, depth + 1);
      else if (/\.[cm]?[jt]s$/.test(n) && !n.endsWith('.d.ts') && n !== 'playwright.config.ts') files.push(p);
    }
  };
  walkDir(cwd, 0);
  const byVar = new Map<string, string>();
  const models = files.map((f) => {
    const text = readFileSync(f, 'utf8');
    let model: SpecModel | undefined;
    try {
      model = parseSpec(text, { flows: projectFlows(cwd, f) });
    } catch {
      model = undefined;
    }
    return { f, model };
  });
  // Flows first, so calls by variable name map to the flow's own name.
  const eachBlock = (bs: SpecModel['blocks'], fn: (b: SpecModel['blocks'][number]) => void) => {
    for (const b of bs) {
      // Parked blocks never run: they are not part of the map.
      if (b.kind === 'parked') continue;
      fn(b);
      for (const list of stepLists(b)) eachBlock(list, fn);
    }
  };
  for (const { f, model } of models)
    if (model)
      eachBlock(model.blocks, (b) => {
        if (b.kind !== 'flow') return;
        byVar.set(b.name, b.title);
        nodes.set(`c:${b.title}`, {
          id: `c:${b.title}`,
          label: b.title,
          kind: 'flow',
          file: relative(cwd, f).replaceAll(sep, '/'),
        });
      });
  const linkFrom = (from: string, body: SpecModel['blocks']) =>
    eachBlock(body, (b) => {
      if (b.kind === 'call') {
        const title = byVar.get(b.name) ?? b.name;
        if (!nodes.has(`c:${title}`))
          nodes.set(`c:${title}`, { id: `c:${title}`, label: title, kind: 'flow' });
        edges.push({ from, to: `c:${title}`, how: 'calls' });
      } else if (b.kind === 'step') {
        let plan: ReturnType<typeof parseSentence> | undefined;
        try {
          plan = parseSentence(b.sentence);
        } catch {
          return;
        }
        for (const a of plan.actions) {
          if (a.verb !== 'run' || a.value === undefined) continue;
          const dynamic = a.value.includes('{{');
          const id = dynamic ? `t:${a.value}` : `c:${a.value}`;
          if (!nodes.has(id)) nodes.set(id, { id, label: a.value, kind: dynamic ? 'target' : 'flow' });
          edges.push({ from, to: id, how: dynamic ? 'runs (picked at run time)' : 'runs' });
        }
      }
    });
  for (const { f, model } of models) {
    if (!model) continue;
    eachBlock(model.blocks, (b) => {
      if (b.kind === 'test') {
        const id = `test:${relative(cwd, f).replaceAll(sep, '/')}:${b.title}`;
        nodes.set(id, { id, label: b.title, kind: 'test', file: relative(cwd, f).replaceAll(sep, '/') });
        linkFrom(id, b.body);
      } else if (b.kind === 'flow') linkFrom(`c:${b.title}`, b.body);
    });
  }
  return { nodes: [...nodes.values()], edges };
}

const flowsMap = defineOp({
  name: 'flows.map',
  group: 'data',
  summary: 'The project as a graph of tests, flows and run steps, with a Mermaid version for docs',
  tags: SPEC_READ,
  params: { mermaid: { type: 'boolean', desc: 'Mermaid text only' } },
  async run(i: { mermaid?: boolean }, ctx) {
    await loadActorFiles(ctx.cwd);
    await loadSelectorFiles(ctx.cwd);
    const g = flowMap(ctx.cwd);
    const ids = new Map(g.nodes.map((n, k) => [n.id, `n${k}`]));
    const q = (s: string) => s.replace(/"/g, "'");
    const mermaid = [
      'flowchart LR',
      ...g.nodes.map((n) =>
        n.kind === 'test'
          ? `  ${ids.get(n.id)}["${q(n.label)}"]`
          : n.kind === 'target'
            ? `  ${ids.get(n.id)}{{"${q(n.label)}"}}`
            : `  ${ids.get(n.id)}(["${q(n.label)}"])`,
      ),
      ...g.edges.map(
        (e) =>
          `  ${ids.get(e.from)} -->${e.how.startsWith('runs (') ? '|at run time|' : ''} ${ids.get(e.to)}`,
      ),
    ].join('\n');
    return i.mermaid ? mermaid : { ...g, mermaid };
  },
});

/**
 * Flows that run as tests: write the spec file that imports every flows
 * file and calls flowTests(). It lives in tests/ when the project has that folder, else at the root.
 */
const flowsTests = defineOp({
  name: 'flows.tests',
  group: 'data',
  summary: 'Write the spec file that runs flows marked `test: true` as top-level tests (tests/flows.spec.ts)',
  tags: SPEC_WRITE,
  params: {},
  run(_i: Record<string, never>, ctx) {
    const dir = existsSync(join(ctx.cwd, 'tests')) ? 'tests' : '.';
    const file = join(ctx.cwd, dir, 'flows.spec.ts');
    const text = flowTestsFile(ctx.cwd, dir);
    const same = existsSync(file) && readFileSync(file, 'utf8') === text;
    if (!same) writeFileSync(file, text);
    return { file: relativePosix(ctx.cwd, file), changed: !same };
  },
});

/** The fixed values in some steps, each with a suggested input name ("Make into…"). */
const makeValues = defineOp({
  name: 'make.values',
  group: 'data',
  summary: 'The fixed values some steps type or pick, each with a suggested input name',
  tags: SPEC_READ,
  params: { sentences: { type: 'strings', required: true, pos: 0 } },
  run: (i: { sentences: string[] }) => stepValues(i.sentences),
});

/** Make steps into a flow or a test, or a seen request into a service call. */
const makeInto = defineOp({
  name: 'make.into',
  group: 'data',
  summary:
    'Make steps into a flow (values become inputs with defaults) or a test (values become a table), or a request into a service call',
  tags: SPEC_WRITE,
  params: {
    kind: { type: 'string', required: true, pos: 0, desc: 'flow, test or call' },
    name: { type: 'string', required: true, pos: 1 },
    sentences: { type: 'strings', desc: 'the steps (flow, test)' },
    inputs: { type: 'json', desc: 'the values that become inputs: [{ step, phrase, value, name }]' },
    request: { type: 'json', desc: 'the request (call): { method, url, headers, body }' },
  },
  run(
    i: { kind: string; name: string; sentences?: string[]; inputs?: StepValue[]; request?: SeenRequest },
    ctx,
  ) {
    if (i.kind === 'flow') return makeFlow(ctx.cwd, i.name, i.sentences ?? [], i.inputs ?? []);
    if (i.kind === 'test') return makeTest(ctx.cwd, i.name, i.sentences ?? [], i.inputs ?? []);
    if (i.kind === 'call') {
      if (!i.request) throw new PbError('E_INPUT', 'a service call is made from a request: give request');
      return makeCall(ctx.cwd, i.name, i.request);
    }
    throw new PbError('E_INPUT', `"${i.kind}" is not flow, test or call`);
  },
});

/** The fetch and XHR requests the latest run saw (from its watch rows), newest run first. */
const makeRequests = defineOp({
  name: 'make.requests',
  group: 'data',
  summary: "The fetch and XHR requests the latest run saw, from its tests' watch rows",
  tags: SPEC_READ,
  params: {},
  run(_i: Record<string, never>, ctx) {
    const root = join(ctx.cwd, RESULTS_DIR);
    if (!existsSync(root)) return [];
    const launches = readdirSync(root)
      .filter((d) => !d.startsWith('.') && statSync(join(root, d)).isDirectory())
      .sort((a, b) => statSync(join(root, b)).mtimeMs - statSync(join(root, a)).mtimeMs);
    const out: (SeenRequest & { test: string })[] = [];
    const walk = (d: string, test: string, depth: number) => {
      if (depth > 4) return;
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) walk(p, depth ? test : n, depth + 1);
        else if (/watch.*\.ndjson$/.test(n))
          for (const line of readFileSync(p, 'utf8').split('\n')) {
            try {
              const r = JSON.parse(line);
              if (r.kind === 'net' && r.sub === 'request' && r.headers)
                out.push({ method: r.method, url: r.url, headers: r.headers, body: r.body, test });
            } catch {}
          }
      }
    };
    if (launches[0]) walk(join(root, launches[0]), '', 0);
    return out;
  },
});

/** Where a Workbench run is paused at a breakpoint, or null. */
const pauseState = defineOp({
  name: 'pause.state',
  group: 'collab',
  summary: 'Where the running test is paused at a breakpoint, or null',
  tags: SPEC_READ,
  params: {},
  run(_i: Record<string, never>, ctx) {
    const f = join(ctx.cwd, '.playblocks', 'paused.json');
    if (!existsSync(f)) return null;
    try {
      return JSON.parse(readFileSync(f, 'utf8'));
    } catch {
      return null;
    }
  },
});

/**
 * Pause or stop a running Workbench test between steps, no breakpoint needed (pause and stop act on
 * the whole run). Pause stops before the next
 * step as a breakpoint does (pause.resume goes on); stop ends the test before its next step.
 */
const pauseRequest = defineOp({
  name: 'pause.request',
  group: 'collab',
  summary: 'Pause (before the next step, as a breakpoint does) or stop a running Workbench test from outside',
  tags: SPEC_WRITE,
  params: {
    action: { type: 'string', required: true, pos: 0, enum: ['pause', 'stop'], desc: 'pause or stop' },
  },
  run(i: { action: 'pause' | 'stop' }, ctx) {
    mkdirSync(join(ctx.cwd, '.playblocks'), { recursive: true });
    writeFileSync(join(ctx.cwd, '.playblocks', 'pause-request.json'), JSON.stringify({ action: i.action }));
    return { asked: i.action };
  },
});

/** The execution trail of a Workbench run: the step running now and the two before it. */
const runTrail = defineOp({
  name: 'trail.state',
  group: 'collab',
  summary:
    'The step a Workbench run is on now and the two before it (the execution trail), and whether it is paused',
  tags: SPEC_READ,
  params: {},
  run(_i: Record<string, never>, ctx) {
    const read = (f: string) => {
      try {
        return JSON.parse(readFileSync(join(ctx.cwd, '.playblocks', f), 'utf8'));
      } catch {
        return undefined;
      }
    };
    const t = read('trail.json') as
      | { file?: string; trail?: { sentence: string; test?: string }[] }
      | undefined;
    const paused = read('paused.json') as { sentence?: string } | undefined;
    return { trail: t?.trail ?? [], ...(t?.file ? { file: t.file } : {}), paused: paused?.sentence ?? null };
  },
});

/** Go on from a breakpoint: continue, step (stop at the next step) or stop the test. */
export const pauseResume = defineOp({
  name: 'pause.resume',
  group: 'collab',
  summary: 'Go on from a breakpoint: continue, step (to the next step), or stop the test',
  tags: SPEC_WRITE,
  params: {
    action: { type: 'string', required: true, pos: 0, desc: 'continue, step or stop' },
    edits: {
      type: 'json',
      desc: 'values changed while paused, saved into the current step before it goes on: [{"key": "total", "value": 12}]',
    },
  },
  run(i: { action: string; edits?: { key: string; value: unknown }[] }, ctx) {
    if (!['continue', 'step', 'stop'].includes(i.action))
      throw new PbError('E_INPUT', `"${i.action}" is not continue, step or stop`);
    mkdirSync(join(ctx.cwd, '.playblocks'), { recursive: true });
    writeFileSync(
      join(ctx.cwd, '.playblocks', 'resume.json'),
      JSON.stringify({ action: i.action, ...(i.edits?.length ? { edits: i.edits } : {}) }),
    );
    return { action: i.action, edits: i.edits?.length ?? 0 };
  },
});

/**
 * Memory while paused, for agents: small reads of named keys,
 * masked, never a full dump. Without keys: the names and ids only.
 */
export const pauseValues = defineOp({
  name: 'pause.values',
  group: 'collab',
  summary:
    "While a test is paused: the value maps' names (and ids); with keys, those values (masked ones stay masked). Change them with pause.resume --edits",
  tags: SPEC_READ,
  params: { keys: { type: 'strings', pos: 0, desc: 'the names to read' } },
  run(i: { keys?: string[] }, ctx) {
    const f = join(ctx.cwd, '.playblocks', 'paused.json');
    if (!existsSync(f)) throw new PbError('E_STATE', 'no test is paused');
    const p = JSON.parse(readFileSync(f, 'utf8')) as {
      values?: {
        test: { key: string; id: string; value: unknown; attrs: string[] }[];
        run: { key: string; id: string; value: unknown; attrs: string[] }[];
      };
    };
    const maps = p.values ?? { test: [], run: [] };
    const pick = (l: { key: string; id: string; value: unknown; attrs: string[] }[]) =>
      i.keys?.length
        ? l
            .filter((e) => i.keys!.includes(e.key))
            .map((e) => ({ key: e.key, id: e.id, value: e.value, attrs: e.attrs }))
        : l.map((e) => ({ key: e.key, id: e.id, attrs: e.attrs }));
    return { test: pick(maps.test), run: pick(maps.run) };
  },
});

const specEmit = defineOp({
  name: 'spec.emit',
  group: 'sentences',
  summary: 'Turn blocks into spec text without saving',
  tags: SPEC_READ,
  params: { model: { type: 'json', required: true } },
  run: (i: { model: SpecModel }) => {
    writeEditedSteps(i.model);
    return { text: emitSpec(i.model) };
  },
});

const specParse = defineOp({
  name: 'spec.parse',
  group: 'sentences',
  summary: 'Turn spec text into blocks',
  tags: SPEC_READ,
  params: {
    text: { type: 'string', required: true },
    flows: { type: 'strings', desc: 'names of flows defined elsewhere' },
  },
  run: (i: { text: string; flows?: string[] }) => parseSpec(i.text, { flows: i.flows }),
});

async function sessionWithOverlay(
  ctx: OpContext,
  id?: string,
  opts: { desktop?: boolean } = {},
): Promise<{ s: Session; c: Collab; m: SessionManager }> {
  const m = sessionsOf(ctx);
  const c = collabOf(ctx);
  const s = m.get(id);
  // Placements, walkthroughs, pointing, demonstrations and recording draw in the page. A desktop
  // session draws placements in its overlay window when it guides that way; otherwise the
  // chat window guides the person there.
  if (!s.page) {
    if (opts.desktop && s.kind === 'desktop' && c.desktopMode(s) === 'overlay' && s.driver.overlay)
      return { s, c, m };
    throw new PbError(
      'E_UNSUPPORTED',
      `session ${s.id} is a desktop session: ${opts.desktop ? 'it guides through the chat window' : 'this works in browser pages only'}`,
      {
        possibleCause: opts.desktop
          ? 'the session may guide through the chat window (the default); guide.mode --mode overlay draws over the app instead'
          : 'the session may be on the desktop, where the chat (chat.send, ask) guides the person instead',
      },
    );
  }
  await c.attach(s);
  return { s, c, m };
}

const overlayInject = defineOp({
  name: 'overlay.inject',
  group: 'page',
  summary: 'Inject the in-page editor overlay (chat, steps, pointing, recording) into the session page',
  tags: { ...SPEC_WRITE, input: ['control'] },
  host: 'session',
  params: { ...sessionParam, open: { type: 'boolean', desc: 'open the panel' } },
  async run(i: { session?: string; open?: boolean }, ctx) {
    const { s, c } = await sessionWithOverlay(ctx, i.session);
    if (i.open) await c.toPage(s, { type: 'open' });
    return { session: s.id, overlay: true };
  },
});

const chatSend = defineOp({
  name: 'chat.send',
  group: 'collab',
  summary: 'Send the person a chat message (in the page, or the Workbench chat window)',
  tags: COLLAB,
  host: 'session',
  params: {
    text: { type: 'string', required: true, pos: 0 },
    file: { type: 'string', desc: 'attach a file for the person' },
    anchor: {
      type: 'string',
      desc: 'what it is about: a wb: target (wb:block:…, wb:file:…) or an element on the page; the message gets a Show that points at it',
    },
    ...sessionParam,
  },
  async run(i: { text: string; file?: string; anchor?: string; session?: string }, ctx) {
    const c = collabOf(ctx);
    const m = sessionsOf(ctx);
    if (m.sessions.size) {
      const s = m.get(i.session);
      if (s.page) await c.attach(s);
    }
    // A generated page may only attach files from the project; agents may attach any file.
    const file = i.file
      ? ctx.services.page
        ? safePath(ctx.cwd, i.file)
        : resolve(ctx.cwd, i.file)
      : undefined;
    const msg = await c.say('agent', i.text, file, i.anchor);
    return { id: msg.id, ...(i.anchor ? { anchor: i.anchor } : {}) };
  },
});

const chatOpen = defineOp({
  name: 'chat.open',
  group: 'collab',
  summary:
    'Open the chat in its own app window (for desktop work and pages that should stay untouched); it can float on top of other windows',
  tags: COLLAB,
  host: 'session',
  params: { window: { type: 'string', enum: ['app', 'tab', 'none'], default: 'app' } },
  async run(i: { window: 'app' | 'tab' | 'none' }, ctx) {
    collabOf(ctx);
    const h = ctx.services.hostInfo as { port: number; token: string } | undefined;
    if (!h?.port) throw new PbError('E_STATE', 'the chat window is served by the Workbench');
    const url = `http://127.0.0.1:${h.port}/chat?t=${h.token}`;
    const opened = i.window === 'none' ? 'none' : await openWindow(url, ctx.cwd, i.window);
    // Windows keeps a window opened by a background process from taking the front; say so.
    return process.platform === 'win32' && opened !== 'none'
      ? {
          url,
          opened,
          note: 'Windows may open it behind other windows: look for "PlayBlocks chat" on the taskbar',
        }
      : { url, opened };
  },
});

const paletteList = defineOp({
  name: 'palette.list',
  group: 'window',
  summary: 'The elements picked into the palette: each as a step phrase, its role, name and attributes',
  tags: COLLAB_READ,
  host: 'session',
  params: {},
  run(_i: Record<string, never>, ctx) {
    return collabOf(ctx).palette;
  },
});

/** An element found in a snapshot, put on the palette (palette.add, and a pick on the page's mirror). */
async function paletteOf(s: Session, c: Collab, snap: Snapshot, node: SNode) {
  const sentence = describeAction(snap, node, 'click').sentence;
  // The live element, by its ref, as an action reaches it (no overlay needs to be open).
  const live = s.driver as {
    handle?: (ref: string) => Promise<import('@playwright/test').ElementHandle<Element>>;
  };
  const attrs: Record<string, string> = live.handle
    ? await live
        .handle(node.ref)
        .then((h) =>
          h.evaluate((el) => {
            const out: Record<string, string> = {};
            for (const a of Array.from(el.attributes)) out[a.name] = a.value.slice(0, 200);
            const v = (el as HTMLInputElement).value;
            if (typeof v === 'string') out.value = v.slice(0, 200);
            out.text = (el.textContent ?? '').trim().slice(0, 200);
            return out;
          }),
        )
        .catch(() => ({}))
    : {};
  return c.addToPalette({
    ...(sentence ? { phrase: sentence.replace(/^click /, '') } : {}),
    role: node.role,
    name: node.name ?? '',
    attrs,
    url: s.page?.url(),
  });
}

/**
 * The page in the Workbench (Page and Record): the session's page as its window shows it now, sent
 * when the screen changes (DevTools' screencast, from outside), and what the person does on that
 * picture passed to the page itself (the real page, in its own browser, headless or not). A pick
 * puts the element at that point on the palette.
 */
const wbMirror = defineOp({
  name: 'wb.mirror',
  group: 'window',
  summary:
    "The session page mirrored in the Workbench: frame (its picture when the screen changes), the person's click, dblclick, move, wheel, key or type passed to it, or pick (the element there onto the palette)",
  tags: COLLAB,
  host: 'session',
  params: {
    action: {
      type: 'string',
      required: true,
      pos: 0,
      enum: ['frame', 'click', 'dblclick', 'move', 'wheel', 'key', 'type', 'pick', 'front'],
    },
    x: { type: 'number' },
    y: { type: 'number' },
    button: { type: 'string', enum: ['left', 'right', 'middle'] },
    dx: { type: 'number' },
    dy: { type: 'number' },
    key: { type: 'string', desc: 'a key as Playwright names it: Enter, Backspace, Control+a' },
    text: { type: 'string' },
    after: {
      type: 'number',
      desc: 'frame: the seq of the picture you hold (0 for the first); the reply waits for a newer one',
    },
    ...sessionParam,
  },
  async run(
    i: {
      action: string;
      after?: number;
      x?: number;
      y?: number;
      button?: 'left' | 'right' | 'middle';
      dx?: number;
      dy?: number;
      key?: string;
      text?: string;
      session?: string;
    },
    ctx,
  ) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    const p = s.page;
    if (!p)
      throw new PbError('E_UNSUPPORTED', 'the mirror shows a web page: this session has none', {
        possibleCause: 'this may be because the session drives a desktop app',
      });
    const at = () => {
      if (typeof i.x !== 'number' || typeof i.y !== 'number')
        throw new PbError('E_INPUT', `${i.action} needs x and y (the point on the page)`);
      return { x: i.x, y: i.y };
    };
    switch (i.action) {
      case 'frame': {
        // Answered when the screen changes; with nothing new in a few seconds, the same seq again.
        const f = await raceSignal(livePicture(p, i.after ?? 0, 4000), ctx.signal);
        return f ? { ...f, url: p.url() } : { seq: i.after ?? 0, same: true };
      }
      case 'click':
      case 'dblclick': {
        const { x, y } = at();
        await p.mouse[i.action](x, y, { button: i.button ?? 'left' });
        return { done: i.action, x, y };
      }
      case 'move': {
        const { x, y } = at();
        await p.mouse.move(x, y);
        return { done: 'move' };
      }
      case 'wheel':
        await p.mouse.wheel(i.dx ?? 0, i.dy ?? 0);
        return { done: 'wheel' };
      case 'key':
        if (!i.key) throw new PbError('E_INPUT', 'key needs --key');
        await p.keyboard.press(i.key);
        return { done: 'key', key: i.key };
      case 'type':
        await p.keyboard.type(i.text ?? '');
        return { done: 'type' };
      case 'front':
        await p.bringToFront();
        return { done: 'front' };
      default: {
        // pick: the smallest element at the point that has a role or a name.
        const { x, y } = at();
        const snap = await m.snap(s);
        const inside = (n: SNode) =>
          !!n.box && x >= n.box.x && y >= n.box.y && x <= n.box.x + n.box.w && y <= n.box.y + n.box.h;
        const hits = snap.nodes
          .filter((n) => inside(n) && (n.role || n.name))
          .sort((a, b) => a.box!.w * a.box!.h - b.box!.w * b.box!.h);
        if (!hits.length) throw new PbError('E_NOT_FOUND', `nothing to pick at ${x}, ${y}`);
        return paletteOf(s, collabOf(ctx), snap, hits[0]!);
      }
    }
  },
});

const paletteAdd = defineOp({
  name: 'palette.add',
  group: 'window',
  summary: 'Add an element to the palette (the person sees it in the chat panel)',
  tags: COLLAB,
  host: 'session',
  params: { target: { type: 'string', required: true, pos: 0 }, ...sessionParam },
  async run(i: { target: string; session?: string }, ctx) {
    const { s, c, m } = await sessionWithOverlay(ctx, i.session);
    const { snap, node } = await locate(m, s, i.target, ctx.mode);
    return paletteOf(s, c, snap, node);
  },
});

const paletteClear = defineOp({
  name: 'palette.clear',
  group: 'window',
  summary: 'Remove one element from the palette, or all of them',
  tags: COLLAB,
  host: 'session',
  params: { id: { type: 'string', pos: 0 } },
  async run(i: { id?: string }, ctx) {
    await collabOf(ctx).removeFromPalette(i.id);
    return { palette: collabOf(ctx).palette.length };
  },
});

// ---- the Workbench as a GUI the agent drives while it talks with the person ----
// Each op asks the open Workbench window to change what it shows and waits until it has; the
// person sees every change. wb.report and wb.done are how the window answers.

const wbOpen = defineOp({
  name: 'wb.open',
  group: 'window',
  summary:
    'Open a spec (or flow) in the Workbench window, as blocks; or a definition by its pointer (defs:project/Pega/type/Dropdown opens it in Blockly, as a click on its row does)',
  example: 'npx playblocks wb.open defs:project/type/Picker',
  tags: COLLAB,
  host: 'session',
  params: {
    file: { type: 'string', required: true, pos: 0 },
    test: {
      type: 'string',
      desc: 'the test to show (its title, its label "group › title", or #n); "setup" for what the file holds outside its tests. The work area holds one test at a time; default the first',
    },
  },
  run: (i: { file: string; test?: string }, ctx) =>
    collabOf(ctx).gui({ action: 'open', file: i.file, ...(i.test ? { test: i.test } : {}) }),
});

const wbView = defineOp({
  name: 'wb.view',
  group: 'window',
  summary:
    'Switch the Workbench view: blocks, code, or the log view (templates or resolved values) of a run (--run <launch id>, default the latest)',
  tags: COLLAB,
  host: 'session',
  params: {
    mode: { type: 'string', required: true, pos: 0, enum: ['blocks', 'code', 'log', 'log-templates'] },
    run: { type: 'string', desc: 'a launch id for the log view' },
  },
  run: (i: { mode: string; run?: string }, ctx) =>
    collabOf(ctx).gui({ action: 'view', mode: i.mode, ...(i.run ? { run: i.run } : {}) }),
});

const wbSelect = defineOp({
  name: 'wb.select',
  group: 'window',
  summary:
    'The shared block selection (W10): select a block (by its text, or the nth step: #3), scroll to it and make it flash; or several (--blocks), add to the selection, toggle, a range from the anchor, or clear it. The person sees it labelled "selected by agent"',
  tags: COLLAB,
  host: 'session',
  params: {
    block: { type: 'string', pos: 0, desc: 'a block: its text or #n' },
    blocks: { type: 'strings', desc: 'several blocks at once' },
    add: { type: 'boolean', desc: 'add to the selection instead of replacing it' },
    toggle: { type: 'boolean', desc: 'take each out if selected, else put it in' },
    range: { type: 'boolean', desc: 'every block from the anchor to this one, in file order' },
    clear: { type: 'boolean', desc: 'select nothing' },
    editor: {
      type: 'string',
      enum: ['canvas', 'definition'],
      desc: 'which Blockly editor (default the canvas)',
    },
  },
  run: (
    i: {
      block?: string;
      blocks?: string[];
      add?: boolean;
      toggle?: boolean;
      range?: boolean;
      clear?: boolean;
      editor?: string;
    },
    ctx,
  ) => {
    if (!i.block && !i.blocks?.length && !i.clear)
      throw new PbError('E_INPUT', 'wb.select needs a block, --blocks or --clear');
    return collabOf(ctx).gui({
      action: 'select',
      ...(i.block ? { block: i.block } : {}),
      ...(i.blocks ? { blocks: i.blocks } : {}),
      ...(i.add ? { add: true } : {}),
      ...(i.toggle ? { toggle: true } : {}),
      ...(i.range ? { range: true } : {}),
      ...(i.clear ? { clear: true } : {}),
      ...(i.editor ? { editor: i.editor } : {}),
    });
  },
});

const wbHighlight = defineOp({
  name: 'wb.highlight',
  group: 'window',
  summary:
    'Point at blocks without changing the selection: a dashed outline labelled "highlighted by agent" (W10); --clear takes it away',
  tags: COLLAB,
  host: 'session',
  params: {
    blocks: { type: 'strings', pos: 0, desc: 'the blocks: their text or #n' },
    clear: { type: 'boolean' },
    editor: { type: 'string', enum: ['canvas', 'definition'] },
  },
  run: (i: { blocks?: string[]; clear?: boolean; editor?: string }, ctx) =>
    collabOf(ctx).gui({
      action: 'highlight',
      blocks: i.blocks ?? [],
      ...(i.clear ? { clear: true } : {}),
      ...(i.editor ? { editor: i.editor } : {}),
    }),
});

const wbMenu = defineOp({
  name: 'wb.menu',
  group: 'window',
  summary:
    'Open a top-bar menu (file, view, run, settings, help) and keep it open to show it to the person, or close it (G1); wb.state reports the open menu',
  tags: COLLAB,
  host: 'session',
  params: {
    open: { type: 'string', pos: 0, enum: ['file', 'view', 'run', 'settings', 'help'] },
    close: { type: 'boolean' },
  },
  run: (i: { open?: string; close?: boolean }, ctx) => {
    if (!i.open && !i.close) throw new PbError('E_INPUT', 'wb.menu needs a menu to open or --close');
    return collabOf(ctx).gui({ action: 'menu', ...(i.close ? { close: true } : { open: i.open }) });
  },
});

const wbDialog = defineOp({
  name: 'wb.dialog',
  group: 'window',
  summary:
    'Close a dialog open in the Workbench window by its id, or every one (G4); wb.state lists the open dialogs',
  tags: COLLAB,
  host: 'session',
  params: { close: { type: 'string', required: true, pos: 0, desc: 'the dialog id, or all' } },
  run: (i: { close: string }, ctx) => collabOf(ctx).gui({ action: 'dialog', close: i.close }),
});

const wbAdd = defineOp({
  name: 'wb.add',
  group: 'window',
  summary:
    'Add a whole block to the open canvas by its kind (wb.blocks lists them): after the selected step, else at the end of the root block; a value goes in a free slot of the selected block',
  tags: COLLAB,
  host: 'session',
  params: {
    type: { type: 'string', required: true, pos: 0, desc: 'a block kind such as pb_line or sb_if' },
  },
  run(i: { type: string }, ctx) {
    const known = blockCatalog().blocks.map((b) => b.type);
    if (!known.includes(i.type))
      throw new PbError('E_INPUT', `no block kind ${i.type}`, { candidates: known });
    return collabOf(ctx).gui({ action: 'blocks', add: i.type });
  },
});

const wbDashboard = defineOp({
  name: 'wb.dashboard',
  group: 'window',
  summary:
    'Show the dashboard in the Workbench window, filtered (text, status, tag, entity, error, launch, run) or as the timeline',
  tags: COLLAB,
  host: 'session',
  params: {
    view: { type: 'string', enum: ['list', 'timeline'], default: 'list' },
    text: { type: 'string' },
    status: { type: 'string' },
    tag: { type: 'string' },
    entity: { type: 'string' },
    error: { type: 'string' },
    launch: { type: 'string' },
    run: { type: 'string' },
    close: { type: 'boolean', desc: 'close the dashboard panel' },
  },
  run: (i: Record<string, string | boolean | undefined>, ctx) => {
    const { close, ...filters } = i;
    const query = Object.fromEntries(
      Object.entries(filters).filter(
        ([k, v]) => v !== undefined && v !== '' && !(k === 'view' && v === 'list'),
      ),
    );
    return collabOf(ctx).gui(close ? { action: 'dashboard', close: true } : { action: 'dashboard', query });
  },
});

const wbQuery = defineOp({
  name: 'wb.query',
  group: 'window',
  summary: 'Open the query builder in the Workbench with a query, its counts checked on the session',
  tags: COLLAB,
  host: 'session',
  params: { q: { type: 'string', required: true, pos: 0 } },
  run: (i: { q: string }, ctx) => collabOf(ctx).gui({ action: 'query', q: i.q }),
});

// ---- the window's own arrangement (GUI plan W1 to W3): view-only, no side effect beyond the window ----

const wbLayout = defineOp({
  name: 'wb.layout',
  group: 'window',
  summary:
    'Read or arrange the Workbench window: panel sizes and collapse (explorer, inspector: the Profile panel on the right, chat), the Explorer mode, theme, density, and the Workbench preferences (most tabs open, the view a test opens in); --reset first restores the panels',
  example: 'npx playblocks wb.layout --mode flows --maxTabs 8',
  tags: COLLAB,
  host: 'session',
  params: {
    explorer: { type: 'json', desc: '{"size": 280, "collapsed": false}' },
    inspector: { type: 'json', desc: 'the Profile panel on the right: {"size": 340, "collapsed": true}' },
    chat: {
      type: 'json',
      desc: '{"size": 240, "collapsed": false}; W13: {"floating": true, "x": 40, "y": 60, "w": 360, "h": 320} moves it, {"anchor": "wb:block:#3"} keeps it beside a block, row or control, {"anchor": null} unpins, {"floating": false} docks',
    },
    mode: { type: 'string', enum: ['tests', 'flows', 'data', 'files'], desc: 'the Explorer mode' },
    maxTabs: { type: 'number', desc: 'most tabs open at once (a Workbench preference, 10 by default)' },
    firstView: {
      type: 'string',
      enum: ['text', 'blocks'],
      desc: 'the view a test opens in (a Workbench preference)',
    },
    theme: { type: 'string', enum: ['light', 'dark', 'system'] },
    density: { type: 'string', enum: ['comfortable', 'compact'] },
    reset: { type: 'boolean', desc: 'restore the default layout first' },
    follow: { type: 'boolean', desc: '"Follow the agent": open a collapsed panel the agent works in (G5)' },
  },
  run(
    i: {
      explorer?: Record<string, unknown>;
      inspector?: Record<string, unknown>;
      chat?: Record<string, unknown>;
      mode?: string;
      maxTabs?: number;
      firstView?: string;
      theme?: string;
      density?: string;
      reset?: boolean;
      follow?: boolean;
    },
    ctx,
  ) {
    const patch: Record<string, unknown> = {};
    for (const k of ['explorer', 'inspector', 'chat'] as const) if (i[k]) patch[k] = i[k];
    if (i.mode) patch.explorerMode = i.mode;
    if (i.maxTabs !== undefined) patch.maxTabs = i.maxTabs;
    if (i.firstView) patch.firstView = i.firstView;
    if (i.theme) patch.theme = i.theme;
    if (i.density) patch.density = i.density;
    return collabOf(ctx).gui({
      action: 'layout',
      ...(Object.keys(patch).length ? { patch } : {}),
      ...(i.reset ? { reset: true } : {}),
      ...(i.follow !== undefined ? { follow: i.follow } : {}),
    });
  },
});

const wbCommand = defineOp({
  name: 'wb.command',
  group: 'window',
  summary:
    'The Workbench command registry (every menu item, shortcut and palette entry, each with the op behind it); with a name, run that command in the window',
  tags: COLLAB,
  host: 'session',
  params: {
    command: { type: 'string', pos: 0, desc: 'a command id such as view.chat or settings.settings' },
  },
  run: (i: { command?: string }, ctx) =>
    collabOf(ctx).gui({ action: 'command', ...(i.command ? { command: i.command } : {}) }),
});

const wbExplorer = defineOp({
  name: 'wb.explorer',
  group: 'window',
  summary:
    "Drive the Explorer: pick its mode (tests, flows, data, files), filter it, expand or collapse a node, or reveal and select one by pointer (file:…, data:…; defs:… shows that profile, kind or entry in the Inspector's profile editor)",
  example: 'npx playblocks wb.explorer --reveal defs:project/Pega/type',
  tags: COLLAB,
  host: 'session',
  params: {
    mode: { type: 'string', enum: ['tests', 'flows', 'data', 'files'] },
    filter: { type: 'string', desc: 'text to narrow the tree' },
    expand: {
      type: 'string',
      desc: 'a pointer to open: data:users/admin, file:tests, defs:project/Pega/verb',
    },
    collapse: { type: 'string', desc: 'a pointer to close' },
    reveal: { type: 'string', desc: 'a pointer to show and select' },
    refresh: { type: 'boolean', desc: 'read the mode again from the project' },
  },
  run: (i: Record<string, string | boolean | undefined>, ctx) =>
    collabOf(ctx).gui({
      action: 'explorer',
      ...Object.fromEntries(Object.entries(i).filter(([, v]) => v !== undefined && v !== '')),
    }),
});

const wbSearch = defineOp({
  name: 'wb.search',
  group: 'window',
  summary:
    'Drive the search box: the query and the scopes it covers (tests, flows, data, definitions, files); returns the hits it shows',
  tags: COLLAB,
  host: 'session',
  params: {
    q: { type: 'string', pos: 0, desc: 'the text to find, any case; ">" lists commands, as typing it does' },
    scopes: { type: 'strings', desc: 'only these: tests,flows,data,definitions,files' },
    open: { type: 'number', desc: 'open the nth result (1-based)' },
    clear: { type: 'boolean', desc: 'empty the search box' },
  },
  run: (i: { q?: string; scopes?: string[]; open?: number; clear?: boolean }, ctx) =>
    collabOf(ctx).gui({
      action: 'search',
      ...(i.clear ? { clear: true } : {}),
      ...(i.q !== undefined ? { q: i.q } : {}),
      ...(i.scopes ? { scopes: i.scopes } : {}),
      ...(i.open ? { open: i.open } : {}),
    }),
});

const wbTab = defineOp({
  name: 'wb.tab',
  group: 'window',
  summary:
    'The canvas tabs: list them (file, dirty), switch to one, or close one; a tab with unsaved edits is never closed by an agent',
  tags: COLLAB,
  host: 'session',
  params: {
    select: { type: 'string', desc: 'a tab by its file or pointer' },
    close: { type: 'string', desc: 'a tab to close (refused when it has unsaved edits)' },
  },
  run: (i: { select?: string; close?: string }, ctx) =>
    collabOf(ctx).gui({
      action: 'tab',
      ...(i.select ? { select: i.select } : {}),
      ...(i.close ? { close: i.close } : {}),
    }),
});

const wbState = defineOp({
  name: 'wb.state',
  group: 'window',
  summary:
    'What the Workbench window shows now: the file, the view, the root block and the blocks parked beside it, the selected block and the shared selection (who selected each), the dashboard, the layout, the open tabs, the Explorer, the search box, the open menu and dialogs, and Follow the agent',
  example: 'npx playblocks wb.state --markable',
  tags: COLLAB_READ,
  host: 'session',
  params: {
    markable: {
      type: 'boolean',
      desc: 'also list the names wb.mark takes for what shows now (left out by default: about 2 KB on a large file)',
    },
  },
  run: (i: { markable?: boolean }, ctx) => {
    // The markable names only when asked (agent metrics F5: 2.2 KB of every wb.state on a large file).
    const st = collabOf(ctx).guiState as Record<string, unknown> | undefined;
    if (!st || i.markable || !('markable' in st)) return st;
    const { markable: _names, ...rest } = st;
    return rest;
  },
});

/** The style dictionary (src/workbench/site/styles.js), read by the server as the page reads it. */
function styleDictionary(): {
  pills: Record<string, { label: string; help: string }>;
  blocks: Record<string, { label: string; look: string; help: string }>;
} {
  // The page's own file, run in a sandbox of its own: one source for the page and the server.
  const text = readFileSync(join(import.meta.dirname, 'site', 'styles.js'), 'utf8');
  const box: { globalThis: { pbStyleDictionary?: ReturnType<typeof styleDictionary> } } = { globalThis: {} };
  runInNewContext(text, box);
  return box.globalThis.pbStyleDictionary!;
}

/** The block catalog (src/workbench/site/blockcatalog.js), read by the server as the page reads it. */
export function blockCatalog(): {
  groups: { id: string; name: string }[];
  blocks: { type: string; name: string; group: string; help: string }[];
} {
  const text = readFileSync(join(import.meta.dirname, 'site', 'blockcatalog.js'), 'utf8');
  const box: { globalThis: { pbBlockCatalog?: ReturnType<typeof blockCatalog> } } = { globalThis: {} };
  runInNewContext(text, box);
  return box.globalThis.pbBlockCatalog!;
}

const wbBlocks = defineOp({
  name: 'wb.blocks',
  group: 'window',
  summary:
    'The whole blocks the canvas offers, by group (steps, structure, flows and calls, control, values and data, code), each with its plain name and one line of help; a query narrows them',
  tags: COLLAB_READ,
  params: {
    q: {
      type: 'string',
      pos: 0,
      desc: 'words to narrow the list (a verb or another word of a step finds the block that holds it)',
    },
  },
  async run(i: { q?: string }, ctx) {
    const c = blockCatalog();
    const q = (i.q ?? '').toLowerCase().trim();
    const hit = (b: { type: string; name: string; help: string }) =>
      !q || `${b.name} ${b.type} ${b.help}`.toLowerCase().includes(q);
    const groups: {
      group: string;
      blocks: ({ type: string; name: string; help: string } & { why?: string })[];
    }[] = c.groups
      .map((g) => ({
        group: g.name,
        blocks: c.blocks.filter((b) => b.group === g.id && hit(b)).map((b) => ({ ...b })),
      }))
      .filter((g) => g.blocks.length);
    // G8: a word of a step (`click`, `visible`, `near`) is written in a sentence step: say which block
    // holds it, from the grammar's own words (grammar.suggest), never a second word list.
    const reg = ctx.services.registry as
      | { has(n: string): boolean; get(n: string): { run(i: never, c: unknown): unknown } }
      | undefined;
    if (q && reg?.has('grammar.suggest')) {
      const s = (await Promise.resolve(
        reg.get('grammar.suggest').run({ text: q, limit: 3 } as never, ctx),
      ).catch(() => undefined)) as { words?: { word: string; kind: string; why: string }[] } | undefined;
      const w = s?.words?.find((x) => /the word itself|its name or a form/.test(x.why) && x.kind !== 'type');
      // A verb is chosen in an action phrase; any other word of a step is written in a step line.
      const holder = w?.kind === 'verb' ? 'sb_do' : w?.kind === 'condition' ? 'sb_if' : 'pb_line';
      const phrase = c.blocks.find((b) => b.type === holder);
      if (w && phrase) {
        const why = `"${w.word}" is a ${w.kind === 'verb' ? 'verb' : `${w.kind} word`} of the grammar: ${w.kind === 'verb' ? 'pick it in an action phrase' : 'write it in a step'}`;
        const g = groups.find((x) => x.blocks.some((b) => b.type === holder));
        if (g) for (const b of g.blocks) if (b.type === holder) Object.assign(b, { why });
        if (!g) {
          const name = c.groups.find((x) => x.id === phrase.group)?.name ?? 'Steps';
          groups.unshift({ group: name, blocks: [{ ...phrase, why }] });
        }
      }
    }
    return groups;
  },
});

const wbStyles = defineOp({
  name: 'wb.styles',
  group: 'window',
  summary:
    'The style dictionary: what each visual style in the Workbench blocks means (full-mode outline, picked, whenever rows switched, inherited, the value styles of pills); the block info shows the same entries',
  tags: COLLAB_READ,
  params: { style: { type: 'string', pos: 0, desc: 'one style by its id' } },
  run(i: { style?: string }) {
    const d = styleDictionary();
    const all = {
      ...Object.fromEntries(Object.entries(d.blocks).map(([k, v]) => [k, { ...v, on: 'block' }])),
      ...Object.fromEntries(
        Object.entries(d.pills).map(([k, v]) => [k, { label: v.label, help: v.help, on: 'value' }]),
      ),
    };
    if (i.style) {
      const one = all[i.style];
      if (!one) throw new PbError('E_NOT_FOUND', `no style "${i.style}"`, { candidates: Object.keys(all) });
      return { id: i.style, ...one };
    }
    return Object.entries(all).map(([id, v]) => ({ id, ...v }));
  },
});

const wbReport = defineOp({
  name: 'wb.report',
  group: 'window',
  summary: 'The Workbench window reports what it shows (used by the window itself)',
  tags: COLLAB,
  host: 'session',
  params: {
    state: { type: 'json', required: true },
    event: { type: 'json', desc: 'a change the person made (a selection), told to waiting agents' },
  },
  run(i: { state: Record<string, unknown>; event?: { type?: string } & Record<string, unknown> }, ctx) {
    const c = collabOf(ctx);
    c.guiState = i.state;
    // The person changed the selection: an event the agent can wait for (events.wait).
    if (i.event?.type) {
      const { type, ...data } = i.event;
      c.log(String(type), data);
    }
    return { ok: true };
  },
});

const wbDone = defineOp({
  name: 'wb.done',
  group: 'window',
  summary: 'The Workbench window finished an action (used by the window itself)',
  tags: COLLAB,
  host: 'session',
  params: {
    id: { type: 'string', required: true },
    ok: { type: 'boolean', default: true },
    result: { type: 'json' },
    err: { type: 'string' },
  },
  run(i: { id: string; ok: boolean; result?: unknown; err?: string }, ctx) {
    collabOf(ctx).guiDone(i.id, i.ok, i.result, i.err);
    return { ok: true };
  },
});

const chatDock = defineOp({
  name: 'chat.dock',
  group: 'collab',
  summary: 'Put a popped-out chat back into the page: the panel returns and the chat window closes',
  tags: COLLAB,
  host: 'session',
  params: {},
  async run(_i: Record<string, never>, ctx) {
    await collabOf(ctx).dock();
    return { docked: true };
  },
});

const chatWait = defineOp({
  name: 'chat.wait',
  group: 'collab',
  summary: "Wait for the person's next reply (other operations keep working meanwhile)",
  tags: COLLAB_READ,
  host: 'session',
  params: { timeout: { type: 'number', default: 300_000, desc: 'ms' } },
  async run(i: { timeout: number }, ctx) {
    const c = collabOf(ctx);
    ctx.progress?.({ progress: 1, message: 'chat.wait' });
    const replies = await raceSignal(c.waitReply(i.timeout), ctx.signal);
    return replies.map((r) => ({ id: r.id, text: r.text }));
  },
});

const chatRead = defineOp({
  name: 'chat.read',
  group: 'collab',
  summary: 'Chat history with read receipts (--unread for person messages not yet seen by the agent)',
  tags: COLLAB_READ,
  host: 'session',
  params: { since: { type: 'string', desc: 'message id to start after' } },
  run(i: { since?: string }, ctx) {
    const c = collabOf(ctx);
    const start = i.since ? c.messages.findIndex((m) => m.id === i.since) + 1 : 0;
    return c.messages.slice(start).map((m) => ({ id: m.id, from: m.from, text: m.text, read: m.read }));
  },
});

const ask = defineOp({
  name: 'ask',
  group: 'collab',
  listed: { on: 'person' },
  summary:
    'Ask the person a question (choices, a text answer, or a file); returns its id at once (the answer comes as an event), or the answer with --wait',
  tags: COLLAB,
  host: 'session',
  params: {
    text: { type: 'string', required: true, pos: 0 },
    choices: { type: 'strings' },
    input: { type: 'string', enum: ['text', 'file'] },
    timeout: { type: 'number', default: 300_000 },
    wait: { type: 'boolean', desc: 'hold until the person answers' },
    near: {
      type: 'string',
      desc: 'also show the question as a card next to a Workbench target (wb:block:…, wb:defs:…, wb:control:…)',
    },
    ...sessionParam,
  },
  async run(
    i: {
      text: string;
      choices?: string[];
      input?: 'text' | 'file';
      timeout: number;
      wait?: boolean;
      near?: string;
      session?: string;
    },
    ctx,
  ) {
    const c = collabOf(ctx);
    const m = sessionsOf(ctx);
    const s = m.sessions.size ? m.get(i.session) : undefined;
    if (s?.page) await c.attach(s);
    const q = c.ask(s, i.text, {
      choices: i.choices,
      input: i.input ?? (i.choices ? undefined : 'text'),
      timeout: i.timeout,
    });
    // W12: a card next to what the question is about, in the Workbench window (still in Chat too).
    const card = i.near ? await cardInWindow(c, q.id, i.near, i.text, i.choices) : undefined;
    if (i.wait) return card ? { answer: await q.answer, card } : { answer: await q.answer };
    return card ? { id: q.id, card } : { id: q.id };
  },
});

const eventsWait = defineOp({
  name: 'events.wait',
  group: 'events',
  listed: { on: 'person' },
  summary:
    'Wait for what the person did: chat, answers, guide steps, pointing, checks, lost targets (one cursor for all)',
  tags: COLLAB_READ,
  host: 'session',
  params: {
    after: { type: 'number', default: 0, desc: 'cursor: the last seq you saw' },
    until: { type: 'string', desc: 'keep waiting until an event of this type (e.g. guide.done)' },
    id: { type: 'string', desc: 'with --until: only an event with this id' },
    types: { type: 'strings', desc: 'only these event types' },
    timeout: { type: 'number', default: 60_000, desc: 'ms; returns what arrived so far' },
    view: { type: 'string', desc: 'a standing view: only events that name its element' },
    session: { type: 'string' },
  },
  async run(
    i: {
      after: number;
      until?: string;
      id?: string;
      types?: string[];
      timeout: number;
      view?: string;
      session?: string;
    },
    ctx,
  ) {
    ctx.progress?.({ progress: 1, message: 'events.wait' });
    const r = await raceSignal(collabOf(ctx).waitEvents(i.after, i), ctx.signal);
    // Compact: no timestamps; the cursor is the last seq.
    let events = r.events.map(({ at: _at, topic: _topic, ...e }) => e);
    if (i.view) {
      const sentence = viewSentence(sessionsOf(ctx).get(i.session), i.view);
      events = events.filter((e) => matchesView(sentence, e as Record<string, unknown>));
    }
    return r.timedOut ? { cursor: r.cursor, events, timedOut: true } : { cursor: r.cursor, events };
  },
});

const guideCatalog = defineOp({
  name: 'guide.catalog',
  group: 'collab',
  summary: 'Every page tool with its options',
  tags: COLLAB_READ,
  run: () => CATALOG,
});

interface PlaceInput {
  kind: PlacementKind;
  target?: string;
  text?: string;
  n?: number;
  items?: string[];
}

async function resolvePlacements(
  ctx: OpContext,
  s: Session,
  m: SessionManager,
  c: Collab,
  items: PlaceInput[],
  opts: { strict?: boolean } = {},
): Promise<{ placed: Placement[]; miss: Miss[] }> {
  const placed: Placement[] = [];
  const miss: Miss[] = [];
  for (const [i, it] of items.entries()) {
    const p: Placement = { id: c.id('p'), kind: it.kind, text: it.text, n: it.n };
    if (it.items) p.items = it.items.map((t) => ({ text: t }));
    if (it.target) {
      try {
        const { snap, node } = await locate(m, s, it.target, ctx.mode);
        // Reveal the target the way a person would; if it stays covered, place it anyway
        // and let the report say why it cannot be seen.
        p.ref =
          node.level === 'visible'
            ? node.ref
            : await revealNode(m, s, snap, node).then(
                (r) => r.node.ref,
                (e) => {
                  if (e instanceof PbError && e.code === 'E_STATE') return node.ref;
                  throw e;
                },
              );
      } catch (e) {
        // A missing target goes in the miss list instead of failing the whole batch.
        if (opts.strict || !(e instanceof PbError)) throw e;
        miss.push({ i, target: it.target, code: e.code, msg: e.message });
        continue;
      }
    }
    placed.push(p);
  }
  return { placed, miss };
}

interface Miss {
  i: number;
  target: string;
  code: string;
  msg: string;
}

const guidePlace = defineOp({
  name: 'guide.place',
  group: 'collab',
  listed: { on: 'person' },
  summary:
    'Place highlights, borders, labels, arrows, spotlights, magnifiers, badges, comments, or a checklist (batch) on a page or, with a wb: target, in the Workbench window; reports visibility, overlaps, and missing targets',
  tags: COLLAB,
  host: 'session',
  params: {
    items: {
      type: 'json',
      required: true,
      desc: '[{kind, target?, text?, n?, items?}]; a target wb:block:<text|#n>, wb:selection, wb:defs:…, wb:data:…, wb:file:… or wb:control:<id> is in the Workbench window',
    },
    replace: { type: 'boolean', desc: 'clear existing placements first' },
    ...sessionParam,
  },
  async run(i: { items: PlaceInput[] | PlaceInput; replace?: boolean; session?: string }, ctx) {
    const all = Array.isArray(i.items) ? i.items : [i.items];
    // W12: targets in the Workbench window are drawn there; the rest go to the page as before.
    const { wb, page: list } = splitPlacements(all);
    const inWb = wb.length ? await placeInWindow(collabOf(ctx), wb, !!i.replace) : undefined;
    if (!list.length) return inWb ?? { placed: [] };
    const { s, c, m } = await sessionWithOverlay(ctx, i.session, { desktop: true });
    for (const it of list) {
      if (!CATALOG.some((k) => k.kind === it.kind))
        throw new PbError('E_INPUT', `unknown placement "${it.kind}"`, {
          candidates: CATALOG.map((k) => k.kind),
        });
    }
    const { placed, miss } = await resolvePlacements(ctx, s, m, c, list);
    await c.place(s, placed, !!i.replace);
    const seen = await c.report(s);
    const out = placed.map((p) => {
      const { id: _id, ...view } = seen[p.id] ?? {};
      return { id: p.id, kind: p.kind, ref: p.ref, ...view };
    });
    const misses = [...miss, ...(inWb?.miss ?? [])];
    const both = [...out, ...(inWb?.placed ?? [])];
    return misses.length ? { placed: both, miss: misses } : { placed: both };
  },
});

/**
 * The query view: what a query means, drawn on the page. Each place it looks in or by (`in`, `with`,
 * `near` …) is a labelled border, outermost first; the element it picks is lit; the claim, when the
 * query is checked, is a label on it, last.
 */
const queryView = defineOp({
  name: 'query.view',
  group: 'collab',
  summary:
    'Draw what a query means on the page: a labelled border for each place it looks in or by (in, with, near …), outermost first, the element it picks lit, and the claim on it last; misses are reported',
  example: 'npx playblocks query.view \'the "Save" Button in the "Main" Section\' --claim "is enabled"',
  tags: COLLAB,
  host: 'session',
  params: {
    query: { type: 'string', required: true, pos: 0, desc: 'the query, as a step writes it' },
    claim: { type: 'string', desc: 'what a check claims of it (is enabled), shown on it last' },
    ...sessionParam,
  },
  async run(i: { query: string; claim?: string; session?: string }, ctx) {
    const { s, c, m } = await sessionWithOverlay(ctx, i.session);
    const d = parseDescription(i.query);
    const items: PlaceInput[] = [];
    const scopes = (x: Description) => {
      for (const k of x.context) {
        scopes(k.target);
        items.push({
          kind: 'border',
          target: formatDescription(k.target),
          text: `${k.rel} ${formatDescription(k.target)}`,
        });
      }
    };
    scopes(d);
    items.push({ kind: 'highlight', target: i.query, text: 'this one' });
    if (i.claim) items.push({ kind: 'label', target: i.query, text: i.claim });
    const { placed, miss } = await resolvePlacements(ctx, s, m, c, items);
    await c.place(s, placed, true);
    return {
      placed: placed.map((p) => ({ kind: p.kind, ref: p.ref, text: p.text })),
      ...(miss.length ? { miss } : {}),
    };
  },
});

const guideClear = defineOp({
  name: 'guide.clear',
  group: 'collab',
  summary: 'Remove every placement',
  tags: COLLAB,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    const inWb = await clearWindow(collabOf(ctx));
    try {
      const { s, c } = await sessionWithOverlay(ctx, i.session, { desktop: true });
      await c.place(s, [], true);
    } catch (e) {
      // Only the Workbench window held placements: nothing on a page to clear.
      if (!inWb) throw e;
    }
    return { cleared: true };
  },
});

export const guideMode = defineOp({
  name: 'guide.mode',
  group: 'collab',
  summary:
    'How a desktop session guides the person: the chat window (default, the desktopGuide setting) or an overlay drawn over the app that lets clicks through and never takes its focus',
  tags: COLLAB,
  host: 'session',
  params: {
    mode: { type: 'string', enum: ['chat window', 'overlay'], pos: 0, desc: 'leave out to read it' },
    ...sessionParam,
  },
  async run(i: { mode?: 'chat window' | 'overlay'; session?: string }, ctx) {
    const c = collabOf(ctx);
    const s = sessionsOf(ctx).get(i.session);
    if (i.mode) await c.setDesktopMode(s, i.mode);
    return { session: s.id, mode: s.page ? 'page overlay' : c.desktopMode(s) };
  },
});

const guideList = defineOp({
  name: 'guide.list',
  group: 'collab',
  summary:
    'List the current placements with visibility (why not, covered by what) and overlaps; lost: true marks one whose element left the page, away: true one made on another page',
  tags: COLLAB,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    // W12: the Workbench window's placements come after the page's, marked in: 'workbench'.
    const inWb = await listWindow(collabOf(ctx));
    let onPage: Record<string, unknown>[] = [];
    try {
      const { s, c } = await sessionWithOverlay(ctx, i.session);
      const seen = await c.report(s);
      // A placement made on another page is away: kept, not drawn here.
      onPage = c.placementsFor(s).map((p) => {
        const { id: _id, ...view } = seen[p.id] ?? {};
        if (p.away) return { id: p.id, kind: p.kind, ref: p.ref, away: true };
        return { id: p.id, kind: p.kind, ref: p.ref, ...(p.lost ? { lost: true } : view) };
      });
    } catch (e) {
      if (!inWb.length) throw e;
    }
    return [...onPage, ...inWb];
  },
});

interface WalkStep {
  target: string;
  text: string;
  action?: 'click' | 'type' | 'select' | 'check';
  /** What to type or select, for "Do it for me". */
  value?: string;
}

/** Run a guided walkthrough; each step ends when the person does its action on its target. */
async function runWalk(
  ctx: OpContext,
  s: Session | undefined,
  m: SessionManager | undefined,
  c: Collab,
  id: string,
  steps: WalkStep[],
  timeout: number,
): Promise<{ n: number; target: string }[]> {
  const done: { n: number; target: string }[] = [];
  try {
    for (const [k, st] of steps.entries()) {
      // A step in the Workbench window: drawn there, and done when the person clicks the target.
      if (st.target.startsWith('wb:')) {
        await placeInWindow(
          c,
          [
            { kind: 'spotlight', target: st.target },
            { kind: 'badge', target: st.target, n: k + 1 },
            { kind: 'comment', target: st.target, text: st.text },
          ],
          true,
        );
        await c.gui({ action: 'guide', waitClick: st.target }, timeout);
        done.push({ n: k + 1, target: st.target });
        c.log('guide.step', { id, n: k + 1 });
        continue;
      }
      if (!s || !m)
        throw new PbError('E_STATE', `step ${k + 1} is on a page, and no browser session is open`);
      const { placed } = await resolvePlacements(
        ctx,
        s,
        m,
        c,
        [
          { kind: 'spotlight', target: st.target },
          { kind: 'badge', target: st.target, n: k + 1 },
          { kind: 'comment', target: st.target, text: st.text },
          // A typing step shows where to type: a blinking caret, with the value to type faintly.
          ...(st.action === 'type'
            ? [{ kind: 'caret' as const, target: st.target, text: st.value ?? '' }]
            : []),
        ],
        { strict: true },
      );
      // "Do it for me" on the step's card: the Workbench does it the way a person would.
      const card = placed[2];
      card.doIt = st.action !== 'type' || st.value !== undefined;
      const ref = placed[0].ref!;
      c.doers.clear();
      c.doers.set(card.id, async () => {
        const action = st.action ?? 'click';
        await m.input(s, () =>
          s.driver.act(ref, {
            name: action,
            ...(action === 'type' ? { text: st.value ?? '' } : {}),
            ...(action === 'select' ? { values: [st.value ?? ''] } : {}),
          }),
        );
        c.resolveDid(ref);
      });
      await c.place(s, placed, true);
      await c.toPage(s, { type: 'walk', ref: placed[0].ref, action: st.action ?? 'click' });
      await c.waitDid(timeout);
      done.push({ n: k + 1, target: st.target });
      c.log('guide.step', { id, n: k + 1 });
    }
    c.log('guide.done', { id, steps: done.length });
  } catch (e) {
    c.log('guide.done', { id, steps: done.length, failed: (e as PbError).code ?? 'E_INTERNAL' });
    throw e;
  } finally {
    c.doers.clear();
    if (s) {
      await c.toPage(s, { type: 'walk', ref: '' });
      await c.place(s, [], true);
    }
    await clearWindow(c);
  }
  return done;
}

const walkthrough = defineOp({
  name: 'guide.walkthrough',
  group: 'collab',
  summary:
    'Guide the person one step at a time (spotlight, badge, comment); each step ends when they do its action. Returns an id at once; guide.step and guide.done arrive as events (--wait to hold)',
  tags: COLLAB,
  host: 'session',
  params: {
    steps: {
      type: 'json',
      required: true,
      desc: '[{target, text, action?: click|type|select|check, value?}] (value: what "Do it for me" types or selects)',
    },
    timeout: { type: 'number', default: 300_000, desc: 'ms per step' },
    wait: { type: 'boolean', desc: 'hold until the walkthrough ends' },
    ...sessionParam,
  },
  async run(i: { steps: WalkStep[]; timeout: number; wait?: boolean; session?: string }, ctx) {
    // A walkthrough wholly in the Workbench window (wb: targets) needs no browser session.
    const inWindow = i.steps.every((st) => st.target.startsWith('wb:'));
    const page = inWindow ? undefined : await sessionWithOverlay(ctx, i.session);
    const c = page?.c ?? collabOf(ctx);
    const id = c.id('g');
    const run = runWalk(ctx, page?.s, page?.m, c, id, i.steps, i.timeout);
    if (i.wait) return run;
    run.catch(() => {});
    return { id };
  },
});

const point = defineOp({
  name: 'point',
  group: 'page',
  summary: 'Ask the person to click an element; returns its ref, role, name, and identity',
  tags: COLLAB,
  host: 'session',
  params: {
    prompt: { type: 'string', pos: 0 },
    timeout: { type: 'number', default: 300_000 },
    in: {
      type: 'string',
      enum: ['page', 'workbench'],
      default: 'page',
      desc: 'workbench: the person clicks a block, Explorer row or control; returns its wb: target',
    },
    ...sessionParam,
  },
  async run(i: { prompt?: string; timeout: number; in?: 'page' | 'workbench'; session?: string }, ctx) {
    if (i.in === 'workbench') {
      if (i.prompt) await collabOf(ctx).say('agent', i.prompt);
      return pointInWindow(collabOf(ctx), i.prompt, i.timeout);
    }
    const { s, c } = await sessionWithOverlay(ctx, i.session);
    if (i.prompt) await c.say('agent', i.prompt);
    const wait = c.waitPoint(i.timeout);
    await c.toPage(s, { type: 'point' });
    return wait;
  },
});

const demo = defineOp({
  name: 'demo',
  group: 'running',
  summary: 'Demonstrate actions visibly, step by step (highlight, label, then act)',
  tags: { ...COLLAB, input: ['human', 'control'] },
  host: 'session',
  params: {
    steps: { type: 'json', required: true, desc: '[{action, target, text?, label?}]' },
    pause: { type: 'number', default: 700, desc: 'ms to show each step before acting' },
    ...sessionParam,
  },
  async run(
    i: {
      steps: { action: string; target: string; text?: string; label?: string }[];
      pause: number;
      session?: string;
    },
    ctx,
  ) {
    // A demonstration wholly in the Workbench window (wb: targets) needs no browser session.
    const inWindow = i.steps.every((st) => st.target.startsWith('wb:'));
    if (inWindow) {
      const c = collabOf(ctx);
      const done: string[] = [];
      try {
        for (const st of i.steps) {
          const label = st.label ?? `${st.action} ${st.target}`;
          await placeInWindow(
            c,
            [
              { kind: 'highlight', target: st.target },
              { kind: 'label', target: st.target, text: label },
            ],
            true,
          );
          await new Promise((r) => setTimeout(r, i.pause));
          // The window's only action is a click, as the person would make it.
          await c.gui({ action: 'guide', click: st.target });
          done.push(label);
        }
      } finally {
        await clearWindow(c);
      }
      return done;
    }
    const { s, c, m } = await sessionWithOverlay(ctx, i.session);
    const before = c.control;
    c.control = 'agent';
    await c.push(s);
    const done: string[] = [];
    try {
      for (const st of i.steps) {
        if (st.target.startsWith('wb:'))
          throw new PbError(
            'E_INPUT',
            `a demonstration is on the page or in the Workbench, not both: ${st.target}`,
          );
        const label = st.label ?? `${st.action} ${st.target}${st.text ? ` "${st.text}"` : ''}`;
        const {
          placed: [hl],
        } = await resolvePlacements(ctx, s, m, c, [{ kind: 'highlight', target: st.target }], {
          strict: true,
        });
        await c.place(s, [hl, { id: c.id('p'), kind: 'label', ref: hl.ref, text: label }], true);
        await new Promise((r) => setTimeout(r, i.pause));
        await m.input(s, () => s.driver.act(hl.ref!, { name: st.action as never, text: st.text }));
        done.push(label);
      }
    } finally {
      await c.place(s, [], true);
      c.control = before;
      await c.push(s);
    }
    return done;
  },
});

const controlTake = defineOp({
  name: 'control.take',
  group: 'sessions',
  summary: 'Take input control (agent or person); the other watches until it is handed back',
  tags: COLLAB,
  host: 'session',
  params: { who: { type: 'string', enum: ['agent', 'person'], default: 'agent' } },
  async run(i: { who: 'agent' | 'person' }, ctx) {
    const c = collabOf(ctx);
    if (i.who === 'agent' && c.control === 'person')
      throw new PbError('E_STATE', 'the person has control', {
        possibleCause: 'the person may have taken control (they hand it back)',
      });
    c.control = i.who;
    await c.push();
    return { control: c.control };
  },
});

const controlRelease = defineOp({
  name: 'control.release',
  group: 'sessions',
  summary: 'Hand input control back (nobody claims it)',
  tags: COLLAB,
  host: 'session',
  async run(_i, ctx) {
    const c = collabOf(ctx);
    c.control = '';
    await c.push();
    return { control: 'nobody' }; // as control.status says it
  },
});

const controlStatus = defineOp({
  name: 'control.status',
  group: 'sessions',
  summary: 'Who drives input now',
  tags: COLLAB_READ,
  host: 'session',
  run: (_i, ctx) => ({ control: collabOf(ctx).control || 'nobody' }),
});

const recordStart = defineOp({
  name: 'record.start',
  group: 'sessions',
  summary:
    "Record the person's actions as reusable step sentences (or Playwright code when no sentence fits)",
  tags: COLLAB,
  host: 'session',
  params: { ...sessionParam },
  async run(i: { session?: string }, ctx) {
    const { c } = await sessionWithOverlay(ctx, i.session);
    c.startRecording();
    await c.push();
    return { recording: true };
  },
});

const recordStop = defineOp({
  name: 'record.stop',
  group: 'sessions',
  summary:
    'Stop recording and return the recorded steps, including what the page sends late (it is flushed first)',
  tags: COLLAB,
  host: 'session',
  async run(_i, ctx) {
    const c = collabOf(ctx);
    await c.stopRecording();
    await c.push();
    return c.recorded.map((r) => r.sentence ?? r.code);
  },
});

const GUI_ONLY: OpTags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['gui'],
  effect: 'write',
};

const chatShare = defineOp({
  name: 'chat.share',
  group: 'collab',
  summary: 'The person shares a picture of a window or the screen with the agent (chat window)',
  tags: GUI_ONLY,
  host: 'session',
  params: {
    data: { type: 'string', required: true, desc: 'base64 PNG' },
    name: { type: 'string', default: 'screen.png' },
  },
  async run(i: { data: string; name: string }, ctx) {
    const c = collabOf(ctx);
    const dir = join(ctx.cwd, '.playblocks', 'uploads');
    mkdirSync(dir, { recursive: true });
    const file = join(dir, `${Date.now()}-${basename(i.name).replace(/[^\w.-]/g, '_')}`);
    writeFileSync(file, Buffer.from(i.data, 'base64'));
    const rel = relative(ctx.cwd, file).replaceAll(sep, '/');
    await c.say('person', `Shared the screen: ${rel}`);
    c.log('screen', { file: rel });
    return { file: rel };
  },
});

const chatPerson = defineOp({
  name: 'chat.person',
  group: 'collab',
  summary: 'The person sends a chat message (Workbench GUI and chat window)',
  tags: GUI_ONLY,
  host: 'session',
  params: { text: { type: 'string', required: true } },
  async run(i: { text: string }, ctx) {
    return { id: (await collabOf(ctx).say('person', i.text)).id };
  },
});

const chatAnswer = defineOp({
  name: 'chat.answer',
  group: 'collab',
  summary: 'The person answers a question card',
  tags: GUI_ONLY,
  host: 'session',
  params: { qid: { type: 'string', required: true }, value: { type: 'json', required: true } },
  async run(i: { qid: string; value: unknown }, ctx) {
    await collabOf(ctx).answer(i.qid, i.value);
    return { answered: i.qid };
  },
});

const chatMarkRead = defineOp({
  name: 'chat.seen',
  group: 'collab',
  summary: 'The person has seen these messages (read receipts)',
  tags: GUI_ONLY,
  host: 'session',
  params: { ids: { type: 'strings', required: true } },
  run(i: { ids: string[] }, ctx) {
    collabOf(ctx).markRead(i.ids);
    return { read: i.ids.length };
  },
});

const questionsOpen = defineOp({
  name: 'chat.questions',
  group: 'collab',
  summary: 'Open question cards waiting for the person',
  tags: { ...GUI_ONLY, effect: 'read' },
  host: 'session',
  run: (_i, ctx) =>
    [...collabOf(ctx).questions.values()].map(({ id, text, choices, input }) => ({
      id,
      text,
      choices,
      input,
    })),
});

const recorded = defineOp({
  name: 'record.list',
  group: 'sessions',
  summary: 'Steps recorded so far',
  tags: COLLAB_READ,
  host: 'session',
  run: (_i, ctx) => collabOf(ctx).recorded,
});

const blocksList = defineOp({
  name: 'blocks.list',
  group: 'sentences',
  summary: "The project's own functions and flows, with parameters and help, read from source (never run)",
  tags: SPEC_READ,
  run: (_i, ctx) => projectDefinitions(ctx.cwd).map(({ start: _s, end: _e, ...d }) => d),
});

const blocksWrite = defineOp({
  name: 'blocks.write',
  group: 'sentences',
  summary: 'The builder: write a new function (defineFunction with typed parameters) into the blocks folder',
  tags: SPEC_WRITE,
  params: {
    definition: { type: 'json', required: true, pos: 0, desc: '{ name, help, params, body, returns }' },
    overwrite: { type: 'boolean' },
  },
  run(i: { definition: BuiltDefinition; overwrite?: boolean }, ctx) {
    return saveDefinition(ctx.cwd, blocksDir(ctx.cwd), i.definition, i.overwrite);
  },
});

const codeDefinition = defineOp({
  name: 'code.definition',
  group: 'sentences',
  summary: "A project function's or flow's real TypeScript, by name, to open in the code editor",
  tags: SPEC_READ,
  params: { name: { type: 'string', required: true, pos: 0 } },
  run: (i: { name: string }, ctx) => {
    const { start: _s, end: _e, ...d } = definitionSource(ctx.cwd, i.name);
    return { ...d, source: readFileSync(safePath(ctx.cwd, d.file), 'utf8') };
  },
});

const codeSave = defineOp({
  name: 'code.save',
  group: 'sentences',
  summary:
    "Save a project source file edited in the Workbench (the project's own code only; never PlayBlocks' built-in steps)",
  tags: SPEC_WRITE,
  params: { file: { type: 'string', required: true, pos: 0 }, text: { type: 'string', required: true } },
  run(i: { file: string; text: string }, ctx) {
    const p = safePath(ctx.cwd, i.file);
    if (/(^|[\\/])node_modules[\\/]/.test(p) || !/\.(ts|mts|js|mjs)$/.test(p))
      throw new PbError(
        'E_INPUT',
        "only the project's own TypeScript or JavaScript files can be saved here",
        {
          possibleCause:
            "the file may be one of PlayBlocks' built-in steps, which are read-only (a fix goes in the project's own code)",
        },
      );
    writeFileSync(p, i.text);
    return { file: i.file, saved: true };
  },
});

/**
 * The element types as a family: each type with the types it builds on (its
 * references to other types) and the types that build on it, for the Workbench's second dropdown
 * beside a chosen type, and whether a plural form is a guess (shown greyed and unsure).
 */
const typesFamily = defineOp({
  name: 'types.family',
  group: 'sentences',
  summary:
    'Every element type with the types it builds on and the types that build on it (its variants), and whether its plural is a guess',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  async run(_i, ctx) {
    await loadSelectorFiles(ctx.cwd);
    const defs = categoryNames()
      .map((n) => typeDefinition(n))
      .filter((d): d is Record<string, unknown> => !!d);
    const own = (d: Record<string, unknown>) => String(d.name);
    const { confirmed, written } = projectTypes(ctx.cwd);
    const builds = new Map<string, string[]>();
    for (const d of defs) {
      const vs = (d.variants as { usual?: string }[] | undefined) ?? [];
      builds.set(
        own(d),
        vs.flatMap((v) => (v.usual ? [String(v.usual).toLowerCase()] : [])),
      );
    }
    return defs.map((d) => {
      const name = own(d);
      const plural = String((d.plurals as string[] | undefined)?.[0] ?? '');
      const dict = pluralOf(name);
      return {
        name,
        source: d.source,
        // The name as the project's file writes it (edits go to the same entry).
        written: written.get(name) ?? name,
        ...(confirmed.has(name) ? { formsConfirmed: true } : {}),
        buildsOn: builds.get(name) ?? [],
        variants: [...builds].filter(([, on]) => on.includes(name)).map(([n]) => n),
        plural,
        // A plural the dictionary does not know and nobody wrote down is a guess.
        ...(d.source !== 'built-in' &&
        dict.unsure &&
        dict.word.toLowerCase() === plural.toLowerCase() &&
        !confirmed.has(name)
          ? { pluralUnsure: true }
          : {}),
      };
    });
  },
});

/** The types whose word forms a person confirmed, from the project's selectors file. */
function projectTypes(cwd: string): { confirmed: Set<string>; written: Map<string, string> } {
  const file = join(cwd, 'categories.selectors.yaml');
  const confirmed = new Set<string>();
  const written = new Map<string, string>();
  if (!existsSync(file)) return { confirmed, written };
  try {
    const doc = YAML.parse(readFileSync(file, 'utf8')) as { categories?: Record<string, unknown> };
    for (const [k, v] of Object.entries(doc?.categories ?? {})) {
      const n = k.trim().toLowerCase().replace(/\s+/g, ' ');
      written.set(n, k);
      if (v && typeof v === 'object' && (v as { formsConfirmed?: boolean }).formsConfirmed) confirmed.add(n);
    }
  } catch {}
  return { confirmed, written };
}

/**
 * Confirm a type's guessed plural (a guess is marked unsure until confirmed): the plural
 * is written into the type's definition with `formsConfirmed: true`; a built-in type gets the
 * project's own copy, as any edit does.
 */
const typesConfirm = defineOp({
  name: 'types.confirm',
  group: 'sentences',
  summary: "Confirm (or correct) an element type's plural, a guess until then; stored in its definition",
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0 },
    plural: { type: 'string', required: true, pos: 1 },
  },
  async run(i: { name: string; plural: string }, ctx) {
    await loadSelectorFiles(ctx.cwd);
    const d = typeDefinition(i.name);
    if (!d) throw new PbError('E_NOT_FOUND', `no element type "${i.name}"`, { candidates: categoryNames() });
    const file = join(ctx.cwd, 'categories.selectors.yaml');
    const doc = existsSync(file) ? YAML.parseDocument(readFileSync(file, 'utf8')) : new YAML.Document({});
    if (!doc.has('categories')) doc.set('categories', doc.createNode({}));
    const cats = doc.get('categories') as YAML.YAMLMap;
    const keyOf = [...cats.items].find(
      (it) => String((it.key as YAML.Scalar).value ?? it.key).toLowerCase() === String(d.name),
    )?.key;
    const cur = keyOf ? cats.get(keyOf) : undefined;
    const name = keyOf ? String((keyOf as YAML.Scalar).value ?? keyOf) : String(d.name);
    if (cur && YAML.isMap(cur)) {
      cur.set('plural', i.plural);
      cur.set('formsConfirmed', true);
    } else {
      // A plain query (or a built-in) becomes a map with its query kept.
      cats.set(
        name,
        doc.createNode({
          query: typeof cur === 'string' ? cur : d.query,
          plural: i.plural,
          formsConfirmed: true,
        }),
      );
    }
    writeFileSync(file, doc.toString({ lineWidth: 0 }));
    resetCatalog();
    await loadSelectorFiles(ctx.cwd);
    return { name, plural: i.plural, confirmed: true };
  },
});

export const ops: OpDef[] = [
  sentenceRead,
  sentenceFits,
  specNew,
  typesFamily,
  typesConfirm,
  runsAttachment,
  blocksList,
  blocksWrite,
  codeDefinition,
  codeSave,
  checkOp,
  bookmarkOp,
  runsLog,
  runsFlip,
  flowsMap,
  flowsTests,
  pauseState,
  pauseResume,
  pauseRequest,
  runTrail,
  makeValues,
  reservedList,
  fieldsSuggest,
  launchShow,
  launchSet,
  wbStyles,
  pauseValues,
  frozenSteps,
  frozenPage,
  frozenAccept,
  makeInto,
  makeRequests,
  chatPerson,
  chatShare,
  chatOpen,
  chatDock,
  paletteList,
  paletteAdd,
  wbMirror,
  paletteClear,
  wbOpen,
  wbView,
  wbSelect,
  wbHighlight,
  wbMenu,
  wbDialog,
  wbAdd,
  wbDashboard,
  wbQuery,
  wbLayout,
  wbCommand,
  wbBlocks,
  wbExplorer,
  wbSearch,
  wbTab,
  wbState,
  wbReport,
  wbDone,
  chatAnswer,
  chatMarkRead,
  questionsOpen,
  recorded,
  specList,
  specOpen,
  specSave,
  specEmit,
  specParse,
  overlayInject,
  chatSend,
  chatWait,
  chatRead,
  ask,
  guideCatalog,
  guidePlace,
  queryView,
  guideClear,
  guideMode,
  guideList,
  eventsWait,
  walkthrough,
  point,
  demo,
  controlTake,
  controlRelease,
  controlStatus,
  recordStart,
  recordStop,
];
