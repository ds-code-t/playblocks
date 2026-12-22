// A spec file's real nesting: which steps sit inside the callback of which, so
// the save check can run the `it` reach rule over the tree as written. `it` in a nested step reaches
// its parent only through a colon and a subject (`for every Row:`); under a subjectless header
// (`repeat 3 times:`) it has nothing to point at, a save-time error. Parsing only: nothing runs.
import { unsureTypeForms } from '../element-types/index.ts';
import { stepCalls } from '../spec-steps/index.ts';
import { checkItReach, handsDownSubject, type StepNode } from './itreach.ts';

/** One step of a file: its sentence, line, where its call spans, and the steps inside it. */
interface SpecStep extends StepNode {
  line: number;
  /** The named profile its file switches on around it. */
  profile?: string;
  start: number;
  end: number;
  children: SpecStep[];
}

/** Every step of a spec file as a tree: a step inside another's call (its callback) is its child. */
export function specSteps(text: string): SpecStep[] {
  // Containment makes the tree (the reader gives the calls in the order written).
  const roots: SpecStep[] = [];
  const stack: SpecStep[] = [];
  for (const c of stepCalls(text)) {
    if (c.how !== 'step') continue;
    const s: SpecStep = {
      sentence: c.sentence ?? '',
      line: c.line,
      ...(c.profile !== undefined ? { profile: c.profile } : {}),
      start: c.start,
      end: c.end,
      children: [],
    };
    while (stack.length && s.start >= stack[stack.length - 1].end) stack.pop();
    if (stack.length) stack[stack.length - 1].children.push(s);
    else roots.push(s);
    stack.push(s);
  }
  return roots;
}

/**
 * The `it` reach rule over a spec file's real nesting: a nested step's `it` with nothing named
 * before it in its own step needs a parent step whose sentence ends with a colon and has a subject.
 * Top-level steps are left to the runner (their `it` follows the steps before them). `of`: the steps
 * the named profile in force reads (undefined: none is switched on).
 */
export function itReachProblems(
  text: string,
  of?: { profile: string | undefined },
): { line: number; problem: string; sentence: string }[] {
  const out: { line: number; problem: string; sentence: string }[] = [];
  const roots = specSteps(text);
  for (const r of roots) {
    if (!r.children.length || !r.sentence || (of && r.profile !== of.profile)) continue;
    const parentHasSubject = handsDownSubject(r.sentence);
    const children = r.children.filter((c) => c.sentence);
    for (const bad of checkItReach(children, parentHasSubject)) {
      const at = findNode(children, bad.sentence);
      out.push({
        line: at?.line ?? r.line,
        problem: `save-time error: ${bad.message} (the parent is "${r.sentence}")`,
        sentence: bad.sentence,
      });
    }
  }
  return out;
}

function findNode(list: SpecStep[], sentence: string): SpecStep | undefined {
  for (const s of list) {
    if (s.sentence === sentence) return s;
    const d = findNode(s.children, sentence);
    if (d) return d;
  }
  return undefined;
}

/**
 * Word forms still guessed: a project type whose plural the dictionary had to guess and nobody
 * confirmed. The save check lists each as unsure until the definition stores the confirmed plural
 * (`formsConfirmed: true`).
 */
export function unsureFormProblems(): { problem: string; type?: string }[] {
  return unsureTypeForms().map((t) => ({
    type: t.type,
    problem: `unsure: the plural of the type "${t.type}" is a guess ("${t.plural}"); confirm it (types.confirm, or formsConfirmed: true in its definition) or write the right one`,
  }));
}
