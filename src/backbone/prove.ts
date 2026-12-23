// The proof engine: builds the parser from the templates and words and reports everything that
// stands in the way of "every line has at most one reading".
//
// What is checked, in order:
//   1. the definitions are well formed and complete (every word has the forms its kind needs and
//      fills the templates its kind needs; every slot a template names exists);
//   2. a variant only narrows its parent;
//   3. no word can begin two joiner classes, and no two names can stand side by side;
//   4. the LR tables built from the templates and words have no conflict;
//   5. every example sentence reads, and every refused sentence is refused.
// 1 to 4 are the proof; 5 shows it on real sentences.
//
// The result is kept under a hash of all definitions. The passing hash lives in Git
// (src/backbone/proof.json): a run with the same hash answers from it, and any change to a
// definition changes the hash and runs the proof again.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { hashDefinitions, type Problem, tabled } from './compile.ts';
import { DEFINITIONS } from './definitions.ts';
import { type Built, buildOf, ENGINE_VERSION, type Engine, engineOver, read } from './engine.ts';
import { EXAMPLES, type Example, REFUSED } from './examples.ts';
import type { Definitions } from './language.ts';
import { LastUsed } from '../registry/index.ts';

/** How many grammars a process keeps: more than the profiles of a project, each with a grammar of its own. */
export const KEPT_GRAMMARS = 24;

const PROOF_FILE = join(import.meta.dirname, 'proof.json');

export interface Counts {
  kinds: number;
  templates: number;
  words: number;
  forms: number;
  productions: number;
  terminals: number;
  states: number;
}

interface StoredProof {
  hash: string;
  engine: string;
  mode: 'lalr' | 'lr1';
  counts: Counts;
  examples: number;
  refused: number;
}

export interface ExampleProblem {
  text: string;
  /** `no reading`: it should read and does not. `reads`: it should be refused and reads. */
  kind: 'no reading' | 'reads';
  at?: number;
  message: string;
}

export interface ProofResult {
  ok: boolean;
  hash: string;
  mode: 'lalr' | 'lr1';
  /** `stored`: the passing proof kept in Git has this hash, so nothing was built. `run`: built now. */
  from: 'stored' | 'run';
  /** How the proof kept in Git stands against these definitions. */
  stored: 'current' | 'stale' | 'missing';
  counts: Counts;
  problems: Problem[];
  examples: { read: number; of: number; refused: number; refusedOf: number; problems: ExampleProblem[] };
}

/** What only explains a definition, and decides no reading. */
const EXPLAINS = ['about', 'example', 'what', 'fixed', 'marks', 'miss'];

/** A hash of everything the proof and the examples rest on. */
export function hashOf(defs: Definitions, mode: 'lalr' | 'lr1' = 'lalr'): string {
  return hashDefinitions(defs, `${ENGINE_VERSION}/${mode}`, EXPLAINS);
}

export function readStored(file = PROOF_FILE): StoredProof | undefined {
  if (!existsSync(file)) return undefined;
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as StoredProof;
  } catch {
    return undefined;
  }
}

/** Reads every example: each must have a reading, and each refused sentence must have none. */
export function checkExamples(
  engine: Engine,
  examples: Example[] = EXAMPLES,
  refused: { text: string; why: string }[] = REFUSED,
): ProofResult['examples'] {
  const problems: ExampleProblem[] = [];
  let ok = 0;
  let refusedOk = 0;
  for (const e of examples) {
    const r = read(engine, e.text);
    if (r.ok) ok++;
    else problems.push({ text: e.text, kind: 'no reading', at: r.at, message: r.message });
  }
  for (const e of refused) {
    const r = read(engine, e.text);
    if (!r.ok) refusedOk++;
    else problems.push({ text: e.text, kind: 'reads', message: `it should be refused: ${e.why}` });
  }
  return { read: ok, of: examples.length, refused: refusedOk, refusedOf: refused.length, problems };
}

/** The tables used last, some 10 MB each: a day of the Workbench tries new ones with every word it writes. */
const built = new LastUsed<Built>(KEPT_GRAMMARS);
/** The engine for a set of definitions, its tables built once while they are in use. */
export function engineFor(defs: Definitions = DEFINITIONS, mode: 'lalr' | 'lr1' = 'lalr'): Engine {
  const of = tabled(defs);
  return engineOver(
    defs,
    built.get(hashDefinitions(of, mode), () => buildOf(of, { mode })),
  );
}

export function countsOf(engine: Engine): Counts {
  return {
    kinds: engine.defs.kinds.length,
    templates: engine.defs.templates.length,
    words: engine.defs.words.length,
    forms: engine.compiled.forms.length,
    productions: engine.compiled.productions.length,
    terminals: engine.tables.terminals.length,
    states: engine.tables.states,
  };
}

interface ProveOptions {
  mode?: 'lalr' | 'lr1';
  /** Build and check even when the stored proof has the same hash. */
  force?: boolean;
  /** Store the passing proof. Only the build of PlayBlocks itself does this (`npm run backbone`). */
  write?: boolean;
  file?: string;
  examples?: Example[];
  refused?: { text: string; why: string }[];
}

export function prove(defs: Definitions = DEFINITIONS, opts: ProveOptions = {}): ProofResult {
  const mode = opts.mode ?? 'lalr';
  const file = opts.file ?? PROOF_FILE;
  const hash = hashOf(defs, mode);
  const stored = readStored(file);
  const examples = opts.examples ?? EXAMPLES;
  const refused = opts.refused ?? REFUSED;
  if (!opts.force && stored?.hash === hash)
    return {
      ok: true,
      hash,
      mode,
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
    };
  const engine = engineFor(defs, mode);
  const checked = checkExamples(engine, examples, refused);
  const ok = engine.problems.length === 0 && checked.problems.length === 0;
  const counts = countsOf(engine);
  // The kept proof is current when it is the proof of these definitions, whichever tables it used.
  let state: ProofResult['stored'] = stored
    ? stored.hash === hashOf(defs, stored.mode)
      ? 'current'
      : 'stale'
    : 'missing';
  if (ok && opts.write) {
    const record: StoredProof = {
      hash,
      engine: ENGINE_VERSION,
      mode,
      counts,
      examples: checked.of,
      refused: checked.refusedOf,
    };
    writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
    state = 'current';
  }
  return { ok, hash, mode, from: 'run', stored: state, counts, problems: engine.problems, examples: checked };
}
