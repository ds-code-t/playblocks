// The names a line gives and the names it asks for, told before anything runs: for the hints, and for the
// check of a project's specs. A name given with `as` is its own line's, and the steps nested under it know
// it too; a value saved goes on past the line. A reference to a name nothing gives reads as nothing, so a
// check that it is not there, or is empty, could never fail.
import { catalogEntry, pathHead, treeNames } from '../data/index.ts';
import { stepCalls } from '../spec-steps/index.ts';
import { hasReference, namesOf, references, scan, unreadReferences } from '../template/index.ts';
import { allActions } from './bind.ts';
import { parseSentence, type StepAction, waitsForValue } from './grammar.ts';

/**
 * The names of a line: `saves` go on past it, and `own` are over when it is. `made` are those of `saves` that
 * it writes as references and makes where nothing has them (`insert "x" into {{basket}}`, `set {{total}} to 5`).
 */
export function namesGiven(actions: StepAction[]): { saves: string[]; own: string[]; made: string[] } {
  const all = allActions(actions);
  const made = all.flatMap((a) => {
    const name = a.orSaved ?? (a.saveHow?.mode === 'insert' ? a.saveAs : undefined);
    return name === undefined ? [] : [pathHead(name)];
  });
  return {
    made,
    saves: [
      ...made,
      ...all.flatMap((a) => [
        // An entry of the ledger is read by the ledger's name alone.
        ...(a.saveAs && a.saveTo !== 'ledger' ? [pathHead(a.saveAs)] : []),
        ...(a.as ? [a.as] : []),
        // A given line's name is known to the rest of the test.
        ...(a.define ? [pathHead(a.define.name)] : []),
      ]),
    ],
    own: all.flatMap((a) => [...(a.nameAs ? [a.nameAs.name] : []), ...(a.each?.as ? [a.each.as] : [])]),
  };
}

/** The values a step checks for having a value (`has a value`, `has no value`, `is resolved`, `is saved`), as its plan says. */
function valueChecked(actions: StepAction[]): string[] {
  const out: string[] = [];
  for (const a of allActions(actions)) {
    const c = a.lex?.check;
    if (c?.claim.kind === 'valued' && c.subject.kind === 'value')
      out.push(c.subject.quote === 'template' ? `{{${c.subject.text}}}` : c.subject.text);
    if ((a.expect === 'resolved' || a.expect === 'saved') && a.subject !== undefined) out.push(a.subject);
    if (a.truth && !/^(?:itself|true|false)$/.test(a.truth) && a.value !== undefined) out.push(a.value);
    // One that is waited for comes from somewhere else: another test, or a run in the background.
    if (waitsForValue(a)) out.push(a.value!);
  }
  return out;
}

