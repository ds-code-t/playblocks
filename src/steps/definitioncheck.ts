// What is wrong with a definition that loads all the same, and shows only once a step says its word: a
// verb's steps the grammar does not read (a type's way of doing it too), a verb whose steps do that verb
// again and never end, a kind no value is of, a default that is not of its kind, an example that is no
// line, a query or a name that leads nowhere (`leadsto.ts`). A run waits until a step says the word;
// `check`, and the writer of a definition, ask here.
import {
  customKey,
  customSlots,
  customStepsWritten,
  customStepWords,
  customTakes,
  type Engine,
  kindsWritten,
  read,
} from '../backbone/index.ts';
import { relative } from 'node:path';
import { unexportedDefinition } from '../data/index.ts';
import { toPosix } from '../paths/index.ts';
import { PbError } from '../registry/index.ts';
import { hasReference } from '../template/index.ts';
import { readingUnder, stepEngine } from './core.ts';
import { type Variants, variantList } from '../element-types/index.ts';
import { CUSTOM_STEP, customLine, type CustomStepSays } from './customstep.ts';
import type { FunctionSays } from './functions.ts';
import { parseSentence, type StepAction } from './grammar.ts';
import { ofKind } from './ofkind.ts';
import { isValueOf, leadsOf } from './leadsto.ts';
import { layersOf, type OwnDefinition, profileFiles, ROOT_PROFILE } from './profilefiles.ts';
import { underProfile } from './profiles.ts';

/** A verb's way as its lines. */
const linesOf = (way: string): string[] =>
  way
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
/** A line that is no step: the usual way, a flow or a step by its key. */
const NO_STEP = /^(?:usual|do the usual|off|run\s+\S+)$/i;

/** The first line of a verb's way that the grammar does not read, and why; undefined when it reads them all. */
function unreadLine(way: string, engine?: Engine): { line: string; why: string } | undefined {
  for (const line of linesOf(way)) {
    if (NO_STEP.test(line)) continue;
    try {
      parseSentence(line, engine);
    } catch (e) {
      return { line, why: (e as Error).message };
    }
  }
  return undefined;
}

/** Why a kind that a definition writes is none; undefined when it is one. */
function noKind(engine: Engine, written: string): string | undefined {
  try {
    const kinds = kindsWritten(engine.defs, written);
    // One word that is no kind reads as a list of one: most likely a kind misspelt.
    return kinds.length === 1 && kinds[0].is === 'listed'
      ? `is of no kind there is: ${JSON.stringify(written)} (a choice lists two words or more)`
      : undefined;
  } catch (e) {
    return `is of no kind there is: ${(e as Error).message}`;
  }
}

/** The words a line does whatever holds: not what stands after a condition, or in a loop that may have no pass. */
function always(actions: StepAction[]): string[] {
  const out: string[] = [];
  for (const a of actions) {
    if (['if', 'else', 'repeat'].includes(a.word)) return out;
    if (a.group) out.push(...always(a.group));
    else out.push(a.word);
  }
  return out;
}

/** The verbs from one of the project's own back to itself, each done by the one before whatever holds; undefined when it ends. */
function roundTo(verb: string, engine: Engine): string[] | undefined {
  const wayOf = (key: string) => engine.defs.words.find((w) => w.kind === 'verb' && w.key === key)?.way;
  const seen = new Set<string>();
  const from = (key: string, path: string[]): string[] | undefined => {
    for (const line of linesOf(wayOf(key) ?? '')) {
      let does: string[];
      try {
        does = always(parseSentence(line, engine).actions);
      } catch {
        continue;
      }
      for (const w of does) {
        if (w === verb) return [...path, w];
        if (seen.has(w) || !wayOf(w)) continue;
        seen.add(w);
        const round = from(w, [...path, w]);
        if (round) return round;
      }
    }
    return undefined;
  };
  return from(verb, [verb]);
}

/** The ways a type does a verb, its own and its variants', at every depth. */
const typeWays = (d: Record<string, unknown>): [string, unknown][] => [
  ...Object.entries((d.verbs ?? {}) as Record<string, unknown>),
  ...variantList(d.variants as Variants | undefined).flatMap((v) => typeWays(v as Record<string, unknown>)),
];

/**
 * What only a step would show of the definitions the last profile of a chain gives, each by its own.
 * Where one leads is asked with the profile in force, so not while it cannot be put in force: that
 * says so itself.
 */
export function quietProblems(cwd: string, chain: string[]): QuietProblem[] {
  const look = (inForce: boolean) => readingUnder(chain, () => problemsOf(cwd, chain, inForce));
  const last = chain.at(-1);
  try {
    return underProfile(cwd, last === ROOT_PROFILE ? '' : last, () => look(true));
  } catch (e) {
    if (!(e instanceof PbError)) throw e;
    return look(false);
  }
}

