import { networkDoctor } from '../config/index.ts';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { flowFiles } from './flows.ts';
import type * as YAMLTypes from 'yaml';
import { resetCatalog } from '../data/index.ts';
import { screenDir } from './screen.ts';
import type { Identity } from '../snapshot/index.ts';
import { settingsBlocks } from './settingsblocks.ts';
import { defineOp, type OpDef, PbError, lazyModule, servedKind } from '../registry/index.ts';

// Loaded on first use: importing PlayBlocks stays light.
const YAML = lazyModule<typeof YAMLTypes>('yaml');
import {
  builtinCategory,
  builtOn,
  categoryList,
  categoryNames,
  categoryQuery,
  categoryWord,
  catalogVersion,
  hasProjectCategory,
  TYPE_META,
  TYPE_PARTS,
  typeAsWritten,
  typeDefinition,
  type Variant,
} from '../element-types/index.ts';
import { DEFAULT_MODIFIER, pluralOf, VALUE_CODE_PARTS, VALUE_PARTS } from '../lexicon/index.ts';
import { failureWays, IF_FORMS, LOG_TYPES, REPEAT_SLOTS, TRUE_WHEN } from './modes.ts';
import { WHENEVER_ON } from './whenon.ts';
import { parseSentence, schema } from './grammar.ts';
import { compareWords, pathWords } from './adverbs.ts';
import {
  profileChain,
  savePlaces,
  stepDefinitions,
  stepEngine,
  timeUnits,
  typePartsHere,
  wordFormsOf,
} from './core.ts';
import { definitionsHere, kindsHere } from './defs.ts';
import { entrySections } from './kinds.ts';
import {
  DEFINITIONS,
  KIND_LABELS,
  phraseText,
  QUOTES,
  read as readLine,
  readPieces,
  TEMPLATES,
  WORDS,
  wordsOffMenus,
} from '../backbone/index.ts';
import { OPERANDS } from '../select/index.ts';
import { FUNCTION_HELP, queryFunctionNames } from '../template/index.ts';
import { FUNCTION_DEFS, PARAM_TYPES } from './blocks.ts';
import { loadActorFiles, loadSelectorFiles, loadTypes } from './session.ts';
import type { RefusedType } from './tags.ts';
import {
  launchRows,
  masterSettings,
  DEFAULT_ROWS,
  SETTINGS_DEFAULTS,
  AUDIT_CATEGORIES,
  runWide,
  settingEntries,
  panelRows,
  settingWords,
  type SettingsPatch,
  checkSettings,
  PROFILE_PARTS,
  splitProfile,
  writeMasterSettings,
} from '../settings/index.ts';
import { MASTER_FILE, readMaster, sourceOf, writeMasterHeader } from '../settings/index.ts';
import { machinesOps } from './machinesops.ts';
import { hintKinds, hintsFor } from './hints.ts';
import { appFolders, flowNamesIn, testTitlesIn } from './appfolders.ts';
import { grammarCardOps } from './grammarcard.ts';
import { relativePosix } from '../paths/index.ts';

const parseOp = defineOp({
  name: 'parse',
  group: 'sentences',
  summary: 'Show the plan of a reusable step sentence (phrases and actions)',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    sentence: { type: 'string', required: true, pos: 0 },
    phrases: { type: 'boolean', desc: 'the phrases only, each as the line says it' },
  },
  async run(i: { sentence: string; phrases?: boolean }, ctx) {
    await loadActorFiles(ctx.cwd);
    await loadSelectorFiles(ctx.cwd);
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
  },
});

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
      const how =
        o.match === 'regex'
          ? 'matches the pattern'
          : typeof o.match === 'string'
            ? o.match
            : o.exact
              ? 'whole text'
              : 'contains';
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
 * with that example. The phrases operation lists them and the Workbench's add-step picker offers them.
 */
export function phraseForms(cwd: string): { template: string; example: string; about: string }[] {
  const engine = stepEngine(cwd);
  return engine.defs.templates.flatMap((t) =>
    t.example && readLine(engine, t.example).ok
      ? [{ template: t.id, example: t.example, about: t.about }]
      : [],
  );
}

const phrasesOp = defineOp({
  name: 'phrases',
  group: 'sentences',
  summary:
    'Every sentence form the step grammar reads: each template of the grammar in force whose own example is a whole line, with that example',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run: (_i, ctx) => phraseForms(ctx.cwd),
});

const hintsOp = defineOp({
  name: 'hints',
  group: 'sentences',
  summary:
    'Hints for steps in order (a repeat with no count check before it, a plain plural ...): each with a message and, when there is one, a fix',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    sentences: { type: 'strings', pos: 0, desc: 'the steps, in order' },
    off: { type: 'strings', desc: 'kinds of hint turned off' },
    kinds: { type: 'boolean', desc: 'list the kinds instead' },
  },
  async run(i: { sentences?: string[]; off?: string[]; kinds?: boolean }, ctx) {
    if (i.kinds) return hintKinds();
    const kinds = hintKinds().map((k) => k.id);
    const odd = (i.off ?? []).find((k) => !kinds.includes(k));
    if (odd) throw new PbError('E_INPUT', `there is no kind of hint "${odd}"`, { candidates: kinds });
    await loadActorFiles(ctx.cwd);
    await loadTypes(ctx.cwd);
    return hintsFor(i.sentences ?? [], i.off ?? [], stepEngine(ctx.cwd));
  },
});

