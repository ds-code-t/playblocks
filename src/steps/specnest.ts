// A spec file's real nesting (batch 26, G175): which pb() steps sit inside the callback of which, so
// the save check can run the `it` reach rule over the tree as written. `it` in a nested step reaches
// its parent only through a colon and a subject (`for every Row:`); under a subjectless header
// (`repeat 3 times:`) it has nothing to point at, a save-time error. Parsing only: nothing runs.
import { unsureTypeForms } from '../describe/index.ts';
import { checkItReach, type StepNode, subjectOfHeader, unsureWords } from '../lexicon/index.ts';

/** One pb() call in a file: its sentence, line, where its arguments span, and the calls inside it. */
export interface SpecStep extends StepNode {
  line: number;
  start: number;
  end: number;
  children: SpecStep[];
}

/** Skip a string, template or comment starting at i; returns the index after it (or i when none). */
function skip(text: string, i: number): number {
  const c = text[i];
  if (c === '/' && text[i + 1] === '/') {
    const e = text.indexOf('\n', i);
    return e < 0 ? text.length : e;
  }
  if (c === '/' && text[i + 1] === '*') {
    const e = text.indexOf('*/', i + 2);
    return e < 0 ? text.length : e + 2;
  }
  if (c === '"' || c === "'" || c === '`') {
    for (let j = i + 1; j < text.length; j++) {
      if (text[j] === '\\') {
        j++;
        continue;
      }
      if (c === '`' && text[j] === '$' && text[j + 1] === '{') {
        j = closeOf(text, j + 1, '{', '}') - 1;
        continue;
      }
      if (text[j] === c) return j + 1;
    }
    return text.length;
  }
  return i;
}

/** The index after the bracket that closes the one at i. */
function closeOf(text: string, i: number, open: string, close: string): number {
  let depth = 0;
  for (let j = i; j < text.length; j++) {
    const k = skip(text, j);
    if (k !== j) {
      j = k - 1;
      continue;
    }
    if (text[j] === open) depth++;
    else if (text[j] === close) {
      depth--;
      if (!depth) return j + 1;
    }
  }
  return text.length;
}

/** Every pb() call of a spec file as a tree: a call inside another's arguments (its callback) is its child. */
export function specSteps(text: string): SpecStep[] {
  const flat: SpecStep[] = [];
  const re = /\bpb\(\s*(['"`])/y;
  for (let i = 0; i < text.length; i++) {
    const k = skip(text, i);
    if (k !== i) {
      // A call's sentence is itself a string: look at the call before skipping past it.
      i = k - 1;
      continue;
    }
    if (text[i] !== 'p') continue;
    re.lastIndex = i;
    const m = re.exec(text);
    if (!m || m.index !== i) continue;
    const open = i + 2;
    const end = closeOf(text, open, '(', ')');
    const q = m[1];
    const s0 = m.index + m[0].length;
    const sEnd = skip(text, s0 - 1);
    const raw = text.slice(s0, sEnd - 1);
    const sentence = q === '`' && /\$\{/.test(raw) ? '' : raw.replace(/\\(.)/g, '$1');
    flat.push({
      sentence,
      line: text.slice(0, i).split('\n').length,
      start: open,
      end,
      children: [],
    });
    i = sEnd - 1;
  }
  // Containment makes the tree (calls come in source order).
  const roots: SpecStep[] = [];
  const stack: SpecStep[] = [];
  for (const s of flat) {
    while (stack.length && s.start >= stack[stack.length - 1].end) stack.pop();
    if (stack.length) stack[stack.length - 1].children.push(s);
    else roots.push(s);
    stack.push(s);
  }
  return roots;
}

/**
 * The `it` reach rule over a spec file's real nesting (G175): a nested step's `it` with nothing named
 * before it in its own step needs a parent step whose sentence ends with a colon and has a subject.
 * Top-level steps are left to the runner (their `it` follows the steps before them).
 */
export function itReachProblems(text: string): { line: number; problem: string; sentence: string }[] {
  const out: { line: number; problem: string; sentence: string }[] = [];
  const roots = specSteps(text);
  for (const r of roots) {
    if (!r.children.length || !r.sentence) continue;
    const parentHasSubject = subjectOfHeader(r.sentence);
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
 * Word forms still guessed (batch 20, G169): a project type whose plural the dictionary had to guess
 * and nobody confirmed, and a project word whose forms were left to the rules. The save check lists
 * each as unsure until the definition stores the confirmed forms (`formsConfirmed: true`, or the
 * word's `forms`).
 */
export function unsureFormProblems(): { problem: string; type?: string; word?: string }[] {
  return [
    ...unsureTypeForms().map((t) => ({
      type: t.type,
      problem: `unsure: the plural of the type "${t.type}" is a guess ("${t.plural}"); confirm it (types.confirm, or formsConfirmed: true in its definition) or write the right one`,
    })),
    ...unsureWords().map((w) => ({
      word: w.word,
      problem: `unsure: the forms of the word "${w.word}" are guesses ("${w.filter}", "${w.claim[0]}"); store them in its definition (forms: { ing, s })`,
    })),
  ];
}
