import { networkDoctor } from '../config/index.ts';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve, sep } from 'node:path';
import { flowFiles } from './flows.ts';
import { type SavedElement, screenDir } from './screen.ts';
import { settingsBlocks } from './settingsblocks.ts';
import {
  defineOp,
  kindId,
  kinds,
  later,
  type OpContext,
  type OpDef,
  PbError,
  servedKind,
} from '../registry/index.ts';
import {
  builtinCategory,
  categoryList,
  categoryNames,
  categoryQuery,
  categoryWord,
  UNDRAWN,
  typeDefinition,
  typeMembers,
  type Variants,
  variantList,
} from '../element-types/index.ts';
import { DEFAULT_MODIFIER, MEMBER_PARTS, VALUE_CODE_PARTS, VALUE_PARTS } from '../lexicon/index.ts';
import { failureWays, IF_FORMS, LOG_TYPES, REPEAT_SLOTS, TRUE_WHEN } from './modes.ts';
import { WHENEVER_ON } from './whenon.ts';
import { parseSentence, schema } from './grammar.ts';
import { compareWords, pathWords } from './adverbs.ts';
import {
  customForms,
  profileChain,
  savePlaces,
  stepDefinitions,
  stepEngine,
  timeUnits,
  typePartsHere,
  wordFormsOf,
} from './core.ts';
import { codeOf } from './definitioncode.ts';
import { heldParts, writeDefinitions, writtenDefinition } from './definitionstore.ts';
import { definitionsHere, kindsHere } from './defs.ts';
import './kinds.ts';
import {
  chainTo,
  copiedFrom,
  type DefinitionLayer,
  definitionsMark,
  definitionsOf,
  type HeldDefinition,
  innermost,
  layersOf,
  needProfile,
  ROOT_PROFILE,
  profileDir,
  profileFolders,
  profilesChanged,
  profileSettings,
  readProfileFolder,
  showProfile,
} from './profilefiles.ts';
import { loadDefinitions, needDefinitions, readUnder, underProfile } from './profiles.ts';
import { withoutWrong } from './withoutwrong.ts';
import {
  customStepsWritten,
  DEFINITIONS,
  KIND_LABELS,
  kindNames,
  phraseText,
  QUOTES,
  read as readLine,
  readPieces,
  TEMPLATES,
  wordsOffMenus,
} from '../backbone/index.ts';
import { effectiveSignals } from '../records/index.ts';
import { OPERANDS } from '../select/index.ts';
import { FUNCTION_HELP, queryFunctionNames } from '../template/index.ts';
import { projectFunctions } from './functions.ts';
import { runWords } from './runline.ts';
import {
  launchRows,
  masterSettings,
  DEFAULT_ROWS,
  SETTINGS_DEFAULTS,
  AUDIT_CATEGORIES,
  refused,
  settingEntries,
  settingNames,
  panelRows,
  settingWords,
  type SettingsPatch,
  checkSettings,
  PROFILE_PARTS,
  runSettings,
  splitProfile,
  writeMasterSettings,
} from '../settings/index.ts';
import { MASTER_FILE, readMaster, sourceOf, writeMasterHeader } from '../settings/index.ts';
import { machinesOps } from './machinesops.ts';
import { hintKinds, hintsFor } from './hints.ts';
import { type PlacedStep, settingsAt } from './settingplaces.ts';
import { appFolders, flowNamesIn, testTitlesIn } from './appfolders.ts';
import { grammarCardOps } from './grammarcard.ts';
import { relativePosix } from '../paths/index.ts';

const UNDER = {
  type: 'string',
  desc: 'the profile the line is under (default: the one in force)',
} as const;

/** Read something as the lines under a profile are read, or under the one in force where none is named. */
function asRead<T>(cwd: string, profile: string | undefined, read: () => T): T {
  if (profile === undefined || profile === ROOT_PROFILE) {
    needDefinitions(cwd);
    return read();
  }
  needProfile(cwd, profile);
  return readUnder(cwd, profile, read);
}

const parseOp = defineOp({
  name: 'parse',
  group: 'sentences',
  summary: 'Show the plan of a reusable step sentence (phrases and actions)',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    sentence: { type: 'string', required: true, pos: 0 },
    phrases: { type: 'boolean', desc: 'the phrases only, each as the line says it' },
    profile: UNDER,
  },
  run: (i: { sentence: string; phrases?: boolean; profile?: string }, ctx) =>
    asRead(ctx.cwd, i.profile, () => planOf(i, ctx)),
});

/** The plan of a line, as `parse` tells it. */
function planOf(i: { sentence: string; phrases?: boolean }, ctx: OpContext) {
  // The project's grammar, from its folder (what it defines is read as it runs).
  const engine = stepEngine(ctx.cwd);
  const plan = parseSentence(i.sentence, engine);
  // The line's phrases, cut by its reading.
  const cut = readPieces(engine, i.sentence);
  const phrases = cut.ok ? cut.pieces.phrases.map((p) => `${p.kind}: ${phraseText(p)}`) : [];
  if (i.phrases) return phrases;
  // The same hints the Workbench shows, for this sentence on its own.
  const hints = hintsFor([i.sentence], [], engine).map(({ step: _s, ...h }) => h);
  if (ctx.verbose) return { ...plan, ...(hints.length ? { hints } : {}) };
  // Every fact of the plan but the line itself and its reading: what a failure does to the test,
  // whether the steps nested under it follow.
  const { sentence: _s, reading: _r, actions, ...facts } = plan;
  return {
    ...facts,
    actions: readableActions(actions),
    phrases,
    ...(hints.length ? { hints } : {}),
  };
}

/**
 * The parse reply an agent reads: a quoted
 * part is a `value` with its matching rule and its role (an
 * element's text, one of its attributes, or a value of its own); never the internal `exact`,
 * which only says whole text or part of it.
 */
function readableActions(actions: unknown): unknown {
  const walk = (x: unknown): unknown => {
    if (Array.isArray(x)) return x.map(walk);
    if (!x || typeof x !== 'object') return x;
    const o = x as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    const isElement = Array.isArray(o.states) && Array.isArray(o.context) && 'exact' in o;
    for (const [k, v] of Object.entries(o)) {
      // What the line said is the sentence itself; the reading behind each action is for writing.
      if (k === 'reading') continue;
      if (
        isElement &&
        (k === 'exact' || k === 'text' || k === 'match' || k === 'caseSensitive' || k === 'adverb')
      )
        continue;
      out[k] = walk(v);
    }
    if (isElement && typeof o.text === 'string') {
      const how = typeof o.match === 'string' ? o.match : o.exact ? 'whole text' : 'contains';
      out.value = {
        text: o.text,
        // The adverb it is compared by, as the lexicon says (the default when none is written).
        adverb: typeof o.adverb === 'string' ? o.adverb : DEFAULT_MODIFIER,
        compare: how,
        ...(o.caseSensitive ? { caseSensitive: true } : {}),
        role: 'element text',
      };
    }
    return out;
  };
  return walk(actions);
}

/**
 * The sentence forms of the grammar in force: each template whose own example reads as a whole line,
 * with that example, and each custom step of the project's with its own and its name. The phrases operation lists them
 * and the Workbench's add-step picker offers them.
 */
export function phraseForms(
  cwd: string,
): { template: string; example: string; about: string; custom?: string }[] {
  const engine = stepEngine(cwd);
  const forms = engine.defs.templates.flatMap((t) =>
    t.example && !customStepsWritten(t.example).length && readLine(engine, t.example).ok
      ? [{ template: t.id, example: t.example, about: t.about }]
      : [],
  );
  return [
    ...forms,
    ...customForms(cwd).map(({ name, line, about }) => ({
      template: 'action.custom',
      example: line,
      about,
      custom: name,
    })),
  ];
}