const schemaOp = defineOp({
  name: 'phrases.schema',
  group: 'sentences',
  summary:
    'The step grammar as data (verbs, slots, the words by kind, the claims a check can make, actors, categories), for building blocks',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  async run(_i, ctx) {
    await loadActorFiles(ctx.cwd);
    const refused = await loadTypes(ctx.cwd);
    const here = kindsHere(ctx.cwd);
    // The kinds whose entries a step writes, as a word or as a quoted name.
    const stepKinds = new Set(here.filter((k) => k.step).map((k) => k.id));
    return {
      ...schema(),
      // The project's types that are refused, each with why: the Workbench says so, and opens the rest.
      ...(refused.length ? { refused: refused.map((r) => r.error.message) } : {}),
      // One example of each sentence form, for the add-step picker.
      phrases: phraseForms(ctx.cwd),
      categories: categoryNames(),
      // Each element type's declared plural, for the blocks (a plural shows in its own colour).
      plurals: Object.fromEntries(categoryNames().map((n) => [n, categoryWord(n)?.pluralWord ?? n])),
      functions: Object.fromEntries(FUNCTION_DEFS),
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
      // The kinds of query operand (src/select/operands.ts): the query blocks' kinds.
      queryOperands: OPERANDS.map(({ pattern, ...k }) => ({
        ...k,
        pattern: pattern.source,
        flags: pattern.flags,
      })),
      paths: pathWords(ctx.cwd),
      // The sections a profile's entries name, each with its kind of definition (the registry's).
      sections: entrySections(),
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
      // Every kind of definition in force, as it describes itself: its name for people, the tab
      // and group it is listed in, what one is made of (the form of a new one draws exactly these
      // parts), and whether one can be added or switched off. The profile editor reads only this.
      kinds: here.map(servedKind),
      // The option word of each kind of option a phrase may take.
      optionKinds: Object.entries(KIND_LABELS).flatMap(([k, v]) => (v.option ? [[k, v.option]] : [])),
      // The quotes the grammar reads: a text in the first, any other value in the second.
      quotes: [QUOTES.text, QUOTES.value],
      // The grammar's small words: its articles, context words, `is` and `does`, its joiners and the
      // words between steps (the run's phrase is matched to its block by the other words).
      smallWords: [
        ...new Set(
          [
            ...WORDS.filter((w) => ['article', 'relation', 'be', 'do'].includes(w.kind)).map((w) => w.key),
            ...DEFINITIONS.joiners,
            ...[...(TEMPLATES.find((t) => t.id === 'mark.step')?.pattern.matchAll(/'([a-z]+)'/g) ?? [])].map(
              (m) => m[1],
            ),
          ].flatMap((x) => x.toLowerCase().split(/\s+/)),
        ),
      ],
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
      sources: [...(await import('../template/index.ts')).SOURCES],
      // The types a project function's parameter may have.
      paramTypes: PARAM_TYPES,
      // What a failure does, each way with the mode word in force that says it, and when a code
      // condition is true (the library's modes), in words.
      ifItFails: failureWays(stepEngine(ctx.cwd)),
      trueWhen: TRUE_WHEN,
      // The forms of the condition block, what a log block is, and what a repeat block's slot may be.
      ifForms: IF_FORMS,
      logTypes: LOG_TYPES,
      repeatSlots: REPEAT_SLOTS,
      // What a whenever line watches for: each moment's words, template tag, hook and what it takes.
      wheneverOn: WHENEVER_ON,
      // What an audit covers (the audit module's categories).
      auditCategories: AUDIT_CATEGORIES,
      typeMeta: TYPE_META,
      valueParts: VALUE_PARTS,
      valueCodeParts: VALUE_CODE_PARTS,
    };
  },
});

/** The places a save may name in the project's grammar, without those a tag keeps out of the menus. */
function offeredSavePlaces(cwd: string): string[] {
  const off = wordsOffMenus(stepDefinitions(cwd));
  return savePlaces(cwd).filter((w) => !off.has(w));
}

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
    "PlayBlocks' default settings, the master block's (the root profile, the project's settings for everything: profiles/default/profile.ts), the launch block's rows (each setting's value before any test, and the layer it came from: master, environment, Workbench), and help for each (the settings panel)",
  example: 'npx playblocks settings.show',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  run: (_i, ctx) => ({
    defaults: SETTINGS_DEFAULTS,
    project: masterSettings(ctx.cwd),
    file: MASTER_FILE,
    launch: launchRows(ctx.cwd),
    help: Object.fromEntries(settingEntries().map((e) => [e.key, e.about])),
    // Run-wide settings: the root profile and the launch block only, never a block.
    runWide: runWide(),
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
    const project = masterSettings(ctx.cwd) as SettingsPatch;
    const st = {
      ...SETTINGS_DEFAULTS.network,
      ...(project.network ?? {}),
      proxies: { ...SETTINGS_DEFAULTS.network.proxies, ...(project.network?.proxies ?? {}) },
      certificates: { ...SETTINGS_DEFAULTS.network.certificates, ...(project.network?.certificates ?? {}) },
    };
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
    const { learnStructure, loadSnapshot, mergeFindings } = await import('../snapshot/index.ts');
    const { profileSettings, writeLearned } = await import('./profiles.ts');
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
    'The profile folders under profiles/: what each includes and its open clashes (two includes defining one type, unsettled on its settings block)',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {},
  async run(_i: Record<string, never>, ctx) {
    const { profileNames, readProfileFolder, showProfile } = await import('./profiles.ts');
    const { includeName } = await import('../element-types/index.ts');
    return profileNames(ctx.cwd).map((n) => {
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
        own: Object.keys(f.types).length,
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
    const { showProfile } = await import('./profiles.ts');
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
    const { settleProfile, showProfile } = await import('./profiles.ts');
    const w = settleProfile(ctx.cwd, i.name, i);
    return { ...w, clashes: showProfile(ctx.cwd, i.name).clashes };
  },
});

export const profileIncludeOp = defineOp({
  name: 'profile.include',
  group: 'profiles',
  summary:
    'Include another profile folder or a built-in profile (builtin:pega) in a profile: by reference (a line on its settings block, a built-in profile pinnable with --version), or --copy (its types written into the profile, each stamped with where it came from)',
  example: 'npx playblocks profile.include Claims Pega',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the profile folder (made when missing)' },
    from: { type: 'string', required: true, pos: 1, desc: 'a profile folder name or builtin:<name>' },
    copy: { type: 'boolean', desc: 'copy its types in instead of referring to it' },
    version: { type: 'string', desc: 'pin a built-in profile reference to this PlayBlocks version' },
  },
  async run(i: { name: string; from: string; copy?: boolean; version?: string }, ctx) {
    const { includeInProfile } = await import('./profiles.ts');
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
    const { profileLocale } = await import('./profiles.ts');
    return profileLocale(ctx.cwd, i.name || 'default', i.locale);
  },
});

// The effective view of a profile.
const profileEffectiveOp = defineOp({
  name: 'profile.effective',
  group: 'profiles',
  summary:
    "A profile's full effective state: every inheritable entry (element types, verbs, shortcuts, programs, icons, services, causes, secret fields) with its definition and the layer it comes from, own or inherited, and this profile's entries (deleted, re-pointed, conditional)",
  example: 'npx playblocks profile.effective Pega --section types --inherited',
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the profile folder (nested: Pega/Claims)' },
    section: { type: 'string', desc: 'only this section (types, verbs, shortcuts ...)' },
    inherited: { type: 'boolean', desc: 'only inherited entries (false: only its own)' },
  },
  async run(i: { name: string; section?: string; inherited?: boolean }, ctx) {
    const { effectiveProfile } = await import('./profiles.ts');
    await loadSelectorFiles(ctx.cwd);
    const v = effectiveProfile(ctx.cwd, i.name);
    return {
      ...v,
      entries: v.entries.filter(
        (e) =>
          (!i.section || e.section === i.section) && (i.inherited === undefined || e.own !== i.inherited),
      ),
    };
  },
});

