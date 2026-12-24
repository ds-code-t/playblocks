// What is wrong with a definition that loads all the same, and shows only once a step says its word: a
// verb's steps the grammar does not read (a type's way of doing it too), a verb whose steps do that verb
// again and never end, a verb no line can say or none there is, a kind no value is of, a default that is
// not of its kind, an example that is no line or no call, a query, a name or a file that leads nowhere
// (`leadsto.ts`). A run waits until a step says the word;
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
import { filesLost, unexportedDefinition } from '../data/index.ts';
import { toPosix } from '../paths/index.ts';
import { kinds, partsOfKind, PbError } from '../registry/index.ts';
import { stepCalls } from '../spec-steps/index.ts';
import { checkTemplate, hasReference, slipsIn, unreadReferences } from '../template/index.ts';
import { readingUnder, stepEngine } from './core.ts';
import { type Variants, variantList } from '../element-types/index.ts';
import { CUSTOM_STEP, customLine, type CustomStepSays } from './customstep.ts';
import { codeIn } from './definitioncode.ts';
import type { FunctionSays } from './functions.ts';
import { parseSentence, type Plan, readClaim, type StepAction } from './grammar.ts';
import { ofKind } from './ofkind.ts';
import { isValueOf, leadsOf, namesNoType, nearest, orLike } from './leadsto.ts';
import { layersOf, type OwnDefinition, profileFiles, ROOT_PROFILE } from './profilefiles.ts';
import { underProfile } from './profiles.ts';
import { isUsual, linesOfWay } from './ways.ts';

/** The first line of a verb's way that the grammar does not read, and why; undefined when it reads them all. */
function unreadLine(way: string, engine?: Engine): { line: string; why: string } | undefined {
  for (const line of linesOfWay(way)) {
    try {
      parseSentence(line, engine);
    } catch (e) {
      return { line, why: (e as Error).message };
    }
  }
  return undefined;
}

/** What is wrong with an example by what its kind says it is asked to be; a word of a kind the project adds is said in a line. */
function exampleProblem(
  { kind, key, example }: { kind: string; key: string; example: string },
  engine: Engine,
  chain: string[],
): string | undefined {
  const def = kinds().find((k) => k.id === kind);
  const reads = def ? partsOfKind(def).find((p) => p.key === 'example')?.reads : 'line';
  if (!reads) return undefined;
  if (reads === 'call') {
    const call = `$${key}(`;
    const [unread] = unreadReferences(hasReference(example) ? example : `{{${example}}}`);
    if (unread) return `its example does not read: "${example}" (${unread.why})`;
    return example.includes(call) ? undefined : `its example does not call it: "${example}" (${call}…) does)`;
  }
  // Whether a word means anything where its example puts it is not asked: a type may say it.
  const { meansNothing: _m, ...reading } = engine;
  const r = read(reading, example);
  if (!r.ok && reads === 'value')
    return isValueOf(key, example, chain) === false
      ? `its example is no value of it, and no line: "${example}"`
      : undefined;
  if (!r.ok) return `its example does not read: "${example}" (${r.message})`;
  return kind === CUSTOM_STEP && !customStepsWritten(example).includes(customKey(key))
    ? `its example does not write it: "${example}" (${customLine(key)} does)`
    : undefined;
}

/** The first step in the code of a definition that the grammar does not read, and why. */
function unreadInCode(own: OwnDefinition, engine: Engine): { line: string; why: string } | undefined {
  for (const { code } of codeIn(own.parts))
    for (const { sentence, how, dynamic, profile, grammar } of stepCalls(code)) {
      // One put together as it runs, or under a profile of its own, is read then.
      if (sentence === undefined || dynamic || profile !== undefined || grammar.length) continue;
      try {
        if (how === 'test') readClaim(sentence, engine);
        else parseSentence(sentence, engine);
      } catch (e) {
        return { line: sentence, why: (e as Error).message };
      }
    }
  return undefined;
}