const phrasesOp = defineOp({
  name: 'phrases',
  group: 'sentences',
  summary:
    "Every sentence form the step grammar reads: each template of the grammar in force whose own example is a whole line, with that example, and each custom step of the project's with its own",
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { profile: { ...UNDER, desc: 'the profile whose forms they are (default: the one in force)' } },
  run: (i: { profile?: string }, ctx) => asRead(ctx.cwd, i.profile, () => phraseForms(ctx.cwd)),
});

const hintsOp = defineOp({
  name: 'hints',
  group: 'sentences',
  summary:
    'Hints for steps in order (a repeat with no count check before it, a plain plural ...): each with a message and, when there is one, a fix',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    sentences: { type: 'strings', pos: 0, desc: 'the steps, in order' },
    nested: { type: 'json', desc: 'how many steps are nested under each, in the same order ([0, 2, 0, 0])' },
    profile: { ...UNDER, desc: 'the profile the steps are under (default: the one in force)' },
    profiles: {
      type: 'json',
      desc: 'where they are not all under one: the profile of each, in the same order (["Shop", null])',
    },
    around: {
      type: 'json',
      desc: 'where they stand: { flow: the flow they are in, steps: every step of the test or flow, as settings.at takes them, at: which of those each of these is }',
    },
    off: { type: 'strings', desc: 'kinds of hint turned off' },
    kinds: { type: 'boolean', desc: 'list the kinds instead' },
  },
  async run(
    i: {
      sentences?: string[];
      nested?: number[];
      profile?: string;
      profiles?: (string | null)[];
      around?: Parameters<typeof hintsFor>[4];
      off?: string[];
      kinds?: boolean;
    },
    ctx,
  ) {
    if (i.kinds) return hintKinds();
    const kinds = hintKinds().map((k) => k.id);
    const odd = (i.off ?? []).find((k) => !kinds.includes(k));
    if (odd) throw new PbError('E_INPUT', `there is no kind of hint "${odd}"`, { candidates: kinds });
    loadDefinitions(ctx.cwd);
    const sentences = i.sentences ?? [];
    const named = (name?: string | null) => (!name || name === ROOT_PROFILE ? undefined : name);
    return hintsFor(sentences, i.off ?? [], stepEngine(ctx.cwd), i.nested, i.around, ctx.cwd, {
      names: sentences.map((_, k) => named(i.profiles ? i.profiles[k] : i.profile)),
      read: (name, fn) => readUnder(ctx.cwd, name, fn),
    });
  },
});

const settingsAtOp = defineOp({
  name: 'settings.at',
  group: 'setup',
  summary:
    'What the blocks around a step and the lines before it have set there, read off the steps as they are written (`set the "waitTime" setting to 10 seconds`): for each setting the value, the step whose block or line set it, and the lines that may have changed it since',
  example:
    'npx playblocks settings.at --steps \'[{"sentence":"set the \\"waitTime\\" setting to 10 seconds"},{"sentence":"click the \\"Save\\" Button"}]\' --at 1',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    steps: {
      type: 'json',
      required: true,
      desc: 'every step of one test or flow, in order: { sentence, in: the number of the step it is nested in, settings: what its own block sets, or { profile } for a named one, sometimes: its steps may not run, again: they run again and again, branch: which branch of an if it is in }',
    },
    at: { type: 'number', required: true, desc: 'the number of the step, from 0' },
  },
  async run(i: { steps: PlacedStep[]; at: number }, ctx) {
    loadDefinitions(ctx.cwd);
    return settingsAt(i.steps, i.at, stepEngine(ctx.cwd), ctx.cwd);
  },
});

const schemaOp = defineOp({
  name: 'phrases.schema',
  group: 'sentences',
  summary:
    'The step grammar as data (verbs, slots, the words by kind, the claims a check can make, categories), for building blocks',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  // One word that is wrong takes the menus from no other: the page opens, and says which it is.
  run: (_i, ctx) =>
    withoutWrong(ctx.cwd, async () => {
      const defined = definitionsMark(ctx.cwd);
      const refused = loadDefinitions(ctx.cwd);
      const here = kindsHere(ctx.cwd);
      // The kinds whose entries a step writes, as a word or as a quoted name.
      const stepKinds = new Set(here.filter((k) => k.step).map((k) => k.id));
      return {
        ...schema(),
        // Which definitions this was read of: a window that stays open asks for them again once they are others.
        defined,
        // The project's definitions that are refused, each with why: the Workbench says so, and opens the rest.
        ...(refused.length ? { refused: refused.map((r) => r.error.message) } : {}),
        // One example of each sentence form, for the add-step picker.
        phrases: phraseForms(ctx.cwd),
        categories: categoryNames(),
        // Each element type's declared plural, for the blocks (a plural shows in its own colour).
        plurals: Object.fromEntries(categoryNames().map((n) => [n, categoryWord(n)?.pluralWord ?? n])),
        // The project's own template functions, each with what it takes and gives.
        functions: Object.fromEntries(projectFunctions()),
        functionHelp: FUNCTION_HELP,
        queryFunctions: queryFunctionNames(),
        // The grammar's own words by kind: what the menus may offer.
        grammar: grammarWords(ctx.cwd),
        // The places a save may name (the save options that say where a value goes), as the menus offer them.
        savePlaces: offeredSavePlaces(ctx.cwd),
        // The grammar's units of time: each as written after a number, with its length in milliseconds.
        timeUnits: timeUnits(ctx.cwd),
        // What each word of the grammar is, from the registry of definitions: menus and tooltips show it.
        about: Object.fromEntries(
          definitionsHere(ctx.cwd, profileChain().at(-1))
            .filter((e) => stepKinds.has(e.kind))
            .map((e) => [e.key, e.about]),
        ),
        // The claims a check can make with a comparing word, and whether a value follows each.
        claims: claimWords(ctx.cwd),
        // How each comparison and relation word is written as a filter and as a claim: the writer's.
        forms: Object.fromEntries(wordFormsOf(stepEngine(ctx.cwd).compiled)),
        // The adverbs this writer emits, for the compare menu. The stored value stays the runner's.
        compare: compareWords(),
        // The members a thing on a page is found by (`whose label is …`): every element type's that take no name.
        whose: [
          ...new Set(
            categoryNames().flatMap((t) =>
              Object.entries(typeMembers(t)).flatMap(([name, m]) => (m.named ? [] : [name])),
            ),
          ),
        ],
        // The kinds of query operand (src/select/operands.ts): the query blocks' kinds.
        queryOperands: OPERANDS.map(({ pattern, ...k }) => ({
          ...k,
          pattern: pattern.source,
          flags: pattern.flags,
        })),
        paths: pathWords(ctx.cwd),
        // The sections a profile's entries name, each with its kind of definition (the registry's).
        // What a definition is made of: an element type's parts and bookkeeping, a value type's parts
        // (those a file holds, and those only code says). The editor draws exactly these.
        typeParts: typePartsHere(ctx.cwd),
        // The tag library in force a type or a value type picks its tags from (a hidden or locked tag
        // is PlayBlocks' own to give).
        tags: Object.entries(stepDefinitions(ctx.cwd).tags ?? {})
          .filter(([, d]) => !d.hidden && !d.locked)
          .map(([name, d]) => ({ name, about: d.about })),
        // The settings panel's rows: each setting's label, kind or choices, and group.
        settingRows: panelRows(),
        // The settings whose word alone stands for one part of their map (timeline: 'dense').
        settingWords: settingWords(),
        // The settings a line names (`the "waitTime" setting`), each with whether a line sets it, and the
        // verbs that change one.
        settingNames: settingNames(signalsHere(ctx.cwd)),
        settingVerbs: settingVerbs(ctx.cwd),
        // Every kind of definition in force, as it describes itself: its name for people, the tab
        // and group it is listed in, what one is made of (the form of a new one draws exactly these
        // parts), and whether one can be added or switched off. The profile editor reads only this.
        kinds: here.map(servedKind),
        // The option word of each kind of option a phrase may take, and what each of its words says (its
        // tags): one word stands in place of another that says the same sort of thing.
        optionKinds: Object.entries(KIND_LABELS).flatMap(([k, v]) =>
          v.option ? [[k, v.option, optionSorts(ctx.cwd, k)]] : [],
        ),
        // The quotes the grammar reads: a text in the first, any other value in the second.
        quotes: [QUOTES.text, QUOTES.value],
        // How two phrases of a line may be joined, as written: every way the grammar's step and
        // condition marks allow (a colon opens a block, so it joins nothing), its joiners in front of a
        // verb, and no mark at all.
        phraseJoins: [
          ...new Set([
            ...['mark.step', 'mark.cond'].flatMap((id) =>
              (TEMPLATES.find((t) => t.id === id)?.pattern ?? '').split('|').flatMap((alt) => {
                const toks = [...alt.matchAll(/'([^']+)'/g)].map((m) => m[1]);
                if (!toks.length)
                  return alt.includes('~Phrase') ? DEFINITIONS.joiners.map((j) => ` ${j} `) : [];
                if (toks.includes(':')) return [];
                // A comma or a semicolon sits against the phrase before it; anything else has a space.
                return [`${toks.map((x) => (/^[,;]$/.test(x) ? x : ` ${x}`)).join('')} `];
              }),
            ),
            ' ',
          ]),
        ].sort((a, b) => (a === ', then ' ? -1 : b === ', then ' ? 1 : 0)),
        // The prefixes a reference may name its source by (every source registered with the resolver).
        sources: [...(await later(() => import('../template/index.ts'))).SOURCES],
        // Every kind there is a name for, as a slot, a function's parameter and what it gives write it.
        slotKinds: kindNames(stepDefinitions(ctx.cwd)),
        // What a failure does, each way with the mode word in force that says it, and when a code
        // condition is true (the library's modes), in words.
        ifItFails: failureWays(stepEngine(ctx.cwd)),
        trueWhen: TRUE_WHEN,
        // The forms of the condition block, what a log block is, and what a repeat block's slot may be.
        ifForms: IF_FORMS,
        logTypes: LOG_TYPES,
        repeatSlots: REPEAT_SLOTS,
        // How a line that runs a flow, a test or a service call writes each of its parts, by its verb.
        runWords: runWords(stepEngine(ctx.cwd)),
        // What a whenever line watches for: each moment's words, template tag, hook and what it takes.
        wheneverOn: WHENEVER_ON,
        // What an audit covers (the audit module's categories).
        auditCategories: AUDIT_CATEGORIES,
        typeMeta: UNDRAWN,
        // What a member of either is made of.
        memberParts: MEMBER_PARTS,
        valueParts: VALUE_PARTS,
        valueCodeParts: VALUE_CODE_PARTS,
      };
    }),
});

