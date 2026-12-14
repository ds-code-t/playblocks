// The grammar a project's steps are read with (the grammar core, 2026-12-13): the shipped
// definitions of the backbone, the element types the project has (the catalog, its profiles and its
// own types, from src/describe), and the project's own kinds, templates and words in `grammar.json`
// at the project's root. The whole set goes through the proof; a set that does not pass is not used,
// and the error says why. Built once for each set, and again when the set changes.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  DEFINITIONS,
  type Engine,
  engineFor,
  type ProjectDefinitions,
  readProject,
  withProject,
} from '../backbone/index.ts';
import { dataFile } from '../data/index.ts';
import { categoryNames } from '../describe/index.ts';
import { PbError } from '../registry/index.ts';

/** The project's own definitions, read from `grammar.json` at the project's root. */
export const GRAMMAR_FILE = 'grammar.json';

let given: ProjectDefinitions | undefined;
let fromFile: { file: string; mtime: number; defs: ProjectDefinitions } | undefined;
const built = new Map<string, Engine>();

/** Use these project definitions (a test, or a tool) in place of the project's file. */
export function useGrammar(defs: ProjectDefinitions | undefined): void {
  given = defs;
}

function projectFile(cwd: string): ProjectDefinitions | undefined {
  const file = join(cwd, GRAMMAR_FILE);
  if (!existsSync(file)) return undefined;
  const mtime = statSync(file).mtimeMs;
  if (fromFile?.file !== file || fromFile.mtime !== mtime)
    fromFile = { file, mtime, defs: readProject(file) };
  return fromFile.defs;
}

/** The names of the project's pattern library (data/patterns), each a value type of a Match. */
function patternNames(cwd: string): string[] {
  for (const f of ['patterns.yaml', 'patterns.yml', 'patterns.json']) {
    let v: unknown;
    try {
      v = dataFile(f, cwd);
    } catch {
      continue;
    }
    if (v && typeof v === 'object' && !Array.isArray(v))
      return Object.keys(v).filter((k) => /^[a-z][\w-]*$/.test(k));
  }
  return [];
}

const title = (k: string): string => k.replace(/(^|[\s-])([a-z])/g, (_, a, b) => `${a}${b.toUpperCase()}`);

/** The engine every step of this project is read with. */
export function stepEngine(cwd: string = process.cwd()): Engine {
  const project = given ?? projectFile(cwd) ?? {};
  const shipped = new Set(
    DEFINITIONS.words
      .filter((w) => w.kind === 'type')
      .flatMap((w) => [w.key, ...Object.values(w.forms ?? {})].map((x) => x.toLowerCase())),
  );
  for (const w of DEFINITIONS.words) for (const a of w.aliases ?? []) shipped.add(a.text.toLowerCase());
  const own = new Set((project.words ?? []).map((w) => w.key.toLowerCase()));
  // The project's element types (its profiles and its own) are words of the grammar like the shipped ones.
  const types: { key: string; kind: string }[] = categoryNames()
    .filter((k) => !k.includes('*') && !shipped.has(k) && !own.has(k))
    .map((k) => ({ key: title(k), kind: 'type' }));
  // The pattern library's names are value types: `every caseId Match in "{{email}}"`.
  const words = new Set(DEFINITIONS.words.map((w) => w.key));
  for (const k of patternNames(cwd))
    if (!words.has(k) && !own.has(k)) types.push({ key: k, kind: 'valuetype' });
  const key = JSON.stringify([types.map((t) => t.key), project]);
  let e = built.get(key);
  if (!e) {
    const merged = withProject(DEFINITIONS, { ...project, words: [...(project.words ?? []), ...types] });
    if (merged.problems.length)
      throw new PbError('E_CONFIG', `the project's grammar does not load: ${merged.problems[0].message}`, {
        possibleCause: `this may be because ${GRAMMAR_FILE} changes a word it may not (npx playblocks grammar.prove --definitions ${GRAMMAR_FILE} says all)`,
        candidates: merged.problems.slice(1, 6).map((p) => p.message),
      });
    const base = engineFor(merged.defs);
    if (base.problems.length)
      throw new PbError(
        'E_CONFIG',
        `the project's grammar does not pass the proof: ${base.problems[0].message}`,
        {
          possibleCause: `this may be because a word or template in ${GRAMMAR_FILE} or a type of the project clashes with another (npx playblocks grammar.prove --definitions ${GRAMMAR_FILE} says all)`,
          candidates: base.problems.slice(1, 6).map((p) => p.message),
        },
      );
    // A name no definition has is a type of its own (the fallback `Custom *`).
    e = { ...base, openNames: true };
    built.set(key, e);
  }
  return e;
}

/** The project's grammar file, when it has one (for the commands and the Workbench). */
export function grammarFileOf(cwd: string = process.cwd()): string | undefined {
  const file = join(cwd, GRAMMAR_FILE);
  return existsSync(file) ? file : undefined;
}

/** The project's definitions as JSON text, for tools that show them. */
export function grammarText(cwd: string = process.cwd()): string | undefined {
  const f = grammarFileOf(cwd);
  return f ? readFileSync(f, 'utf8') : undefined;
}