/**
 * A profile's resolved view written as a standalone profile: every entry in force that is not
 * PlayBlocks' own, copied into a new profile folder with where it came from kept as a note. The new
 * profile then reads alone: it needs none of the profiles it was resolved from.
 */
const profileExportOp = defineOp({
  name: 'profile.export',
  group: 'profiles',
  summary: "A profile's resolved view as a standalone profile (profiles/<to>/), each entry's origin noted",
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
    const { effectiveProfile } = await import('./profiles.ts');
    const { GRAMMAR_FILE, profileGrammarFile, stepEngine: engineOf } = await import('./core.ts');
    if (!/^[A-Za-z0-9][\w .-]*$/.test(i.to) || i.to.endsWith('.'))
      throw new PbError(
        'E_INPUT',
        `not a profile name for the export: ${i.to} (one folder at the top of profiles/)`,
      );
    const dir = join(ctx.cwd, 'profiles', i.to);
    if (existsSync(dir)) throw new PbError('E_INPUT', `the profile ${i.to} is already there`);
    await loadSelectorFiles(ctx.cwd);
    const v = effectiveProfile(ctx.cwd, i.name);
    // What PlayBlocks ships (and its built-in profiles) stays PlayBlocks': only the project's entries go.
    const mine = v.entries.filter(
      (e) =>
        e.value !== null &&
        e.value !== undefined &&
        e.from !== 'PlayBlocks' &&
        !e.from.startsWith('builtin:'),
    );
    const where = (from: string) => (from === 'default' ? 'the project' : `profile ${from}`);
    // Element types: one selector file, each type's origin in its note.
    const types: Record<string, unknown> = {};
    for (const e of mine.filter((x) => x.section === 'types')) {
      const def = { ...(e.value as Record<string, unknown>) };
      def.note = [`from ${where(e.from)}`, def.note].filter(Boolean).join('; ');
      types[e.key] = def;
    }
    // The keyed sections and the lists: the profile's header, a comment above each entry.
    const { KEYED_SECTIONS } = await import('./profiles.ts');
    const keyed = KEYED_SECTIONS.filter((x) => x !== 'types');
    const parts: string[] = [];
    for (const section of keyed) {
      const list = mine.filter((x) => x.section === section);
      if (!list.length) continue;
      const body = list
        .map(
          (e) =>
            `    // from ${where(e.from)}\n    ${/^[A-Za-z_$][\w$]*$/.test(e.key) ? e.key : `'${e.key.replace(/'/g, "\\'")}'`}: ${sourceOf(e.value, '    ')},`,
        )
        .join('\n');
      parts.push(`  ${section}: {\n${body}\n  },`);
    }
    const causes = mine.filter((x) => x.section === 'causes');
    if (causes.length)
      parts.push(
        `  causes: [\n${causes
          .map((e) => {
            const c = typeof e.value === 'string' ? { when: e.key, cause: e.value } : e.value;
            return `    // from ${where(e.from)}\n    ${sourceOf({ ...(c as object), ...(e.replaces ? { replaces: e.replaces } : {}) }, '    ')},`;
          })
          .join('\n')}\n  ],`,
      );
    // A block's resolved settings (its own and what it inherits), each with where it came from.
    if (i.settings && Object.keys(i.settings).length) {
      const { checkSettings } = await import('../settings/index.ts');
      checkSettings(i.settings, `the settings exported to ${i.to}`);
      for (const [k, val] of Object.entries(i.settings))
        parts.push(
          `  // from ${i.origin?.[k] ?? 'the block'}\n  ${/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`}: ${sourceOf(val, '  ')},`,
        );
    }
    const fields = mine.filter((x) => x.section === 'secretFields');
    if (fields.length)
      parts.push(
        `  secretFields: [\n${fields.map((e) => `    // from ${where(e.from)}\n    ${sourceOf(e.value, '    ')},`).join('\n')}\n  ],`,
      );
    // The grammar: each layer's own words, kinds and templates, later layers over earlier ones.
    const chain = ['default', ...v.chain.filter((c) => c !== 'default')];
    const grammar: Record<string, unknown> = {};
    const notes: string[] = [];
    for (const name of chain) {
      const file =
        name === 'default' && existsSync(join(ctx.cwd, GRAMMAR_FILE))
          ? join(ctx.cwd, GRAMMAR_FILE)
          : profileGrammarFile(ctx.cwd, name);
      if (!existsSync(file)) continue;
      const g = JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
      for (const [k, by] of [
        ['words', 'key'],
        ['templates', 'id'],
        ['kinds', 'id'],
      ] as const) {
        const list = (g[k] as Record<string, string>[] | undefined) ?? [];
        if (!list.length) continue;
        const had = ((grammar[k] as Record<string, string>[] | undefined) ?? []).filter(
          (x) => !list.some((y) => y[by] === x[by]),
        );
        grammar[k] = [...had, ...list];
        for (const x of list) notes.push(`${x[by]} from ${where(name)}`);
      }
      for (const k of ['meanings', 'tags', 'tagged'] as const)
        if (g[k]) grammar[k] = { ...((grammar[k] as object) ?? {}), ...(g[k] as object) };
      if (Array.isArray(g.remove))
        grammar.remove = [...new Set([...((grammar.remove as string[]) ?? []), ...g.remove])];
    }
    mkdirSync(dir, { recursive: true });
    const written: string[] = [];
    try {
      if (Object.keys(types).length) {
        const f = join(dir, 'types.selectors.yaml');
        writeFileSync(f, YAML.stringify({ categories: types }));
        written.push(relativePosix(ctx.cwd, f));
      }
      const head = [
        `// ${i.to}: the resolved view of ${i.name === 'default' ? 'the project' : `the profile ${i.name}`}, as a standalone profile.`,
        '// Each entry says where it came from; the profile reads alone, without the ones it was resolved from.',
        ...(notes.length ? [`// Its grammar (grammar.json): ${notes.join(', ')}.`] : []),
      ].join('\n');
      const pf = join(dir, 'profile.ts');
      writeFileSync(
        pf,
        `${head}\nimport { profile } from 'playblocks';\n\nexport default profile(${parts.length ? `{\n${parts.join('\n')}\n}` : '{}'});\n`,
      );
      written.push(relativePosix(ctx.cwd, pf));
      if (Object.keys(grammar).length) {
        const gf = profileGrammarFile(ctx.cwd, i.to);
        writeFileSync(gf, `${JSON.stringify(grammar, null, 2)}\n`);
        written.push(relativePosix(ctx.cwd, gf));
      }
      // The new profile is proved as it stands: its grammar reads.
      engineOf(ctx.cwd, ['default', i.to]);
    } catch (e) {
      rmSync(dir, { recursive: true, force: true });
      throw new PbError('E_INPUT', `not exported: ${(e as Error).message}`);
    }
    return {
      profile: i.to,
      from: i.name,
      entries: mine.length,
      ...(i.settings ? { settings: Object.keys(i.settings).length } : {}),
      files: written,
    };
  },
});