/** The signals looked for in the project; PlayBlocks' own where its settings do not read (the settings panel says why). */
function signalsHere(cwd: string): ReturnType<typeof effectiveSignals> {
  try {
    return effectiveSignals(runSettings(cwd).signals);
  } catch {
    return effectiveSignals();
  }
}

/** The verbs that change a setting from a line on: what the member says may be done to it, of a step's. */
const settingVerbs = (cwd: string): readonly string[] => {
  const held = stepDefinitions(cwd).members?.find((w) => w.key === 'setting')?.held;
  return held?.changesOf?.[held.alone ?? ''] ?? held?.changes ?? [];
};

/** The places a save may name in the project's grammar, without those a tag keeps out of the menus. */
function offeredSavePlaces(cwd: string): string[] {
  const off = wordsOffMenus(stepDefinitions(cwd));
  return savePlaces(cwd).filter((w) => !off.has(w));
}

/** What each option word of a kind says, by its tags in the project's grammar. */
const optionSorts = (cwd: string, kind: string): Record<string, string> =>
  Object.fromEntries(
    stepEngine(cwd).defs.words.flatMap((w) => (w.kind === kind ? [[w.key, (w.tags ?? []).join(' ')]] : [])),
  );

/** The words of the project's grammar by kind, without those a tag keeps out of the menus. */
function grammarWords(cwd: string): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  const defs = stepEngine(cwd).defs;
  const off = wordsOffMenus(stepDefinitions(cwd));
  for (const w of defs.words) if (!off.has(w.key)) (out[w.kind] ??= []).push(w.key);
  for (const k of Object.keys(out)) out[k].sort();
  return out;
}

/**
 * The claims a check can make with a comparing word, asked of the grammar in force: each claim verb
 * and order word in the form it takes after one thing, kept when the reader reads it as a claim, with
 * whether a value follows it; a claim that stands alone also in its negated form.
 */
function claimWords(cwd: string): { claim: string; takes: boolean }[] {
  const engine = stepEngine(cwd);
  const forms = wordFormsOf(engine.compiled);
  const off = wordsOffMenus(stepDefinitions(cwd));
  // Said of a thing or of a value: a claim is one the reader reads after either.
  const reads = (claim: string) =>
    ['the Element', '"1"'].some((subject) => readLine(engine, `ensure ${subject} ${claim}`).ok);
  const out: { claim: string; takes: boolean }[] = [];
  for (const w of engine.defs.words) {
    if ((w.kind !== 'claimverb' && w.kind !== 'order') || off.has(w.key)) continue;
    const f = forms.get(w.key);
    const claim = f?.one ?? w.key;
    if (reads(`${claim} "2"`)) out.push({ claim, takes: true });
    else if (reads(claim)) {
      out.push({ claim, takes: false });
      const negated = `does not ${f?.many ?? w.key}`;
      if (reads(negated)) out.push({ claim: negated, takes: false });
    }
  }
  return out;
}

const settingsShowOp = defineOp({
  name: 'settings.show',
  group: 'setup',
  summary:
    "PlayBlocks' default settings, the master block's (the root profile, the project's settings for everything: profiles/default/profile.ts), the launch block's rows (each setting's value before any test, the layer it came from: master, a named profile, environment, Workbench, and the reference that gives it), and help for each (the settings panel)",
  example: 'npx playblocks settings.show',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run: (_i, ctx) => ({
    defaults: SETTINGS_DEFAULTS,
    project: masterSettings(ctx.cwd),
    file: MASTER_FILE,
    launch: launchRows(ctx.cwd),
    help: Object.fromEntries(settingEntries().map((e) => [e.key, e.about])),
    // Run-wide settings: the root profile and the launch block only, never a block.
    runWide: refused('block'),
    // The settings whose value is never a reference.
    noReference: refused('reference'),
    // Settings blocks of the project's own, and the built-in ones.
    blocks: (() => {
      try {
        return settingsBlocks(ctx.cwd);
      } catch (e) {
        return [{ key: 'error', name: (e as Error).message, fields: {} }];
      }
    })(),
    // PlayBlocks' default whenever rows: what each is and whether it is on by default.
    rows: Object.fromEntries(
      Object.entries(DEFAULT_ROWS).map(([n, r]) => {
        const item = [
          ...Object.values(SETTINGS_DEFAULTS.hooks).flatMap((m) => Object.entries(m ?? {})),
          ...Object.entries(SETTINGS_DEFAULTS.triggers),
        ].find(([k]) => k === n)?.[1] as { off?: true } | undefined;
        return [n, { about: r.about, default: item?.off ? 'off' : 'on' }];
      }),
    ),
  }),
});