/** The names a line asks whether they have a value, or says what to take where they have none. */
export function namesChecked(sentence: string, actions: StepAction[]): string[] {
  const asked = valueChecked(actions).flatMap((text) => references(text).flatMap((r) => namesOf(r.raw)));
  const orElse = sentence.matchAll(
    /\$(?:default|hasValue|hasNoValue|ifEmpty|required)\(\s*(?:`([^`]+)`|([\p{L}_][\p{L}\p{N}_-]*))/gu,
  );
  return [...asked, ...[...orElse].map((m) => (m[1] ?? m[2])!)];
}

/** The names a line's references start from, but for those of one that cannot be read. */
export function namesAsked(sentence: string): string[] {
  const unread = new Set(unreadReferences(sentence).map((x) => x.raw));
  // In a text of the line a quote is written `\"`.
  const names = references(sentence).flatMap((r) =>
    unread.has(r.raw) ? [] : namesOf(r.raw.replaceAll('\\"', '"')),
  );
  // `$current` is a loop's own word, and `it` what the phrase before gave.
  return [...new Set(names)].filter((n) => !n.startsWith('$') && n !== 'it');
}

/** What is said of a name that was another line's own. */
export const saidOver = (name: string): string =>
  `{{${name}}} is a name another line gave with \`as\`, and only that line and the steps nested under it know it: a line that saves it (save … as "${name}") keeps it for the steps after`;

/**
 * The step calls of a file whose sentence is written whole and read as it stands, with the names each gives;
 * `comments` hears where its comments are.
 */
function linesOf(text: string, comments?: (at: Range) => void) {
  return stepCalls(text, comments ? { comments } : {}).flatMap((c) => {
    const { sentence } = c;
    if (sentence === undefined || c.dynamic) return [];
    // Only a line that says so gives a name; the others are not read.
    if (!/\b(?:as|set|insert|given)\b/.test(sentence)) return [{ ...c, sentence, saves: [], own: [] }];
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

/** A stretch of a file's text. */
interface Range {
  start: number;
  end: number;
}

/** What gives the names of a project: lines that save, its data, and the code between its steps. */
interface Kept {
  names: Set<string>;
  /** Names put together as the step runs (`total-{{user}}`, `` `row-${n}` `` in code), by what is written of them. */
  like: RegExp[];
  /** Names a line gives as its own. */
  own: Set<string>;
  code: string;
}

const escaped = (text: string): string => text.replace(/[$()*+.?[\\\]^{|}]/g, '\\$&');
/** A name written with holes in it, as the names it may be; undefined for one with nothing else written. */
const likeName = (pieces: string[]): RegExp[] =>
  pieces.some((p) => p.trim()) ? [new RegExp(`^${pieces.map(escaped).join('.+')}$`, 'u')] : [];

/** The names code may put together as it runs: a text with holes in it, and one that something is put to. */
function likeInCode(code: string): RegExp[] {
  const texts = [...code.matchAll(/`([^`]*\$\{[^`]*)`/g)].map((m) => m[1]!.split(/\$\{[^}]*\}/));
  const before = [...code.matchAll(/(['"])((?:(?!\1)[^\\\n])+)\1\s*\+/g)].map((m) => [m[2]!, '']);
  const after = [...code.matchAll(/\+\s*(['"])((?:(?!\1)[^\\\n])+)\1/g)].map((m) => ['', m[2]!]);
  return [...texts, ...before, ...after]
    .filter((pieces) => pieces.some((p) => /[\p{L}\p{N}]/u.test(p)))
    .flatMap(likeName);
}

/** What gives the names of a project, from the texts of all its scripts: a fixture and a helper save as a spec does. */
export function namesKept(texts: string[], cwd?: string): Kept {
  const kept: Kept = { names: new Set([...treeNames(cwd), ...GIVEN]), like: [], own: new Set(), code: '' };
  for (const text of texts) {
    const said: Range[] = [];
    const lines = linesOf(text, (at) => said.push(at));
    for (const l of lines) {
      for (const n of l.saves)
        if (hasReference(n))
          kept.like.push(...likeName(scan(n).map((p) => (p.kind === 'text' ? p.text : ''))));
        else kept.names.add(n);
      for (const n of l.own) kept.own.add(n);
    }
    // The code with its steps and its comments taken out, from the last to the first.
    const code = [...lines.map((l) => l.text), ...said]
      .sort((a, b) => b.start - a.start)
      .reduce((t, at) => t.slice(0, at.start) + t.slice(at.end), text);
    for (const m of code.matchAll(/\bas\s+"([^"\n]*\$\{[^"\n]*)"/g))
      kept.like.push(...likeName(m[1]!.split(/\$\{[^}]*\}/)));
    kept.like.push(...likeInCode(code));
    kept.code += code;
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
    const { names, like, own, code } = kept();
    if (names.has(name) || catalogEntry(name, 'data', cwd) || catalogEntry(name, 'call', cwd))
      return undefined;
    const word = escaped(name).replaceAll(' ', '\\s');
    const alone = `(?<![\\p{L}\\p{N}_])${word}(?![\\p{L}\\p{N}_])`;
    if (own.has(name))
      return new RegExp(`['"\`]${word}['"\`.[]|${alone}\\s*[:,}]`, 'u').test(code)
        ? undefined
        : saidOver(name);
    return like.some((l) => l.test(name)) || new RegExp(alone, 'u').test(code)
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