interface QuietProblem {
  own: OwnDefinition;
  problem: string;
  /** Nothing need be wrong: the check asks. */
  asks?: true;
}

function problemsOf(cwd: string, chain: string[], inForce: boolean): QuietProblem[] {
  const held = layersOf(cwd, chain).at(-1)?.held ?? [];
  const out: QuietProblem[] = [];
  if (!held.length) return out;
  const engine = stepEngine(cwd, chain);
  // Whether a word means anything where its example puts it is not asked: a type may say it.
  const { meansNothing: _m, ...reads } = engine;
  for (const { kind, key, own } of held) {
    const says = (problem: string) => out.push({ own, problem });
    if (inForce)
      out.push(...leadsOf(kind, key, own.parts, { cwd, chain, engine }).map((l) => ({ own, ...l })));
    const { way, verbs, example } = own.parts;
    const ways: [string, unknown][] = [
      ...(kind === 'verb' || kind === 'verb way' ? [[key, way] as [string, unknown]] : []),
      ...(kind === 'tag' ? Object.entries((verbs ?? {}) as Record<string, unknown>) : []),
      ...(kind === 'type' ? typeWays(own.parts) : []),
    ];
    for (const [verb, steps] of ways) {
      if (typeof steps !== 'string') continue;
      const bad = unreadLine(steps, engine);
      if (bad) says(`the way to ${verb} has a line the grammar does not read: "${bad.line}" (${bad.why})`);
    }
    if (kind === 'verb' && typeof way === 'string') {
      const round = roundTo(key, engine);
      if (round) says(`the way to ${key} never ends: ${round.join(' does ')}`);
    }
    if (kind === CUSTOM_STEP) {
      const step = customStepWords(key);
      for (const slot of 'key' in step ? customSlots(step) : []) {
        const none = noKind(engine, slot.kind);
        if (none) {
          says(`its slot "${slot.name}" ${none}`);
          continue;
        }
        const takes = customTakes(engine, slot);
        if ('problem' in takes) says(takes.problem);
      }
      const { gives } = own.parts as CustomStepSays;
      const none = gives === undefined ? undefined : noKind(engine, gives);
      if (none) says(`what it gives ${none}`);
    }
    if (kind === 'template function') {
      const { inputs = {}, gives } = own.parts as FunctionSays;
      for (const [what, written] of [
        ...Object.entries(inputs).map(([n, i]) => [`its input "${n}"`, i.kind]),
        ...(gives ? [['what it gives', gives]] : []),
      ]) {
        const none = noKind(engine, written);
        if (none) says(`${what} ${none}`);
      }
      // What stands for an input that is left out is of its kind too.
      for (const [name, i] of Object.entries(inputs)) {
        if (i.default === undefined || (typeof i.default === 'string' && hasReference(i.default))) continue;
        try {
          ofKind(i.default, i.kind, `the default of its input "${name}" is`);
        } catch (e) {
          says((e as Error).message);
        }
      }
    }
    if (
      typeof example === 'string' &&
      (kind === CUSTOM_STEP || engine.defs.words.some((w) => w.kind === kind && w.key === key))
    ) {
      const r = read(reads, example);
      // A value type's may be a value of it.
      if (!r.ok && kind !== 'valuetype') says(`its example does not read: "${example}" (${r.message})`);
      else if (!r.ok && isValueOf(key, example, chain) === false)
        says(`its example is no value of it, and no line: "${example}"`);
      else if (kind === CUSTOM_STEP && !customStepsWritten(example).includes(customKey(key)))
        says(`its example does not write it: "${example}" (${customLine(key)} does)`);
    }
  }
  return out;
}

/** The files of a profile that make a definition and do not export it, each with its line: no reader finds it. */
export const unexported = (cwd: string, profile: string): { file: string; line: number }[] =>
  profileFiles(cwd, profile)
    .filter((path) => path.endsWith('.ts'))
    .flatMap((path) => {
      try {
        const line = unexportedDefinition(path);
        return line === undefined ? [] : [{ file: toPosix(relative(cwd, path)), line }];
      } catch (e) {
        // One that cannot be read is told of as such, with the definitions that cannot be one.
        if (!(e instanceof PbError)) throw e;
        return [];
      }
    });

/** The first of them that a definition's own file says, as the error of writing it. */
export function needNoQuietProblem(cwd: string, chain: string[], path: string): void {
  const bad = quietProblems(cwd, chain).find((p) => p.own.path === path && !p.asks);
  if (bad) throw new PbError('E_CONFIG', `${bad.own.file}: ${bad.problem}`);
}