const profileNewOp = defineOp({
  name: 'profile.new',
  group: 'profiles',
  summary:
    'Make a new, empty project profile: the folder profiles/<name>/ (nested: Pega/Claims makes it inside Pega)',
  example: 'npx playblocks profile.new Pega/Claims',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the profile name (nested: Pega/Claims)' },
  },
  run(i: { name: string }, ctx) {
    const segs = i.name.split('/');
    if (segs.some((s) => !/^[A-Za-z0-9][\w .-]*$/.test(s) || s.endsWith('.')))
      throw new PbError('E_INPUT', `not a profile name: ${i.name}`, {
        possibleCause:
          'the name may hold a character a profile name may not: letters, digits, spaces, dots, dashes and underscores; nested ones are joined by "/"',
      });
    const dir = join(ctx.cwd, 'profiles', ...segs);
    if (existsSync(dir)) throw new PbError('E_INPUT', `the profile ${i.name} is already there`);
    if (segs.length > 1 && !existsSync(join(ctx.cwd, 'profiles', ...segs.slice(0, -1))))
      throw new PbError('E_NOT_FOUND', `no profile ${segs.slice(0, -1).join('/')} to put ${segs.at(-1)} in`);
    mkdirSync(dir, { recursive: true });
    return { name: i.name, folder: relativePosix(ctx.cwd, dir) };
  },
});

/** The grammar file of one profile, as data (empty when it has none). */
function readProfileGrammar(file: string): Record<string, unknown> {
  return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, unknown>) : {};
}