const settingsNetworkOp = defineOp({
  name: 'settings.network',
  group: 'setup',
  summary:
    'The network doctor: which proxy and certificates are used and where they came from, certificates expiring soon, machine-wide variables that quietly override the project, and (with --reach) whether the proxy and each target answer',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    targets: { type: 'strings', pos: 0, desc: 'URLs to try through the proxy (with --reach)' },
    reach: { type: 'boolean', desc: 'reach out: try the proxy and each target (off: only local checks)' },
  },
  async run(i: { targets?: string[]; reach?: boolean }, ctx) {
    const st = runSettings(ctx.cwd).network;
    const lines = await networkDoctor(st, { cwd: ctx.cwd, targets: i.targets, reach: i.reach });
    return { ok: !lines.some((l) => l.level === 'error'), lines };
  },
});

const profileLearnOp = defineOp({
  name: 'profile.learn',
  group: 'profiles',
  summary:
    "Learn an app's structure from snapshots of its screens: which attributes are unique and stable, in which environments each was seen (a test ID seen only in dev is unsafe for QA), and its repeating groups and Sections. Written on the app's profile block (profiles/<App>/profile.ts): attributes.trust and attributes.distrust (an ordinary setting; an attribute the person already placed stays where it is), the evidence under learned:, merged with what was learned before",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    files: { type: 'strings', required: true, pos: 0, desc: 'snapshot files (JSON, or a stored frame)' },
    app: { type: 'string', required: true, desc: 'the app, and its profile folder profiles/<App>/' },
    env: {
      type: 'string',
      required: true,
      desc: 'the environment the snapshots came from (dev, qa, prod...)',
    },
  },
  async run(i: { files: string[]; app: string; env: string }, ctx) {
    const { learnStructure, loadSnapshot, mergeFindings } = await later(() => import('../snapshot/index.ts'));
    const { writeLearned } = await later(() => import('./profiles.ts'));
    const shots = i.files.map((f) => ({ snap: loadSnapshot(f, ctx.cwd), env: i.env }));
    const old = profileSettings(ctx.cwd, i.app).learned as Parameters<typeof mergeFindings>[0] | undefined;
    const merged = mergeFindings(old, learnStructure(shots));
    const w = writeLearned(ctx.cwd, i.app, merged);
    const attrs = w.settings.attributes as { trust: string[]; distrust: string[] };
    return {
      file: w.file,
      environments: merged.environments,
      trust: attrs.trust,
      distrust: attrs.distrust,
      attributes: merged.attributes.map((a) => `${a.key}: ${a.verdict} (${a.why})`),
      groups: merged.groups.length,
      sections: merged.sections.length,
    };
  },
});

// Profiles as folders.
export const profileListOp = defineOp({
  name: 'profile.list',
  group: 'profiles',
  summary:
    'The profiles of the project (a folder under profiles/ with a profile.ts; a nested one as Pega/Claims): what each includes, how much it defines and its open clashes (two includes defining one type, unsettled on its settings block)',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {},
  async run(_i: Record<string, never>, ctx) {
    const { includeName } = await later(() => import('../element-types/index.ts'));
    return profileFolders(ctx.cwd).map((n) => {
      const f = readProfileFolder(ctx.cwd, n)!;
      let clashes: unknown[] = [];
      let error: string | undefined;
      try {
        clashes = showProfile(ctx.cwd, n).clashes;
      } catch (e) {
        error = (e as Error).message;
      }
      return {
        name: n,
        includes: f.includes.map(includeName),
        ordered: !!f.ordered,
        winners: f.winners ?? {},
        own: definitionsOf(ctx.cwd, n).length,
        clashes,
        ...(error ? { error } : {}),
      };
    });
  },
});

export const profileShowOp = defineOp({
  name: 'profile.show',
  group: 'profiles',
  summary:
    'A profile with its includes resolved: every element type it puts in force and where it came from (its own, an included folder, a built-in profile), the clashes its settings block has not settled, and notes for the upgrade check',
  example: 'npx playblocks profile.show Pega',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { name: { type: 'string', required: true, pos: 0, desc: 'the profile folder' } },
  async run(i: { name: string }, ctx) {
    const r = showProfile(ctx.cwd, i.name);
    return {
      name: r.name,
      types: r.types.map((t) => ({ type: t.name, from: t.from.join(' > '), file: t.file })),
      clashes: r.clashes,
      notes: r.notes,
    };
  },
});

export const profileSettleOp = defineOp({
  name: 'profile.settle',
  group: 'profiles',
  summary:
    "Settle a clash between a profile's includes on its settings block: a winner for one type (--type Field --winner Pega; no winner removes the line), or --ordered to let the includes list's order decide",
  example: 'npx playblocks profile.settle Claims --type Field --winner Pega',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the profile folder' },
    type: { type: 'string', desc: 'the element type in clash' },
    winner: { type: 'string', desc: 'the include that wins for it (a folder name or builtin:<name>)' },
    ordered: { type: 'boolean', desc: "the includes list's order sets priority" },
  },
  async run(i: { name: string; type?: string; winner?: string; ordered?: boolean }, ctx) {
    if (!i.type && i.ordered === undefined)
      throw new PbError('E_INPUT', 'say how to settle it: --type <Type> --winner <include>, or --ordered');
    const { settleProfile } = await later(() => import('./profiles.ts'));
    const w = settleProfile(ctx.cwd, i.name, i);
    return { ...w, clashes: showProfile(ctx.cwd, i.name).clashes };
  },
});

export const profileIncludeOp = defineOp({
  name: 'profile.include',
  group: 'profiles',
  summary:
    'Include another profile folder or a built-in profile (builtin:pega) in a profile: by reference (a line on its settings block, a built-in profile pinnable with --version), or --copy (its types written into the profile, a file each, saying where they came from)',
  example: 'npx playblocks profile.include Claims Pega',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the profile folder (made when missing)' },
    from: { type: 'string', required: true, pos: 1, desc: 'a profile folder name or builtin:<name>' },
    copy: { type: 'boolean', desc: 'copy its types in instead of referring to it' },
    version: { type: 'string', desc: 'pin a built-in profile reference to this PlayBlocks version' },
  },
  async run(i: { name: string; from: string; copy?: boolean; version?: string }, ctx) {
    const { includeInProfile } = await later(() => import('./profiles.ts'));
    return includeInProfile(ctx.cwd, i.name, i.from, i);
  },
});

export const profileLocaleOp = defineOp({
  name: 'profile.locale',
  group: 'profiles',
  summary:
    "Read or set a profile's locale (us, ca, uk, au, eu or none): how dates, numbers and money are written",
  example: 'npx playblocks profile.locale default us',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: {
      type: 'string',
      pos: 0,
      desc: "the profile folder (the project's default profile when left out)",
    },
    locale: {
      type: 'string',
      pos: 1,
      desc: 'the locale to set: us, ca, uk, au, eu or none; left out, the locale is read',
    },
  },
  async run(i: { name?: string; locale?: string }, ctx) {
    const { profileLocale } = await later(() => import('./profiles.ts'));
    return profileLocale(ctx.cwd, i.name || 'default', i.locale);
  },
});