/** What stands in code that is no code: a comment, and what a text says (its quotes stay). */
const NO_CODE = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|(["'`])(?:\\[\s\S]|(?!\1)[^\\])*\1/g;

/** What a function takes of its first input by its names (`async ({ row, colour: c }) => …`), where it is written so. */
const takenByName = (code: string): string[] =>
  (
    /^(?:async\s+)?(?:function\b\s*)?\w*\s*\(\s*\{([^{}]*)\}/.exec(
      code.replace(NO_CODE, (_all, quote) => (quote ? quote + quote : ' ')).trim(),
    )?.[1] ?? ''
  )
    .split(',')
    .flatMap((x) => /^\s*(\w+)/.exec(x)?.[1] ?? []);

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
    for (const line of linesOfWay(wayOf(key) ?? '')) {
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
 * says so itself. `written`: the file that is being written, whose steps in code are asked too (`check` reads
 * those of every file with the tests' and the flows'). `runs`: what a line of a way gets wrong of what it runs,
 * asked by who has read the project's flows.
 */
export function quietProblems(
  cwd: string,
  chain: string[],
  more: { written?: string; runs?: (plan: Plan) => Said[] } = {},
): QuietProblem[] {
  const look = (inForce: boolean) => readingUnder(chain, () => problemsOf(cwd, chain, inForce, more));
  const last = chain.at(-1);
  try {
    return underProfile(cwd, last === ROOT_PROFILE ? '' : last, () => look(true));
  } catch (e) {
    if (!(e instanceof PbError)) throw e;
    return look(false);
  }
}

interface Said {
  problem: string;
  /** Nothing need be wrong: the check asks. */
  asks?: true;
}
interface QuietProblem extends Said {
  own: OwnDefinition;
}

function problemsOf(
  cwd: string,
  chain: string[],
  inForce: boolean,
  { written, runs }: NonNullable<Parameters<typeof quietProblems>[2]>,
): QuietProblem[] {
  const { held = [], waiting = [] } = layersOf(cwd, chain).at(-1) ?? {};
  const out: QuietProblem[] = [];
  if (!held.length && !waiting.length) return out;
  const engine = stepEngine(cwd, chain);
  const verbsHere = engine.defs.words.filter((w) => w.kind === 'verb').map((w) => w.key);
  // Which functions there are is known with the profile in force.
  const unread = (text: string): string[] => (inForce ? checkTemplate(text) : []);
  // A `while` that asks what is not there never holds, and nothing else would say so.
  for (const own of [...waiting, ...held.map((h) => h.own)]) {
    const when = own.parts.while === undefined ? '' : String(own.parts.while);
    for (const why of unread(when)) out.push({ own, problem: `its \`while\` does not read: ${why}` });
    for (const { said, like } of slipsIn(when))
      out.push({
        own,
        problem: `its \`while\` asks "${said}", which is not there${orLike([like])}`,
        asks: true,
      });
  }
  for (const { kind, key, own } of held) {
    const says = (problem: string) => out.push({ own, problem });
    if (inForce)
      out.push(...leadsOf(kind, key, own.parts, { cwd, chain, engine }).map((l) => ({ own, ...l })));
    if (own.path === written) {
      const bad = unreadInCode(own, engine);
      if (bad) says(`a step in its code does not read: "${bad.line}" (${bad.why})`);
    }
    for (const { name, line } of filesLost(own.path))
      out.push({
        own,
        problem: `it names the file "${name}" (line ${line}), and from here there is no such file`,
        asks: true,
      });
    const { way, verbs, example, uses, variantOf, above } = own.parts;
    const ways: [string, unknown][] = [
      ...(kind === 'verb' || kind === 'verb way' ? [[key, way] as [string, unknown]] : []),
      ...(kind === 'tag' ? Object.entries((verbs ?? {}) as Record<string, unknown>) : []),
      ...(kind === 'type' ? typeWays(own.parts) : []),
    ];
    for (const [verb, steps] of ways) {
      if (typeof steps !== 'string') continue;
      if (!verbsHere.includes(verb)) {
        says(
          `it does "${verb}" a way of its own, and there is no verb of that name${orLike(nearest(verb, verbsHere))}`,
        );
        continue;
      }
      if (kind !== 'verb' && isUsual(steps)) continue;
      const bad = unreadLine(steps, engine);
      if (bad) says(`the way to ${verb} has a line the grammar does not read: "${bad.line}" (${bad.why})`);
      else
        for (const line of linesOfWay(steps)) {
          const cannot = (why: string) =>
            says(`the way to ${verb} has a line that no step can do: "${line}" (${why})`);
          unread(line).forEach(cannot);
          for (const { problem, asks } of runs?.(parseSentence(line, engine)) ?? [])
            if (asks) out.push({ own, problem: `the way to ${verb} ${problem}`, asks });
            else cannot(problem);
          out.push(
            ...namesNoType(line, engine).map((l) => ({
              own,
              ...l,
              problem: `the way to ${verb} ${l.problem}`,
            })),
          );
        }
    }
    if (kind === 'verb' && way !== undefined && [uses, variantOf, above].every((x) => x === undefined))
      says(
        `no line can say \`${key}\`: its \`uses\` says where it stands ([{ template: 'action.do', accepts: { Obj: 'ActThing' } }], in front of a thing)`,
      );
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
      const slots = 'key' in step ? customSlots(step).map((s) => s.name) : [];
      const odd = codeIn(own.parts.run)
        .flatMap(({ code }) => takenByName(code))
        .find((n) => !slots.includes(n));
      if (odd !== undefined)
        says(
          `its code takes "${odd}", which is no slot of it${slots.length ? ` (its slots: ${slots.join(', ')})` : ''}`,
        );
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
    if (typeof example === 'string') {
      const wrong = exampleProblem({ kind, key, example }, engine, chain);
      if (wrong) says(wrong);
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
  const bad = quietProblems(cwd, chain, { written: path }).find((p) => p.own.path === path && !p.asks);
  if (bad) throw new PbError('E_CONFIG', `${bad.own.file}: ${bad.problem}`);
}