const profileGrammarOp = defineOp({
  name: 'profile.grammar',
  group: 'profiles',
  summary:
    "A profile's own words, templates and word kinds and what words mean there (profiles/<name>/grammar.json, inherited by the profiles inside it; the project's own for default: grammar.json at its root): show them, add or give again a word, a template or a kind, take a word out, put one back, or set or drop a meaning. Every change is proved with the profile's whole chain first; one that would make a line read two ways is refused and nothing is written",
  example: 'npx playblocks profile.grammar Pega --action remove --key Button',
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: {
      type: 'string',
      required: true,
      pos: 0,
      desc: "the profile folder (nested: Pega/Claims); default for the project's own",
    },
    action: {
      type: 'string',
      default: 'show',
      enum: ['show', 'word', 'template', 'kind', 'remove', 'restore', 'meaning', 'drop', 'tag', 'untag'],
      desc: 'show; word, template or kind (add or give again); remove (take a word out here); restore (undo word, template, kind or remove); meaning (set); drop (a meaning); tag (add or change a tag of the tag library: --value { about, menus, verbs }); untag (drop the change)',
    },
    key: {
      type: 'string',
      desc: 'the word key or the template or kind id (word, template, kind, remove, restore), or "<kind>:<word>" (meaning, drop)',
    },
    kind: { type: 'string', desc: 'the kind of a word being added (comparison, relation, state …)' },
    value: {
      type: 'json',
      desc: "word: its definition (forms, aliases …); template: { pattern, makes, about, example }; kind: { layer, about, example }; meaning: { like: '<word>' }, or its own parts (a part it does not have is refused, naming those it has); tag: { about, menus, verbs } (menus false: its words are not offered in the step menus; verbs: a verb done the tag's way on a thing carrying it, verb to its steps)",
    },
  },
  async run(i: { name: string; action: string; key?: string; kind?: string; value?: unknown }, ctx) {
    const { GRAMMAR_FILE, profileGrammarFile, stepEngine } = await import('./core.ts');
    const project = i.name === 'default';
    const dir = join(ctx.cwd, 'profiles', ...i.name.split('/'));
    if (!project && !existsSync(dir))
      throw new PbError('E_NOT_FOUND', `no profile ${i.name} (profile.new makes one)`);
    // The project's own grammar: grammar.json at its root, or its default profile's when only that is there.
    const file =
      project && (existsSync(join(ctx.cwd, GRAMMAR_FILE)) || !existsSync(profileGrammarFile(ctx.cwd, i.name)))
        ? join(ctx.cwd, GRAMMAR_FILE)
        : profileGrammarFile(ctx.cwd, i.name);
    const segs = i.name.split('/');
    const chain = [...new Set(['default', ...segs.map((_, k) => segs.slice(0, k + 1).join('/'))])];
    const before = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    const g = readProfileGrammar(file) as {
      words?: { key: string; kind: string }[];
      templates?: { id: string }[];
      kinds?: { id: string }[];
      remove?: string[];
      meanings?: Record<string, unknown>;
      tags?: Record<string, Record<string, unknown>>;
    };
    const show = () => ({
      profile: i.name,
      file: relativePosix(ctx.cwd, file),
      chain,
      words: g.words ?? [],
      templates: g.templates ?? [],
      kinds: g.kinds ?? [],
      remove: g.remove ?? [],
      meanings: g.meanings ?? {},
      tags: g.tags ?? {},
    });
    if (i.action === 'show') return show();
    if (!i.key) throw new PbError('E_INPUT', `profile.grammar --action ${i.action} needs --key`);
    const key = i.key;
    const map = (what: string) => {
      const v = (i.value ?? {}) as Record<string, unknown>;
      if (typeof v !== 'object' || Array.isArray(v))
        throw new PbError('E_INPUT', `a ${what}'s --value is a map`);
      return v;
    };
    if (i.action === 'word') {
      if (!i.kind)
        throw new PbError('E_INPUT', 'a word needs its --kind (grammar.lookup <kind> lists the kinds)');
      g.words = [...(g.words ?? []).filter((w) => w.key !== key), { ...map('word'), key, kind: i.kind }];
    } else if (i.action === 'template')
      g.templates = [...(g.templates ?? []).filter((t) => t.id !== key), { ...map('template'), id: key }];
    else if (i.action === 'kind')
      g.kinds = [...(g.kinds ?? []).filter((t) => t.id !== key), { ...map('kind'), id: key }];
    else if (i.action === 'remove') g.remove = [...new Set([...(g.remove ?? []), key])];
    else if (i.action === 'restore') {
      g.words = (g.words ?? []).filter((w) => w.key !== key);
      g.templates = (g.templates ?? []).filter((t) => t.id !== key);
      g.kinds = (g.kinds ?? []).filter((t) => t.id !== key);
      g.remove = (g.remove ?? []).filter((k) => k !== key);
    } else if (i.action === 'meaning') {
      if (!i.value || typeof i.value !== 'object' || Array.isArray(i.value))
        throw new PbError(
          'E_INPUT',
          'a meaning\'s --value is a map: { "like": "<word>" }, { "ifItFails": "soft" } or { "atLeast": 1 }',
        );
      g.meanings = { ...(g.meanings ?? {}), [key]: i.value };
    } else if (i.action === 'drop') {
      const { [key]: _, ...rest } = g.meanings ?? {};
      g.meanings = rest;
    } else if (i.action === 'tag') {
      const v = map('tag');
      g.tags = { ...(g.tags ?? {}), [key]: { ...(g.tags?.[key] ?? {}), ...v } };
    } else if (i.action === 'untag') {
      const { [key]: _, ...rest } = g.tags ?? {};
      g.tags = rest;
    }
    for (const k of ['words', 'templates', 'kinds', 'remove'] as const)
      if (!(g[k] as unknown[] | undefined)?.length) delete g[k];
    if (g.meanings && !Object.keys(g.meanings).length) delete g.meanings;
    if (g.tags && !Object.keys(g.tags).length) delete g.tags;
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(
      file,
      `${JSON.stringify(g, null, 2)}
`,
    );
    try {
      // The whole chain is proved (and its meanings made) before the change stands.
      stepEngine(ctx.cwd, chain);
    } catch (e) {
      if (before === undefined) rmSync(file, { force: true });
      else writeFileSync(file, before);
      try {
        stepEngine(ctx.cwd, chain);
      } catch {}
      throw new PbError('E_INPUT', `not changed: ${(e as Error).message}`, {
        possibleCause: (e as PbError).possibleCause,
      });
    }
    return show();
  },
});