// The effective view of a profile.
const profileEffectiveOp = defineOp({
  name: 'profile.effective',
  group: 'profiles',
  summary:
    "A profile's full effective state: every definition in force there, of every kind a profile may define, each as its parts, the layer it comes from (own or inherited) and the ones it stands over; one the profile switches off has no value, and one that is not in force since something is wrong with it is under refused, with why",
  example: "npx playblocks profile.effective Pega --kind 'element type' --inherited",
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the profile folder (nested: Pega/Claims)' },
    kind: {
      type: 'string',
      desc: 'only this kind, by its id or the name people say (element type, shortcut …)',
    },
    inherited: { type: 'boolean', desc: 'only inherited entries (false: only its own)' },
  },
  async run(i: { name: string; kind?: string; inherited?: boolean }, ctx) {
    const { effectiveProfile } = await later(() => import('./effective.ts'));
    const { refused, ...v } = withoutWrong(ctx.cwd, () => {
      loadDefinitions(ctx.cwd);
      return effectiveProfile(ctx.cwd, i.name);
    });
    return {
      ...v,
      ...(refused.length
        ? {
            refused: refused.map(({ own, error }) => ({
              kind: own.kind,
              key: own.key,
              file: own.file,
              why: error.message,
            })),
          }
        : {}),
      entries: v.entries.filter(
        (e) => (!i.kind || e.kind === kindId(i.kind)) && (i.inherited === undefined || e.own !== i.inherited),
      ),
    };
  },
});

/** What a profile exported from some layers does not hold, a line each: a run under it has it no more. */
function leftOut(
  cwd: string,
  layers: DefinitionLayer[],
  held: HeldDefinition[],
  given: Record<string, unknown>,
): string[] {
  const ofBlocks = layers.flatMap(({ profile }) => {
    const { includes: _i, ordered: _o, winners: _w, ...settings } = profileSettings(cwd, profile);
    const keys = Object.keys(settings).filter((k) => !(k in given));
    const lines = kinds().flatMap((k) => k.keeps?.lines?.(cwd, profile) ?? []);
    const block = `profiles/${profile}/profile.ts`;
    return [
      ...(keys.length ? [`${block}: its settings (${keys.join(', ')})`] : []),
      ...lines.map(({ key }) => `${block}: ${key}`),
    ];
  });
  const waiting = layers
    .flatMap((l) => l.waiting)
    .map((d) => `${d.file}: in force only while ${String(d.parts.while)}, which does not hold here now`);
  const under = held.flatMap(({ own, above }) =>
    own.parts.while !== undefined && above?.own.path
      ? [`${above.own.file}: what is in force while ${String(own.parts.while)} does not hold`]
      : [],
  );
  return [...ofBlocks, ...waiting, ...under];
}

/**
 * A profile's resolved view written as a standalone profile: every entry in force that is not
 * PlayBlocks' own, copied into a new profile folder with where it came from kept as a note. The new
 * profile then reads alone: it needs none of the profiles it was resolved from.
 */
const profileExportOp = defineOp({
  name: 'profile.export',
  group: 'profiles',
  summary:
    "A profile's resolved view as a standalone profile (profiles/<to>/), each definition with where it was copied from; what is not in it (the profiles' settings, a definition whose `while` does not hold now) is listed under left",
  example: 'npx playblocks profile.export Pega/Claims --to Claims-standalone',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: {
      type: 'string',
      required: true,
      pos: 0,
      desc: 'the profile (default: the project)',
    },
    to: { type: 'string', required: true, desc: 'the new profile' },
    settings: { type: 'json', desc: "a block's resolved settings, kept in the new profile" },
    origin: { type: 'json', desc: 'where each setting came from (key: block or layer)' },
  },
  async run(
    i: { name: string; to: string; settings?: Record<string, unknown>; origin?: Record<string, string> },
    ctx,
  ) {
    const { effectiveProfile } = await later(() => import('./effective.ts'));
    if (!/^[A-Za-z0-9][\w .-]*$/.test(i.to) || i.to.endsWith('.'))
      throw new PbError(
        'E_INPUT',
        `not a profile name for the export: ${i.to} (one folder at the top of profiles/)`,
      );
    const dir = join(ctx.cwd, 'profiles', i.to);
    if (existsSync(dir)) throw new PbError('E_INPUT', `the profile ${i.to} is already there`);
    needDefinitions(ctx.cwd);
    const v = effectiveProfile(ctx.cwd, i.name);
    // What a run stops at is mended before it is copied.
    if (v.refused.length) throw v.refused[0].error;
    // What PlayBlocks ships (and its built-in profiles) stays PlayBlocks': only the project's go, the
    // innermost of each name, worked out over the ones above.
    const layers = layersOf(ctx.cwd, v.chain);
    const held = innermost(layers).filter((h) => h.own.path);
    // A block's resolved settings (its own and what it inherits), each with where it came from.
    const parts: string[] = [];
    if (i.settings && Object.keys(i.settings).length) {
      const { checkSettings } = await later(() => import('../settings/index.ts'));
      checkSettings(i.settings, `the settings exported to ${i.to}`);
      for (const [k, val] of Object.entries(i.settings))
        parts.push(
          `  // from ${i.origin?.[k] ?? 'the block'}\n  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`}: ${sourceOf(val, '  ')},`,
        );
    }
    mkdirSync(dir, { recursive: true });
    const written: string[] = [];
    try {
      const pf = join(dir, 'profile.ts');
      const head = [
        `// ${i.to}: the resolved view of ${i.name === 'default' ? 'the project' : `the profile ${i.name}`}, as a standalone profile.`,
        '// Each definition says where it was copied from; the profile reads alone, without the ones it was resolved from.',
      ].join('\n');
      writeFileSync(
        pf,
        `${head}\nimport { profile } from 'playblocks';\n\nexport default profile(${parts.length ? `{\n${parts.join('\n')}\n}` : '{}'});\n`,
      );
      written.push(relativePosix(ctx.cwd, pf));
      profilesChanged();
      const known = new Map(kindsHere(ctx.cwd, v.chain).map((k) => [k.id, k]));
      written.push(
        ...writeDefinitions(
          ctx.cwd,
          i.to,
          held.map((h) => ({
            kind: known.get(h.kind)!,
            key: h.key,
            parts: h.parts ? { ...heldParts(h), copied: copiedFrom(h.through?.at(-1) ?? h.profile) } : 'off',
            code: codeOf(h),
          })),
        ),
      );
    } catch (e) {
      rmSync(dir, { recursive: true, force: true });
      profilesChanged();
      throw new PbError('E_INPUT', `not exported: ${(e as Error).message}`);
    }
    const left = leftOut(ctx.cwd, layers, held, i.settings ?? {});
    return {
      profile: i.to,
      from: i.name,
      entries: held.length,
      ...(left.length ? { left } : {}),
      ...(i.settings ? { settings: Object.keys(i.settings).length } : {}),
      files: written,
    };
  },
});

const profileNewOp = defineOp({
  name: 'profile.new',
  group: 'profiles',
  summary:
    'Make a new, empty project profile: the folder profiles/<name>/ with its settings block, profile.ts (nested: Pega/Claims makes it inside Pega)',
  example: 'npx playblocks profile.new Pega/Claims',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the profile name (nested: Pega/Claims)' },
  },
  async run(i: { name: string }, ctx) {
    const { makeProfile } = await later(() => import('./profiles.ts'));
    const segs = i.name.split('/');
    if (segs.some((s) => !/^[A-Za-z0-9][\w .-]*$/.test(s) || s.endsWith('.')))
      throw new PbError('E_INPUT', `not a profile name: ${i.name}`, {
        possibleCause:
          'the name may hold a character a profile name may not: letters, digits, spaces, dots, dashes and underscores; nested ones are joined by "/"',
      });
    const dir = join(ctx.cwd, 'profiles', ...segs);
    if (profileDir(ctx.cwd, i.name)) throw new PbError('E_INPUT', `the profile ${i.name} is already there`);
    if (segs.length > 1) needProfile(ctx.cwd, segs.slice(0, -1).join('/'));
    makeProfile(ctx.cwd, i.name);
    return { name: i.name, folder: relativePosix(ctx.cwd, dir), file: `profiles/${i.name}/profile.ts` };
  },
});

