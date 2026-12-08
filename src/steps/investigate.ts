// The "needs investigation" marker (Dan, voice, 2026-12-05 22:07, locked; a rule for every failure
// in PlayBlocks). A failure is checked against a fixed list of known causes. When one explains it,
// the error already says so. When none does, or the sources disagree, or something could not be
// checked, the gap is written into the run record as a structured marker: what is known, what is
// not explained, and where the evidence is. No intelligence here: agents read the markers later.
import type { Evidence } from '../snapshot/index.ts';
import { BUILTIN_CAUSES } from './causes.ts';

export interface Investigation {
  needed: true;
  /** What the failure said, first line. */
  failure: string;
  /** What is known: the cause that matched, the element's level and reason. */
  known: string[];
  /** Why it is flagged. */
  why: string[];
  /** Where the evidence is, relative to the test's record. */
  evidence: string[];
}

/**
 * Known causes, each a pattern in the failure message and what it means: the pattern entries of
 * the possible-cause registry (G135), worded tentatively (G134).
 */
export const KNOWN_CAUSES: { cause: string; re: RegExp }[] = BUILTIN_CAUSES.filter((c) =>
  c.when.startsWith('/'),
).map((c) => {
  const m = /^\/(.+)\/([a-z]*)$/s.exec(c.when) as RegExpExecArray;
  return { cause: c.cause, re: new RegExp(m[1], m[2]) };
});

/**
 * Whether a failure needs a closer look, and what to write. `evidence` is what the failure copy
 * found for the elements the error names; `files` is where it was kept.
 */
export function investigationOf(
  messages: string[],
  evidence: Evidence[] = [],
  files: string[] = [],
): Investigation | undefined {
  const text = messages.join('\n');
  const first = (messages[0] ?? '').split('\n')[0].slice(0, 300);
  const known: string[] = [];
  const why: string[] = [];
  for (const k of KNOWN_CAUSES) if (k.re.test(text)) known.push(k.cause);
  for (const e of evidence) {
    known.push(`${e.ref} (${e.role} "${e.name}"): ${e.level}${e.why ? `, ${e.why}` : ''}`);
    for (const [f, list] of Object.entries(e.claims))
      if (list.length > 1 && new Set(list.map((c) => JSON.stringify(c.v))).size > 1)
        why.push(
          `sources disagree on ${e.ref}'s ${f}: ${list.map((c) => `${c.s} ${JSON.stringify(c.v)}`).join(', ')}`,
        );
    for (const u of e.unknown) why.push(`could not check on ${e.ref}: ${u}`);
  }
  const explained = known.length > evidence.length || evidence.some((e) => e.why || e.reveal?.length);
  if (!explained) why.unshift('no known cause explains this failure');
  if (!why.length) return undefined;
  return { needed: true, failure: first, known, why, evidence: files };
}
