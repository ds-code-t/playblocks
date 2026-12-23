// The names a line gives and the names it asks for, told before anything runs: for the hints, and for the
// check of a project's specs. A name given with `as` is its own line's, and the steps nested under it know
// it too; a value saved goes on past the line. A reference to a name nothing gives reads as nothing, so a
// check that it is not there, or is empty, could never fail.
import { catalogEntry, pathHead, treeNames } from '../data/index.ts';
import { stepCalls } from '../spec-steps/index.ts';
import { references, unreadReferences } from '../template/index.ts';
import { allActions } from './bind.ts';
import { parseSentence, type StepAction, waitsForValue } from './grammar.ts';

/** The names of a line: `saves` go on past it, and `own` are over when it is. */
export function namesGiven(actions: StepAction[]): { saves: string[]; own: string[] } {
  const all = allActions(actions);
  return {
    saves: all.flatMap((a) => [...(a.saveAs ? [pathHead(a.saveAs)] : []), ...(a.as ? [a.as] : [])]),
    own: all.flatMap((a) => [...(a.nameAs ? [a.nameAs.name] : []), ...(a.each?.as ? [a.each.as] : [])]),
  };
}

/** The values a step checks for having a value (`has a value`, `has no value`, `is resolved`), as its plan says. */
function valueChecked(actions: StepAction[]): string[] {
  const out: string[] = [];
  for (const a of allActions(actions)) {
    const c = a.lex?.check;
    if (c?.claim.kind === 'valued' && c.subject.kind === 'value')
      out.push(c.subject.quote === 'template' ? `{{${c.subject.text}}}` : c.subject.text);
    if (a.expect === 'resolved' && a.subject !== undefined) out.push(a.subject);
    if (a.truth && a.truth !== 'true' && a.truth !== 'false' && a.value !== undefined) out.push(a.value);
    // One that is waited for comes from somewhere else: another test, or a run in the background.
    if (waitsForValue(a)) out.push(a.value!);
  }
  return out;
}

/** The names a line asks whether they have a value, or says what to take where they have none. */
export function namesChecked(sentence: string, actions: StepAction[]): string[] {
  const asked = valueChecked(actions).flatMap((text) => references(text).map((r) => pathHead(r.raw)));
  const orElse = sentence.matchAll(
    /\$(?:default|hasValue|hasNoValue|ifEmpty|required)\(\s*([A-Za-z_][\w-]*)/g,
  );
  return [...asked, ...[...orElse].map((m) => m[1]!)];
}

/** The plain names a line's references begin with, but for those of one that cannot be read. */
export function namesAsked(sentence: string): string[] {
  const unread = new Set(unreadReferences(sentence).map((x) => x.raw));
  const out = new Set<string>();
  for (const r of references(sentence)) {
    // A name may hold spaces (`{{first name}}`): it ends at a dot, a bracket or the reference's end.
    const head = /^[A-Za-z_][\w -]*(?=[.[]|$)/.exec(r.raw)?.[0].trim();
    if (head && !unread.has(r.raw) && !['it', 'true', 'false', 'null'].includes(head)) out.add(head);
  }
  return [...out];
}

/** What is said of a name that was another line's own. */
export const saidOver = (name: string): string =>
  `{{${name}}} is a name another line gave with \`as\`, and only that line and the steps nested under it know it: a line that saves it (save … as "${name}") keeps it for the steps after`;

/** The step calls of a file whose sentence is written whole and read as it stands, with the names each gives. */
function linesOf(text: string) {
  return stepCalls(text).flatMap((c) => {
    const { sentence } = c;
    if (sentence === undefined || c.dynamic) return [];
    // Only a line that says so gives a name; the others are not read.
    if (!/\b(?:as|set)\b/.test(sentence)) return [{ ...c, sentence, saves: [], own: [] }];
    try {
      const { saves, own } = namesGiven(parseSentence(sentence).actions);
      // A whenever line saves as its step runs.
      const later = [...sentence.matchAll(/\bsave\b.*?\bas "([^"]+)"/g)].map((m) => m[1]!);
      return [{ ...c, sentence, saves: [...saves, ...later], own }];
    } catch {
      // A line of another profile's words: whatever stands after `as` may go on past it.
      return [
        { ...c, sentence, saves: [...sentence.matchAll(/\bas "([^"]+)"/g)].map((m) => m[1]!), own: [] },
      ];
    }
  });
}

/** The names a line asks whether they are there, as `namesChecked` tells them; none for one that does not read. */
function checkedIn(sentence: string): string[] {
  try {
    return namesChecked(sentence, parseSentence(sentence).actions);
  } catch {
    return namesAsked(sentence);
  }
}

/** What gives the names of a project: lines that save, its data, and the code between its steps. */
interface Kept {
  names: Set<string>;
  /** Names a line gives as its own. */
  own: Set<string>;
  code: string;
}

/** What gives the names of a project, from the texts of all its files with steps. */
export function namesKept(texts: string[], cwd?: string): Kept {
  const kept: Kept = { names: new Set([...treeNames(cwd), ...GIVEN]), own: new Set(), code: '' };
  for (const text of texts) {
    const lines = linesOf(text);
    for (const l of lines) {
      for (const n of l.saves) kept.names.add(n);
      for (const n of l.own) kept.own.add(n);
    }
    // The code with its steps taken out, from the last to the first.
    kept.code += lines.reduceRight((t, l) => t.slice(0, l.text.start) + t.slice(l.text.end), text);
  }
  return kept;
}

/**
 * The references of a file to a name nothing in the project gives, a misspelt one most likely, and those to
 * a name that was another line's own. What the code between the steps says may be a name it sets
 * (`data.set('total', …)`, `{ total }`), and so is no slip. `kept` is asked only where a line needs it.
 */
export function nameProblems(
  text: string,
  kept: () => Kept,
  cwd?: string,
): { line: number; problem: string; sentence: string; hint: string }[] {
  const lines = linesOf(text);
  /** A slip: what is said of it, where it is none of another line's. */
  const slip = (name: string): string | undefined => {
    const { names, own, code } = kept();
    if (names.has(name) || catalogEntry(name, 'data', cwd) || catalogEntry(name, 'call', cwd))
      return undefined;
    const word = name.replaceAll(' ', '\\s');
    if (own.has(name))
      return new RegExp(`['"\`]${word}['"\`.[]|\\b${word}\\s*[:,}]`).test(code) ? undefined : saidOver(name);
    return new RegExp(`\\b${word}\\b`).test(code)
      ? undefined
      : `nothing in the project saves "${name}" or gives it another way: a misspelt name reads as nothing`;
  };
  return lines.flatMap((l) => {
    const around = lines.filter((x) => x.start <= l.start && l.end <= x.end).flatMap((x) => x.own);
    return namesAsked(l.sentence).flatMap((n) => {
      const problem = around.includes(n) ? undefined : slip(n);
      return problem && !checkedIn(l.sentence).includes(n)
        ? [{ line: l.line, problem, sentence: l.sentence, hint: 'unknown-key' }]
        : [];
    });
  });
}
/** The names PlayBlocks gives itself: the row of a table test, and what a loop goes through. */
const GIVEN = ['row', 'rows', 'current', 'pass'];