const profileGrammarOp = defineOp({
  name: 'profile.grammar',
  group: 'profiles',
  summary:
    "A profile's own words, templates, word kinds and word tags, what each word means there and which it switches off, each with its file (define(<kind>, <name>, { … }) in the profile's folder, inherited by the profiles inside it). defs.add, defs.copy and defs.change write them",
  example: 'npx playblocks profile.grammar Pega',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    name: {
      type: 'string',
      required: true,
      pos: 0,
      desc: "the profile (nested: Pega/Claims); default for the project's own",
    },
  },
  run(i: { name: string }, ctx) {
    needProfile(ctx.cwd, i.name);
    const chain = chainTo(ctx.cwd, i.name);
    const kindsOfWords = new Set(kindsHere(ctx.cwd, chain).flatMap((k) => (k.layer ? [k.id] : [])));
    const own = (layersOf(ctx.cwd, chain).at(-1)?.held ?? []).filter(
      (h) => kindsOfWords.has(h.kind) || ['template', 'word kind', 'tag'].includes(h.kind),
    );
    return {
      profile: i.name,
      chain,
      definitions: own.map((h) => ({
        kind: h.kind,
        key: h.key,
        ...(h.parts ? { parts: h.own.parts } : { off: true }),
        file: h.own.file,
      })),
    };
  },
});

// The built-in profile tree.
export const profileTreeOp = defineOp({
  name: 'profile.tree',
  group: 'profiles',
  summary:
    'The built-in profile tree: global, then browser (a profile per browser, the platform profiles under it) and desktop (Windows, Mac, Linux), each with its name prefixes, the consonant-pair pattern, name attributes and the unknown-type fallback; the branch in force is marked',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    at: {
      type: 'string',
      pos: 0,
      desc: 'show the branch for a place: chromium, firefox, webkit, windows, mac, linux',
    },
  },
  async run(i: { at?: string }) {
    const { activeBranch, chainOf, describeTree, PACKS, profileTree, treeList, treeValue } = await later(() =>
      later(() => import('../element-types/index.ts')),
    );
    const branch = i.at ? chainOf(i.at) : activeBranch();
    return {
      branch,
      lines: describeTree(Object.keys(PACKS)),
      nodes: profileTree(),
      inForce: {
        prefixes: treeList('prefixes', branch),
        prefixPattern: treeValue('prefixPattern', branch) ?? false,
        nameAttributes: treeList('nameAttributes', branch),
        unknownTypes: treeValue('unknownTypes', branch) ?? 'off',
      },
    };
  },
});

export const profileMapOp = defineOp({
  name: 'profile.map',
  group: 'profiles',
  summary:
    "The profile builder's catalog map: the default type catalog mapped onto an app from snapshots of its screens (per type: found and matched by the built-in, overridden by the profile or project with evidence, or not present; proposed new types), saved as a block in profiles/<App>/catalog-map.ts. --again reruns it on the same snapshots (what the upgrade check does) and lists what changed",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    app: { type: 'string', required: true, pos: 0, desc: 'the app, and its profile folder profiles/<App>/' },
    files: { type: 'strings', pos: 1, desc: 'snapshot files (JSON, or a stored frame)' },
    again: { type: 'boolean', desc: 'rerun on the snapshots of the last map and list what changed' },
  },
  async run(i: { app: string; files?: string[]; again?: boolean }, ctx) {
    const { loadSnapshot, mapCatalog, mapChanges } = await later(() => import('../snapshot/index.ts'));
    const { ensureProfile, readCatalogMap, writeCatalogMap } = await later(() => import('./profiles.ts'));
    const dirName = profileFolders(ctx.cwd).find((n) => n.toLowerCase() === i.app.toLowerCase()) ?? i.app;
    const before = readCatalogMap(ctx.cwd, dirName);
    const files = i.again ? ((before?.snapshots as string[] | undefined) ?? []) : (i.files ?? []);
    if (!files.length)
      throw new PbError(
        'E_INPUT',
        i.again ? `no earlier map for "${i.app}" to rerun` : 'give the snapshot files',
        {
          possibleCause: `the snapshot files may be missing (playblocks profile map ${i.app} shots/home.json shots/list.json)`,
        },
      );
    needDefinitions(ctx.cwd);
    const was = profileFolders(ctx.cwd).includes(dirName);
    if (was) ensureProfile(dirName, ctx.cwd);
    try {
      const map = mapCatalog(files.map((f) => loadSnapshot(f, ctx.cwd)));
      const changes = before ? mapChanges(before as never, map) : [];
      // Plain values only: undefined fields are dropped (the block's header holds plain values).
      const plain = JSON.parse(
        JSON.stringify({
          ...map,
          made: new Date().toISOString(),
          snapshots: files,
          ...(changes.length ? { changes } : {}),
        }),
      );
      const file = writeCatalogMap(ctx.cwd, dirName, plain);
      const count = (st: string) => map.types.filter((t) => t.status === st).length;
      return {
        file: relativePosix(ctx.cwd, file),
        screens: map.screens,
        default: count('default'),
        overridden: map.types
          .filter((t) => t.status === 'overridden')
          .map((t) => `${t.type}: ${t.elements} found, built-in ${t.builtIn}, both ${t.agree?.both}`),
        unsure: map.types.filter((t) => t.status === 'unsure').map((t) => t.type),
        notPresent: count('not present'),
        proposed: map.proposed.map(
          (p) => `${p.name} (on ${p.builtOn}): ${p.query}, ${p.elements} on ${p.screens} screens`,
        ),
        ...(i.again ? { changes } : {}),
      };
    } finally {
      if (was) ensureProfile('', ctx.cwd);
    }
  },
});

/**
 * The upgrade check as its own command: opt-in, for agents and the Workbench, never
 * part of a plain run. Lists what changed in the built-in types and built-in profiles since the
 * project last checked, finds the tests that use them, reruns each profile's catalog map and only
 * those tests, and reports; the baseline (pb_settings/upgrade.ts) then moves on.
 */
export const upgradeCheckOp = defineOp({
  name: 'upgrade.check',
  group: 'setup',
  summary:
    "After a PlayBlocks upgrade: list what changed in the built-in element types and built-in profiles since the project last checked (pb_settings/upgrade.ts), find the tests that use them, rerun each profile's catalog map on its own snapshots (profile map --again) and only those tests, and report. A tool, never part of a plain run; warnings only. The first check records the baseline",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    run: {
      type: 'boolean',
      default: true,
      desc: 'rerun the tests that use what changed (--no-run lists them only)',
    },
    keep: { type: 'boolean', desc: 'keep the baseline where it is (check again later against the same one)' },
  },
  async run(i: { run?: boolean; keep?: boolean }, ctx) {
    const { upgradeCheck } = await later(() => import('./upgrade.ts'));
    return upgradeCheck(ctx.cwd, {
      run: i.run,
      keep: i.keep,
      runTests: async (files) => {
        const { runTests } = await later(() => import('../config/index.ts'));
        const s = await runTests(ctx.cwd, { files });
        return { passed: s.passed, failed: s.failed, skipped: s.skipped, failures: s.failures };
      },
      rerunMap: async (profile) =>
        ((await profileMapOp.run({ app: profile, again: true }, ctx)) as { changes?: string[] }).changes,
    });
  },
});