const profileEntryOp = defineOp({
  name: 'profile.entry',
  group: 'profiles',
  summary:
    "Change one entry of a profile's effective view, on its settings block: copy (the inherited definition becomes the profile's own, stamped where it came from), conditional (its own value holds only while --when is true), repoint (inherit from --from: PlayBlocks, default or a profile in the chain), reset (drop the entry). To switch one off: defs.change <entry> --action off",
  tags: { input: ['human'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0, desc: 'the profile folder' },
    section: { type: 'string', required: true, desc: 'types, verbs, shortcuts, programs, icons or services' },
    key: { type: 'string', required: true, desc: 'the entry (a type, a verb, a shortcut name ...)' },
    action: { type: 'string', required: true, desc: 'copy, conditional, repoint or reset' },
    when: {
      type: 'string',
      desc: 'the condition of a conditional, a template: \'{{$INITIATOR.os = "windows"}}\'',
    },
    from: { type: 'string', desc: 'the layer a re-pointed entry inherits from' },
  },
  async run(
    i: { name: string; section: string; key: string; action: string; when?: string; from?: string },
    ctx,
  ) {
    const { changeEntry } = await import('./profiles.ts');
    if (!['copy', 'conditional', 'repoint', 'reset'].includes(i.action))
      throw new PbError('E_INPUT', `"${i.action}" is not an entry action`, {
        candidates: ['copy', 'conditional', 'repoint', 'reset'],
        possibleCause: 'this may be a switch-off, which is defs.change <entry> --action off',
      });
    await loadSelectorFiles(ctx.cwd);
    return changeEntry(ctx.cwd, i.name, i as never);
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
    const { activeBranch, chainOf, describeTree, PACKS, profileTree, treeList, treeValue } = await import(
      '../element-types/index.ts'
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
    "The profile builder's catalog map: the default type catalog mapped onto an app from snapshots of its screens (per type: found and matched by the built-in, overridden by the profile or project with evidence, or not present; proposed new types), saved as a block in profiles/<App>/catalog-map.ts (an old catalog-map.yaml is read and replaced). --again reruns it on the same snapshots (what the upgrade check does) and lists what changed",
  tags: { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    app: { type: 'string', required: true, pos: 0, desc: 'the app, and its profile folder profiles/<App>/' },
    files: { type: 'strings', pos: 1, desc: 'snapshot files (JSON, or a stored frame)' },
    again: { type: 'boolean', desc: 'rerun on the snapshots of the last map and list what changed' },
  },
  async run(i: { app: string; files?: string[]; again?: boolean }, ctx) {
    const { loadSnapshot, mapCatalog, mapChanges } = await import('../snapshot/index.ts');
    const { ensureProfile, profileNames, readCatalogMap, writeCatalogMap } = await import('./profiles.ts');
    const dirName = profileNames(ctx.cwd).find((n) => n.toLowerCase() === i.app.toLowerCase()) ?? i.app;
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
    await loadSelectorFiles(ctx.cwd);
    const was = profileNames(ctx.cwd).includes(dirName);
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
    const { upgradeCheck } = await import('./upgrade.ts');
    return upgradeCheck(ctx.cwd, {
      run: i.run,
      keep: i.keep,
      runTests: async (files) => {
        const { runTests } = await import('../config/index.ts');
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
    const { makeCoverageReport } = await import('./coveragereport.ts');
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
    const { profileRows } = await import('../settings/index.ts');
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
      desc: 'one setting instead, dotted for a nested one (focus.normal, intrusiveness.hardFailure)',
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
    const { profileSettings, writeProfileSettings } = await import('./profiles.ts');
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

/** The project's own category definitions (built-ins edited, and new ones). */
export const CATEGORIES_FILE = 'categories.selectors.yaml';

function editCategoriesFile(
  cwd: string,
  edit: (cats: YAMLTypes.YAMLMap) => void,
  file = join(cwd, CATEGORIES_FILE),
): void {
  const doc = existsSync(file) ? YAML.parseDocument(readFileSync(file, 'utf8')) : new YAML.Document({});
  if (!doc.has('categories')) doc.set('categories', doc.createNode({}));
  edit(doc.get('categories') as YAMLTypes.YAMLMap);
  // Queries stay on one line, however long.
  writeFileSync(file, doc.toString({ lineWidth: 0 }));
  resetCatalog();
}

const categoriesListOp = defineOp({
  name: 'categories.list',
  group: 'sentences',
  summary: 'Every element category with its query, where it looks (here or anywhere) and where it comes from',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'read' },
  async run(_i, ctx) {
    await loadTypes(ctx.cwd);
    return categoryList().map((c) => {
      const b = builtinCategory(c.name);
      return { ...c, ...(b ? { builtIn: { query: categoryQuery(b), where: b.where ?? 'here' } } : {}) };
    });
  },
});

export const categoriesSetOp = defineOp({
  name: 'categories.set',
  group: 'sentences',
  summary: `Define or edit an element type in the project (${CATEGORIES_FILE}); a built-in one becomes the project's own copy, with where it was copied from`,
  example: 'npx playblocks categories.set Picker css=.picker --where anywhere --profile Pega',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0 },
    query: { type: 'string', pos: 1, desc: 'how it is found (or give usual or variants)' },
    where: { type: 'string', desc: 'here (default) or anywhere' },
    aliases: { type: 'strings', desc: 'other names for the same type (Text box for Textbox)' },
    plural: {
      type: 'string',
      desc: 'its plural (default: the suggestion, s or es); nothing else is read as one',
    },
    usual: {
      type: 'string',
      desc: 'build on a built-in type: its reference (stamped with this version; the Workbench shows its actual blocks, greyed); query is then added as a second variant',
    },
    keep: { type: 'string', desc: 'keep only what also matches this query (on every variant)' },
    variants: {
      type: 'json',
      desc: 'the variants as a list: [{ usual | query, when, unless, keep, name, verbs }]',
    },
    routes: { type: 'strings', desc: 'how quoted words reach it, in order (on it, linked, shared box, ...)' },
    words: {
      type: 'json',
      desc: `a query per comparison word (${TYPE_PARTS.find((p) => p.key === 'words')?.keys?.join(', ')}), $words for the words`,
    },
    profile: {
      type: 'string',
      desc: "the profile's own type (profiles/<name>/types.selectors.yaml); the project's otherwise",
    },
    parked: {
      type: 'json',
      desc: 'variants kept with the type but never used (blocks left loose in the definition editor): a list like variants',
    },
    definition: {
      type: 'json',
      desc: `the type's whole definition, written as given in place of the other inputs (the definition editor saves this way): ${[...new Set(TYPE_PARTS.filter((p) => p.on !== 'variant').map((p) => p.key.split('.')[0]))].join(', ')}, variants`,
    },
  },
  async run(
    i: {
      name: string;
      definition?: Record<string, unknown>;
      query?: string;
      where?: string;
      aliases?: string[];
      plural?: string;
      usual?: string;
      keep?: string;
      variants?: Variant[];
      routes?: string[];
      words?: Record<string, string>;
      profile?: string;
      parked?: unknown[];
    },
    ctx,
  ) {
    if (i.definition !== undefined) return writeWholeType(i.name, i.definition, i.profile, ctx.cwd);
    if (i.parked !== undefined && !Array.isArray(i.parked))
      throw new PbError('E_INPUT', 'parked is a list of variants');
    if (i.where && i.where !== 'here' && i.where !== 'anywhere')
      throw new PbError('E_INPUT', 'where is "here" or "anywhere"');
    // What a type name may hold.
    // A built-in type's own key (the Workbench edits `loading`) is not a new name.
    const { checkTypeName } = await import('../element-types/index.ts');
    if (!builtinCategory(i.name)) checkTypeName(i.name);
    if (!i.query && !i.usual && !i.variants?.length)
      throw new PbError(
        'E_INPUT',
        'a type needs a query, a reference to a built-in type (usual), or variants',
      );
    // The plural is declared: the editor's guess is filled in unless one is given.
    const plural = i.plural ?? pluralOf(i.name).word;
    const variants = i.variants?.length ? i.variants : i.usual ? builtOn(i.usual, i) : undefined;
    const { name: _n, profile: _p, query, ...more } = i;
    const given = Object.values(more).some((v) => v !== undefined && !(Array.isArray(v) && !v.length));
    // A type of the project's own with a query alone is one line.
    if (query && !given && !builtinCategory(i.name)) return keepType(ctx.cwd, i.name, { query }, i.profile);
    const def = {
      // With explicit variants, an own query stays: the variants then narrow it.
      ...(query && (!variants || i.variants?.length)
        ? { query: i.keep ? `(${query}) AND (${i.keep})` : query }
        : {}),
      ...(i.where && i.where !== 'here' ? { where: i.where } : {}),
      ...(i.aliases?.length ? { aliases: i.aliases } : {}),
      plural,
      ...(variants ? { variants } : {}),
      ...(i.routes ? { routes: i.routes } : {}),
      ...(i.words ? { words: i.words } : {}),
      ...(i.parked?.length ? { parked: i.parked } : {}),
    };
    return keepType(ctx.cwd, i.name, def, i.profile);
  },
});

/** The name PlayBlocks' own definitions are asked for by, where a profile is named. */
const SHIPPED = 'PlayBlocks';

/** The file a type of the project or of a profile is written to. */
function typesFile(cwd: string, profile?: string): string {
  if (!profile || profile === 'default') return join(cwd, CATEGORIES_FILE);
  const dir = join(cwd, 'profiles', ...profile.split('/'));
  if (!existsSync(dir)) throw new PbError('E_NOT_FOUND', `no profile ${profile} (profile.new makes one)`);
  return join(dir, 'types.selectors.yaml');
}

/** Whether two names are one type's (as it is written in a file, and as it is asked for). */
const sameType = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A type's definition as its file holds it (a bare query is `{ query }`), or undefined. */
function storedType(file: string, name: string): Record<string, unknown> | undefined {
  if (!existsSync(file)) return undefined;
  const cats = ((YAML.parse(readFileSync(file, 'utf8')) ?? {}) as { categories?: Record<string, unknown> })
    .categories;
  for (const [k, v] of Object.entries(cats ?? {}))
    if (k.trim().toLowerCase() === name.trim().toLowerCase())
      return typeof v === 'string' ? { query: v } : structuredClone(v as Record<string, unknown>);
  return undefined;
}

/**
 * Every line of every verb done a type's own way (the type's and each variant's, nested ones too)
 * must be read by the grammar, or the type is not written: a line is a sentence with `it` for the
 * element and `{{value}}` for what the step typed or chose, `run "<key>"`, or `usual`.
 */
function checkVerbLines(name: string, d: Record<string, unknown>): void {
  const walk = (x: Record<string, unknown>, where: string) => {
    for (const [verb, way] of Object.entries((x.verbs ?? {}) as Record<string, unknown>)) {
      if (typeof way !== 'string')
        throw new PbError('E_INPUT', `${where}: the way to ${verb} is text (one line or several)`);
      for (const line of way
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean)) {
        if (/^(usual|do the usual|off)$/i.test(line) || /^run\s+\S+$/i.test(line)) continue;
        try {
          parseSentence(line);
        } catch (e) {
          throw new PbError(
            'E_INPUT',
            `${where}: the way to ${verb} has a line the grammar does not read: "${line}" (${(e as Error).message})`,
          );
        }
      }
    }
    const vs = x.variants;
    const list = Array.isArray(vs) ? vs : vs && typeof vs === 'object' ? Object.values(vs) : [];
    for (const v of list as Record<string, unknown>[])
      walk(v, `${name}, variant ${String(v.name ?? v.usual ?? v.ref ?? '?')}`);
  };
  walk(d, name);
}

/** categories.set with a whole definition: written as given, in place of the other inputs. */
async function writeWholeType(
  name: string,
  given: Record<string, unknown>,
  profile: string | undefined,
  cwd: string,
): Promise<unknown> {
  if (!given || typeof given !== 'object' || Array.isArray(given))
    throw new PbError(
      'E_INPUT',
      "definition is the type's definition as a map ({ query, variants, states … })",
    );
  const { checkTypeName } = await import('../element-types/index.ts');
  // A name already written in the file is the type's own (it keeps its key there); a new one is checked.
  if (!builtinCategory(name) && !storedType(typesFile(cwd, profile), name)) checkTypeName(name);
  const def: Record<string, unknown> = structuredClone(given);
  delete def.name;
  const roles = def.roles as unknown[] | undefined;
  if (!def.query && !roles?.length && !def.css && !def.variants && !def.textOnly)
    throw new PbError('E_INPUT', 'a type needs a find rule: a query, roles or CSS, or variants');
  await loadTypes(cwd);
  checkVerbLines(name, def);
  return keepType(cwd, name, def, profile);
}

/**
 * Write one type into the file it belongs in (the project's, or a profile's). It is then loaded as a
 * run loads it, a profile's under that profile, and every type must still resolve, its references
 * followed: what does not is refused, and the file is as it was before.
 */
async function keepType(
  cwd: string,
  name: string,
  def: Record<string, unknown>,
  profile?: string,
): Promise<unknown> {
  const file = typesFile(cwd, profile);
  // Each reference to a built-in type is stamped with the version it was made against.
  const v = catalogVersion();
  const stamped = (vs: unknown): unknown => {
    if (!vs || typeof vs !== 'object') return vs;
    if (!Array.isArray(vs)) return Object.fromEntries(Object.entries(vs).map(([k, x]) => [k, stamp(x)]));
    return vs.map(stamp);
  };
  const stamp = (x: Record<string, unknown>) => ({
    ...x,
    ...(x.usual && !x.version ? { version: v } : {}),
    ...(x.variants ? { variants: stamped(x.variants) } : {}),
  });
  const own: Record<string, unknown> = {
    ...def,
    ...(def.variants ? { variants: stamped(def.variants) } : {}),
    // Editing a built-in makes the project's own copy, with a short history (principle 20).
    ...(builtinCategory(name) && !hasProjectCategory(name) && !def.copied
      ? { copied: { from: name.toLowerCase(), version: v, at: new Date().toISOString() } }
      : {}),
  };
  const before = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
  editCategoriesFile(
    cwd,
    (cats) => {
      // The entry keeps the key it is written under in the file.
      const at = cats.items.find(
        (it) =>
          String((it.key as YAMLTypes.Scalar).value ?? it.key).toLowerCase() === name.trim().toLowerCase(),
      );
      const alone = typeof own.query === 'string' && Object.keys(own).length === 1;
      cats.set(at ? at.key : name, alone ? own.query : own);
    },
    file,
  );
  const { checkCategories } = await import('../element-types/index.ts');
  const { underProfile } = await import('./profiles.ts');
  // Another type that is refused stands as it did: it says so itself, and does not stop this one.
  const loads = (refused: RefusedType[]) => {
    const mine = refused.find((r) => r.kind === 'type' && sameType(r.name, name));
    if (mine) throw mine.error;
  };
  try {
    loads(await loadTypes(cwd));
    return underProfile(cwd, profile, (refused) => {
      loads(refused);
      const problems = checkCategories();
      if (problems.length)
        throw new PbError('E_INPUT', problems[0], {
          possibleCause:
            'this may be because a reference names a type or variant that is not there, or leads back to itself',
          candidates: problems.slice(1, 6),
        });
      return {
        ...categoryList().find((c) => c.name === name.trim().toLowerCase().replace(/\s+/g, ' ')),
        file: relativePosix(cwd, file),
      };
    });
  } catch (e) {
    if (before === undefined) rmSync(file, { force: true });
    else writeFileSync(file, before);
    resetCatalog();
    await loadTypes(cwd).catch(() => {});
    const { message, possibleCause, candidates } = e as PbError;
    throw new PbError('E_INPUT', `not changed: ${message}`, { possibleCause, candidates });
  }
}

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
  async run(i: { name: string; profile?: string }, ctx) {
    const loaded = await loadTypes(ctx.cwd);
    const { underProfile } = await import('./profiles.ts');
    const profile = i.profile === SHIPPED ? undefined : i.profile;
    return underProfile(ctx.cwd, profile, (refused) => {
      const no =
        i.profile === SHIPPED
          ? undefined
          : [...refused, ...loaded].find((r) => r.kind === 'type' && sameType(r.name, i.name));
      const written = no && writtenType(ctx.cwd, no.name, i.profile);
      if (written && Object.keys(written).length)
        return { name: no.name, source: 'refused', refused: no.error.message, definition: written };
      const d = typeDefinition(i.name);
      if (!d)
        throw new PbError('E_NOT_FOUND', `no element type "${i.name}"`, { candidates: categoryNames() });
      return { ...d, definition: writtenType(ctx.cwd, String(d.name), i.profile) };
    });
  },
});

/**
 * A type's whole definition as it is written, where it is in force: the definition editor draws every
 * part and writes it back whole, and a copy holds every part. The project's file or the profile's
 * holds it as it was typed; an inherited one comes from the layer that gives it. Called with the
 * profile in force.
 */
function writtenType(cwd: string, name: string, profile?: string): Record<string, unknown> {
  if (profile === SHIPPED) return typeAsWritten(name, true)?.def ?? {};
  const stored = (p?: string) => storedType(typesFile(cwd, p), name);
  const above = typeAsWritten(name);
  return stored(profile) ?? (above?.project ? stored() : undefined) ?? above?.def ?? {};
}

export const categoriesResetOp = defineOp({
  name: 'categories.reset',
  group: 'sentences',
  summary:
    "Remove the project's own definition of a category (or, with --profile, the profile's own): the one from above is in force again, a built-in one back to PlayBlocks' defaults",
  example: 'npx playblocks categories.reset Picker --profile Pega',
  tags: { input: ['human', 'control'], view: ['human', 'full'], on: ['cli', 'mcp', 'gui'], effect: 'write' },
  params: {
    name: { type: 'string', required: true, pos: 0 },
    profile: { type: 'string', desc: "the profile's own type (profiles/<name>/types.selectors.yaml)" },
  },
  async run(i: { name: string; profile?: string }, ctx) {
    let found = false;
    const inProfile = i.profile && i.profile !== 'default';
    const file = inProfile
      ? join(ctx.cwd, 'profiles', ...i.profile!.split('/'), 'types.selectors.yaml')
      : join(ctx.cwd, CATEGORIES_FILE);
    if (existsSync(file))
      editCategoriesFile(
        ctx.cwd,
        (cats) => {
          for (const it of [...cats.items])
            if (String((it.key as YAMLTypes.Scalar).value ?? it.key).toLowerCase() === i.name.toLowerCase()) {
              cats.delete(it.key);
              found = true;
            }
        },
        file,
      );
    if (!found)
      throw new PbError(
        'E_NOT_FOUND',
        `${inProfile ? `the profile ${i.profile}` : 'the project'} has no definition of "${i.name}" in ${relativePosix(ctx.cwd, file)}`,
      );
    await loadTypes(ctx.cwd);
    return categoryList().find((c) => c.name === i.name.trim().toLowerCase().replace(/\s+/g, ' '));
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
      // What each step's element was, as a person reads it (its identity is the screen's own).
      elements: existsSync(els)
        ? Object.fromEntries(
            Object.entries(JSON.parse(readFileSync(els, 'utf8')) as Record<string, Identity>).map(
              ([k, id]) => [
                k,
                {
                  tag: id.fingerprint.tag,
                  role: id.fingerprint.role,
                  name: id.fingerprint.name,
                  box: id.fingerprint.box,
                },
              ],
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
    const { makeClip } = await import('./clips.ts');
    const { playblocksVersion } = await import('../remote/index.ts');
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
    const { listClips } = await import('./clips.ts');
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
  profileEntryOp,
  profileNewOp,
  profileGrammarOp,
  profileMapOp,
  upgradeCheckOp,
  reportCoverageOp,
  categoriesListOp,
  categoriesSetOp,
  categoriesResetOp,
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
