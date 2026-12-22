// How far `it` reaches, from the reading of each line (never from its text): `it` looks first within
// its own line, at something named before it; it reaches the step it is nested in only when that
// step's line ends with a colon and names something (`for every Row:`, `in the Dialog:`). Under a
// header that names nothing (`3 times:`, `try:`) it has nothing to point at: a save-time error.
import { type Engine, type Reading, type ReadingNode, read, scopes } from '../backbone/index.ts';
import { stepEngine } from './core.ts';
import { isReference } from '../template/index.ts';

export interface StepNode {
  sentence: string;
  children?: StepNode[];
}

const isNode = (r: unknown): r is ReadingNode =>
  typeof r === 'object' && r !== null && !Array.isArray(r) && 'is' in r;
const BACK = new Set(['it', 'them', 'they']);

/** Where the line names something (a noun, a written value, a stored value), and where `it` stands. */
function marks(r: Reading): { named: number[]; back: { at: number; word: string }[] } {
  const named: number[] = [];
  const back: { at: number; word: string }[] = [];
  const walk = (n: unknown, at: number): void => {
    if (Array.isArray(n)) {
      for (const x of n) walk(x, at);
      return;
    }
    if (typeof n === 'string') {
      if (/^["']/.test(n) || isReference(n)) named.push(at);
      return;
    }
    if (!isNode(n)) return;
    const id = n.is.split('/')[0];
    if ((id === 'noun.ref' || id === 'value.back') && typeof n.word === 'string' && BACK.has(n.word))
      back.push({ at: n.at, word: n.word });
    else if (id.startsWith('noun.') && id !== 'noun.ref' && id !== 'noun.window') named.push(n.at);
    for (const [k, v] of Object.entries(n)) if (k !== 'is' && k !== 'at') walk(v, n.at);
  };
  walk(r, 0);
  return { named, back };
}

/** The reading of a line, or undefined when the grammar does not read it (that is reported elsewhere). */
function reading(line: string, engine: Engine): Reading | undefined {
  const r = read(engine, line.trim());
  return r.ok ? r.reading : undefined;
}

/** Does a line that ends with a colon hand a subject down to the lines under it? */
export function handsDownSubject(line: string, engine: Engine = stepEngine()): boolean {
  const r = reading(line, engine);
  if (r === undefined || !scopes(r).down) return false;
  return marks(r).named.length > 0;
}

/** The `it` (or `them`) of a line with nothing named before it in the line, if there is one. */
function bareIt(line: string, engine: Engine = stepEngine()): string | undefined {
  const r = reading(line, engine);
  if (r === undefined) return undefined;
  const m = marks(r);
  return m.back.find((b) => !m.named.some((at) => at < b.at))?.word;
}

/**
 * The save check for `it` over nested steps: each `it` with nothing named before it in its own line
 * needs a parent whose line hands a subject down. Gives the problems found.
 */
export function checkItReach(
  steps: StepNode[],
  parentHasSubject = false,
  engine: Engine = stepEngine(),
): { sentence: string; message: string }[] {
  const out: { sentence: string; message: string }[] = [];
  for (const st of steps) {
    const word = bareIt(st.sentence, engine);
    if (word && !parentHasSubject)
      out.push({
        sentence: st.sentence,
        message: `"${word}" has nothing to point at: nothing is named before it in its step, and the step it is nested in has no subject`,
      });
    if (st.children?.length)
      out.push(...checkItReach(st.children, handsDownSubject(st.sentence, engine), engine));
  }
  return out;
}