export const reportCoverageOp = defineOp({
  name: 'report.coverage',
  group: 'running',
  summary:
    "Make a PlayBlocks coverage report (the agents' guide, coverage-report): the structured part from the profile builder's catalog maps, every app word scrubbed into placeholders; refused while it holds a URL, host, e-mail, address, long number, a deny-list name (--deny, or coverage-deny.txt) or page text. Writes coverage-report/coverage-report.yaml and notes.md for the person to read and post by hand; uploads nothing",
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    profiles: {
      type: 'strings',
      pos: 0,
      desc: 'the profiles (apps) to report on; default: every one with a catalog map',
    },
    deny: {
      type: 'strings',
      desc: "the company's and product's names, never to appear (added to coverage-deny.txt's)",
    },
    out: { type: 'string', desc: 'the folder to write (default coverage-report)' },
    browsers: { type: 'strings', desc: 'the browsers the app was mapped in (default chromium)' },
  },
  async run(i: { profiles?: string[]; deny?: string[]; out?: string; browsers?: string[] }, ctx) {
    const { makeCoverageReport } = await later(() => import('./coveragereport.ts'));
    const r = makeCoverageReport(ctx.cwd, i);
    if (r.refused?.length)
      throw new PbError(
        'E_INPUT',
        `the coverage report was not written: it still holds ${r.refused.join('; ')}`,
        {
          possibleCause:
            'the profile definitions may still hold what it names (renaming or removing it, or adding the word to the deny list to see where it comes from, lets report coverage run again)',
          candidates: r.refused,
        },
      );
    return {
      ...r,
      next: 'read both files yourself, then post them by hand to a "Coverage report" issue on the PlayBlocks repository',
    };
  },
});

/** A settings map with one value set at a dotted key (one entry of a map setting, or appended to a list). */
function withSetting(
  s: Record<string, unknown>,
  key: string,
  value: unknown,
  how: { entry?: string; append?: boolean },
): Record<string, unknown> {
  const out = structuredClone(s);
  const path = key.split('.');
  let at = out;
  for (const seg of path.slice(0, -1)) {
    const next = at[seg];
    at = (at[seg] = next && typeof next === 'object' && !Array.isArray(next) ? next : {}) as Record<
      string,
      unknown
    >;
  }
  const last = path.at(-1)!;
  if (how.entry !== undefined) {
    const map = at[last];
    at[last] = { ...(map && typeof map === 'object' && !Array.isArray(map) ? map : {}), [how.entry]: value };
  } else if (how.append) at[last] = [...(Array.isArray(at[last]) ? (at[last] as unknown[]) : []), value];
  else at[last] = value;
  return out;
}

const profileRowsOp = defineOp({
  name: 'profile.rows',
  group: 'profiles',
  summary:
    "The whenever lines a profile's body holds (default: the root profile): its standalone rows, which reach wherever the profile is in force, each as the grammar reads it",
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    name: { type: 'string', pos: 0, default: 'default', desc: 'the profile (default: the root profile)' },
  },
  async run(i: { name?: string }, ctx) {
    const { profileRows } = await later(() => import('../settings/index.ts'));
    return {
      profile: i.name ?? 'default',
      rows: profileRows(ctx.cwd, i.name ?? 'default', (line) => {
        try {
          return parseSentence(line).actions[0]?.whenever;
        } catch {
          return undefined;
        }
      }),
    };
  },
});

const settingsSetOp = defineOp({
  name: 'settings.set',
  group: 'setup',
  summary: `Write the settings of a settings block: the master block's (${MASTER_FILE}, its header; its body is kept) or, with --profile, a profile's (profiles/<name>/profile.ts; how the profile is made is kept). The whole map, as the panel shows it; or one setting with --key and --value, keeping the rest`,
  example: 'npx playblocks settings.set --key dialogWait --value 5000 --profile Pega',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    settings: { type: 'json', pos: 0, desc: 'the whole map of settings' },
    key: {
      type: 'string',
      desc: 'one setting instead, dotted for a nested one (focus.normal, level.hardFailure)',
    },
    entry: { type: 'string', desc: 'with --key: one entry of a map setting (a signal, a trigger)' },
    append: { type: 'boolean', desc: 'with --key: add the value to the end of a list setting' },
    value: { type: 'json', desc: 'with --key: its value' },
    unset: {
      type: 'boolean',
      desc: 'with --key: take the setting (or its --entry) off this block, so the value from above is in force',
    },
    profile: {
      type: 'string',
      desc: "a profile folder (nested: Pega/Claims): its settings block; the master block's otherwise",
    },
  },
  async run(
    i: {
      settings?: SettingsPatch;
      key?: string;
      entry?: string;
      append?: boolean;
      value?: unknown;
      unset?: boolean;
      profile?: string;
    },
    ctx,
  ) {
    if (!i.settings && !i.key)
      throw new PbError('E_INPUT', 'settings.set needs the settings map, or --key and --value');
    const inProfile = !!i.profile && i.profile !== 'default';
    const { writeProfileSettings } = await later(() => import('./profiles.ts'));
    // A part of the root profile that says what it defines (verbs, shortcuts, causes …) is written on
    // its header beside the settings, the rest of the header kept.
    if (!inProfile && i.key && PROFILE_PARTS.includes(i.key.split('.')[0])) {
      const header = readMaster(ctx.cwd).header;
      const next = i.unset
        ? withoutSetting(header, i.key, i.entry)
        : withSetting(header, i.key, i.value, { entry: i.entry, append: i.append });
      checkSettings(splitProfile(next as Record<string, unknown>).settings, MASTER_FILE);
      const file = writeMasterHeader(ctx.cwd, next as Record<string, unknown>);
      return { file, project: masterSettings(ctx.cwd) };
    }
    const current = (): Record<string, unknown> => {
      if (!inProfile) return masterSettings(ctx.cwd) as Record<string, unknown>;
      const { includes: _i, ordered: _o, winners: _w, ...rest } = profileSettings(ctx.cwd, i.profile!);
      return rest;
    };
    const next = (
      i.key && i.unset
        ? withoutSetting(current(), i.key, i.entry)
        : i.key
          ? withSetting(current(), i.key, i.value, { entry: i.entry, append: i.append })
          : i.settings
    ) as Record<string, unknown>;
    if (inProfile) {
      const r = writeProfileSettings(ctx.cwd, i.profile!, next);
      return { file: r.file, profile: i.profile, settings: r.settings };
    }
    const file = writeMasterSettings(next as SettingsPatch, ctx.cwd);
    return { file, project: masterSettings(ctx.cwd) };
  },
});

/** A settings map without one setting (dotted for a nested one) or one entry of a map setting. */
function withoutSetting(current: Record<string, unknown>, key: string, entry?: string) {
  const next = structuredClone(current);
  const path = [...key.split('.'), ...(entry ? [entry] : [])];
  let at: Record<string, unknown> | undefined = next;
  for (const k of path.slice(0, -1)) {
    const v: unknown = at?.[k];
    at = v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : undefined;
  }
  const last = path.at(-1)!;
  if (!at || !(last in at)) throw new PbError('E_NOT_FOUND', `this block does not set ${path.join('.')}`);
  delete at[last];
  // A map left empty goes too: the block says nothing of it.
  for (let k = path.length - 1; k > 0; k--) {
    let parent: Record<string, unknown> = next;
    for (const p of path.slice(0, k - 1)) parent = parent[p] as Record<string, unknown>;
    const v = parent[path[k - 1]];
    if (v && typeof v === 'object' && !Array.isArray(v) && !Object.keys(v).length) delete parent[path[k - 1]];
    else break;
  }
  return next;
}

