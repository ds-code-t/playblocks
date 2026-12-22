// What is wrong with a definition that loads all the same, and shows only once a step says its word: a
// verb's steps the grammar does not read, a verb whose steps do that verb again and never end, an
// example that is no line. A run waits until a step says the word; `check`, and the writer of a
// definition, ask here.
import { type Engine, read } from '../backbone/index.ts';
import { relative } from 'node:path';
import { unexportedDefinition } from '../data/index.ts';
import { toPosix } from '../paths/index.ts';
import { PbError } from '../registry/index.ts';
import { readingUnder, stepEngine } from './core.ts';
import { parseSentence, type StepAction } from './grammar.ts';
import { layersOf, type OwnDefinition, profileFiles } from './profilefiles.ts';

/** A verb's way as its lines. */
const linesOf = (way: string): string[] =>
  way
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
/** A line that is no step: the usual way, a flow or a step by its key. */
const NO_STEP = /^(?:usual|do the usual|off|run\s+\S+)$/i;

/** The first line of a verb's way that the grammar does not read, and why; undefined when it reads them all. */
export function unreadLine(way: string, engine?: Engine): { line: string; why: string } | undefined {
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

/** What only a step would show of the definitions the last profile of a chain gives, each by its own. */
export const quietProblems = (cwd: string, chain: string[]): QuietProblem[] =>
  readingUnder(chain, () => problemsOf(cwd, chain));

interface QuietProblem {
  own: OwnDefinition;
  problem: string;
}

function problemsOf(cwd: string, chain: string[]): QuietProblem[] {
  const held = layersOf(cwd, chain).at(-1)?.held ?? [];
  const out: QuietProblem[] = [];
  if (!held.length) return out;
  const engine = stepEngine(cwd, chain);
  // Whether a word means anything where its example puts it is not asked: a type may say it.
  const { meansNothing: _m, ...reads } = engine;
  for (const { kind, key, own } of held) {
    const says = (problem: string) => out.push({ own, problem });
    const { way, verbs, example } = own.parts;
    const ways: [string, unknown][] = [
      ...(kind === 'verb' || kind === 'verb way' ? [[key, way] as [string, unknown]] : []),
      ...(kind === 'tag' ? Object.entries((verbs ?? {}) as Record<string, unknown>) : []),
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
    if (typeof example === 'string' && engine.defs.words.some((w) => w.kind === kind && w.key === key)) {
      const r = read(reads, example);
      if (!r.ok) says(`its example does not read: "${example}" (${r.message})`);
    }
  }
  return out;
}

/** The files of a profile that make a definition and do not export it, each with its line: no reader finds it. */
export const unexported = (cwd: string, profile: string): { file: string; line: number }[] =>
  profileFiles(cwd, profile)
    .filter((path) => path.endsWith('.ts'))
    .flatMap((path) => {
      const line = unexportedDefinition(path);
      return line === undefined ? [] : [{ file: toPosix(relative(cwd, path)), line }];
    });

/** The first of them that a definition's own file says, as the error of writing it. */
export function needNoQuietProblem(cwd: string, chain: string[], path: string): void {
  const bad = quietProblems(cwd, chain).find((p) => p.own.path === path);
  if (bad) throw new PbError('E_CONFIG', `${bad.own.file}: ${bad.problem}`);
}