const categoriesListOp = defineOp({
  name: 'categories.list',
  group: 'sentences',
  summary: 'Every element category with its query, where it looks (here or anywhere) and where it comes from',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  async run(_i, ctx) {
    loadDefinitions(ctx.cwd);
    return categoryList().map((c) => {
      const b = builtinCategory(c.name);
      return { ...c, ...(b ? { builtIn: { query: categoryQuery(b), where: b.where ?? 'here' } } : {}) };
    });
  },
});

/** The name PlayBlocks' own definitions are asked for by, where a profile is named. */
const SHIPPED = 'PlayBlocks';

export const categoriesShowOp = defineOp({
  name: 'categories.show',
  group: 'sentences',
  summary:
    "One element type as its definition block: what it is, its names and plurals, routes, comparison words, variants, settings, and whether it is built in or the project's; one that is refused as it is written, with why (refused)",
  example: 'npx playblocks categories.show Picker',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    name: { type: 'string', required: true, pos: 0 },
    profile: {
      type: 'string',
      desc: "the profile it is asked for in: its definition there (the profile's own, else the one it inherits); PlayBlocks for the shipped one",
    },
  },
  run(i: { name: string; profile?: string }, ctx) {
    const at = i.profile === SHIPPED ? undefined : (i.profile ?? profileChain().at(-1));
    const kind = kinds().find((k) => k.id === 'type')!;
    const written = writtenDefinition(ctx.cwd, at, kind, i.name);
    const { parts: definition = {}, refused } = written ?? {};
    // The variants left loose in its file, kept beside it and never used.
    const loose = (written?.parked ?? []).flatMap((p) => variantList(p.variants as Variants | undefined));
    const parked = loose.length ? { parked: loose } : {};
    if (refused) return { name: i.name, source: 'refused', refused, definition, ...parked };
    return underProfile(ctx.cwd, at === 'default' ? '' : at, () => {
      const d = typeDefinition(i.name);
      if (!d)
        throw new PbError('E_NOT_FOUND', `no element type "${i.name}"`, { candidates: categoryNames() });
      return { ...d, definition, ...parked };
    });
  },
});

const screenPicture = defineOp({
  name: 'screen.picture',
  group: 'pictures',
  summary:
    "A screen block's picture (as a data URL, scaled by the browser) and the elements its steps act on",
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: { name: { type: 'string', required: true, pos: 0 } },
  run: (i: { name: string }, ctx) => {
    const dir = screenDir(i.name, ctx.cwd);
    const pic = join(dir, 'screen.png');
    const els = join(dir, 'elements.json');
    return {
      name: i.name,
      picture: existsSync(pic) ? `data:image/png;base64,${readFileSync(pic).toString('base64')}` : null,
      // What each step's element was, as a person reads it (what tells it from others is the screen's own).
      elements: existsSync(els)
        ? Object.fromEntries(
            Object.entries(JSON.parse(readFileSync(els, 'utf8')) as Record<string, SavedElement>).map(
              ([k, { tag, role, name, box }]) => [k, { tag, role, name, box }],
            ),
          )
        : {},
    };
  },
});

/** Make a clip from a run: steps from..to kept as plain data in clips/<name>/. */
const clipMakeOp = defineOp({
  name: 'clip.make',
  group: 'pictures',
  summary:
    'Keep a stretch of a run (its pictures, the page it ended on, what was entered and changed) as a clip in clips/<name>/, for the step: check the clip "<name>"',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    run: { type: 'string', required: true, pos: 0, desc: 'a run (r1a2b) or a record id' },
    name: { type: 'string', required: true },
    from: { type: 'number', desc: 'first step (default 1)' },
    to: { type: 'number', desc: 'last step (default the last)' },
    closeness: { type: 'number', desc: 'how alike the check needs, 0 to 1 (default 0.8)' },
  },
  async run(i: { run: string; name: string; from?: number; to?: number; closeness?: number }, ctx) {
    const { makeClip } = await later(() => import('./clips.ts'));
    const { playblocksVersion } = await later(() => import('../remote/index.ts'));
    const r = makeClip(ctx.cwd, i.run, { ...i, version: playblocksVersion() });
    return { ...r, dir: relative(ctx.cwd, r.dir), step: `check the clip "${i.name}"` };
  },
});

const clipListOp = defineOp({
  name: 'clip.list',
  group: 'pictures',
  summary: "The project's clips (clips/<name>/clip.json)",
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  async run(_i, ctx) {
    const { listClips } = await later(() => import('./clips.ts'));
    return { clips: listClips(ctx.cwd) };
  },
});

export const ops: OpDef[] = [
  ...grammarCardOps,
  clipMakeOp,
  clipListOp,
  screenPicture,
  parseOp,
  phrasesOp,
  schemaOp,
  hintsOp,
  settingsAtOp,
  settingsShowOp,
  settingsSetOp,
  profileRowsOp,
  settingsNetworkOp,
  profileLearnOp,
  profileListOp,
  profileTreeOp,
  profileShowOp,
  profileSettleOp,
  profileIncludeOp,
  profileLocaleOp,
  profileEffectiveOp,
  profileExportOp,
  profileNewOp,
  profileGrammarOp,
  profileMapOp,
  upgradeCheckOp,
  reportCoverageOp,
  categoriesListOp,
  categoriesShowOp,
];

/**
 * What the one run block can run, read from the folders as
 * they are, with no running: calls (by app folder when they sit in one), apps and their flows, every
 * other file that defines a flow (wherever it is), and every test. Each item has the reference a run step takes ("path > name").
 */
const runTargetsOp = defineOp({
  name: 'targets',
  group: 'data',
  summary:
    'What a run step can run, read from the folders without running anything: calls, apps and their flows, flows, tests; each with the reference to write in run "..."',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run(_i, ctx) {
    const rel = (p: string) => relativePosix(ctx.cwd, p);
    const walk = (dir: string, keep: (f: string) => boolean, out: string[] = [], depth = 0): string[] => {
      if (!existsSync(dir) || depth > 5) return out;
      for (const n of readdirSync(dir).sort()) {
        if (n.startsWith('.') || n === 'node_modules' || n === 'playblocks-results') continue;
        const p = join(dir, n);
        if (statSync(p).isDirectory()) walk(p, keep, out, depth + 1);
        else if (keep(p)) out.push(p);
      }
      return out;
    };
    const calls = walk(join(ctx.cwd, 'data', 'calls'), (f) => /\.(ya?ml|json)$/.test(f))
      .concat(walk(join(ctx.cwd, 'calls'), (f) => /\.(ya?ml|json)$/.test(f)))
      .map((f) => ({ ref: rel(f), name: basename(f).replace(/\.(ya?ml|json)$/, '') }));
    const apps = appFolders(ctx.cwd).map((a) => ({
      app: a.name,
      flows: a.flowFiles.flatMap((f) => flowNamesIn(f).map((n) => ({ ref: `${rel(f)} > ${n}`, name: n }))),
      data: a.dataFiles.map(rel),
    }));
    const ofApps = new Set(appFolders(ctx.cwd).flatMap((a) => a.flowFiles.map((f) => resolve(f))));
    const flows = flowFiles(ctx.cwd, true)
      .filter((f) => !ofApps.has(resolve(f)))
      .flatMap((f) => flowNamesIn(f).map((n) => ({ ref: `${rel(f)} > ${n}`, name: n })));
    const tests = walk(
      ctx.cwd,
      (f) => /\.(spec|test)\.[cm]?[jt]s$/.test(f) && !f.includes(`${sep}src${sep}`),
    ).flatMap((f) => testTitlesIn(f).map((n) => ({ ref: `${rel(f)} > ${n}`, name: n })));
    return { calls, apps, flows, tests };
  },
});

ops.push(runTargetsOp);
// Remote machines: the machines list, its control, whole-run mode, the desktop scan.
ops.push(...machinesOps);
