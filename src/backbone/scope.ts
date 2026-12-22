// What each step of a line stands under: the openers that narrow it and the conditions it depends
// on. Worked out from the one reading by the rule of the record:
//   - a comma after an opener reaches to the end of its sentence;
//   - a colon reaches to the end of the line, and to the lines under it;
//   - a period ends a sentence: its comma openers and its conditions; not a colon opener;
//   - `else` turns the nearest `if` that has none to its other branch, and ends what its first one
//     opened: the conditions, the openers and the mode words;
//   - a mode word with a colon right after it (`try:`) holds like a colon opener;
//   - a line that ends with a colon hands what is in force at that point down to the lines under it.
import type { Reading, ReadingNode } from './engine.ts';

interface OpenerScope {
  opener: ReadingNode;
  /** How far it reaches: its sentence (a comma after it) or the line and the lines under it (a colon). */
  reach: 'sentence' | 'line';
  /**
   * The openers it was itself opened under, outermost first: in `in the Table, in the Row: …` the
   * Row is found in the Table, and stays that Row after the Table's own reach has ended.
   */
  inside: ReadingNode[];
}

export interface Under {
  /** The openers in force, in the order they were opened: outermost first. */
  openers: OpenerScope[];
  /** The conditions in force, outermost first. A missing `cond` is the `if` of the line before. */
  conditions: { cond?: ReadingNode; branch: 'then' | 'else' }[];
  /**
   * The mode words with a colon in force (`verify:`, `try as "login":`), outermost first: each holds
   * for the rest of its line and the lines under it.
   */
  modes: { mode: string; name?: string }[];
}

interface StepScope extends Under {
  at: number;
  step: ReadingNode;
}

interface LineScope {
  steps: StepScope[];
  /** For a line that ends with a colon: what the lines under it stand under. */
  down?: Under & { step?: ReadingNode };
}

const base = (is: string): string => is.split('/')[0];
const tag = (is: string): string | undefined => is.split('/')[1];

export function scopes(reading: Reading): LineScope {
  const out: LineScope = { steps: [] };
  /** The openers in force, in the order opened. A period ends those that reach their sentence only. */
  let openers: OpenerScope[] = [];
  const modes: { mode: string; name?: string }[] = [];
  const sentence = (node: Reading): void => {
    openers = openers.filter((o) => o.reach === 'line');
    /** The conditions in force, each with how many openers and mode words were in force before it. */
    const conditions: { cond?: ReadingNode; branch: 'then' | 'else'; before: [number, number] }[] = [];
    const now = (): Under => ({
      openers: openers.map((o) => ({ ...o })),
      conditions: conditions.map(({ before: _, ...c }) => c),
      modes: modes.map((m) => ({ ...m })),
    });
    const walk = (n: Reading | undefined): void => {
      if (n === undefined || typeof n === 'string') return;
      const id = base(n.is);
      if (id === 'steps') {
        for (const item of n.items as Reading[]) walk(item);
      } else if (id.startsWith('step.')) {
        out.steps.push({ at: n.at, step: n, ...now() });
      } else if (id === 'chain.after') {
        // Steps first, then an opener or a condition for the rest of the sentence.
        walk(n.steps as Reading);
        walk(n.then as Reading);
      } else if (id === 'chain.block') {
        walk(n.steps as Reading);
        out.down = { ...now(), step: out.steps[out.steps.length - 1]?.step };
      } else if (id === 'chain.opener') {
        const mark = n.mark as ReadingNode | undefined;
        const colon = tag(n.is) === 'block' || (mark !== undefined && tag(mark.is) === 'colon');
        openers.push({
          opener: n.opener as ReadingNode,
          reach: colon ? 'line' : 'sentence',
          inside: openers.map((o) => o.opener),
        });
        if (tag(n.is) === 'block') out.down = now();
        else walk(n.then as Reading);
      } else if (id === 'chain.mode') {
        const name = (n.naming as ReadingNode | undefined)?.name;
        modes.push({ mode: n.mode as string, ...(typeof name === 'string' ? { name } : {}) });
        if (tag(n.is) === 'block') out.down = now();
        else walk(n.then as Reading);
      } else if (id === 'chain.cond') {
        conditions.push({
          cond: n.cond as ReadingNode,
          branch: 'then',
          before: [openers.length, modes.length],
        });
        if (tag(n.is) === 'block') out.down = now();
        else walk(n.then as Reading);
      } else if (id === 'chain.else') {
        walk(n.steps as Reading);
        walk(n.else as Reading);
      } else if (id === 'else') {
        // The nearest `if` still on its first branch; what that branch opened has ended.
        let i = conditions.length - 1;
        while (
          i >= 0 &&
          !(conditions[i].branch === 'then' && base(conditions[i].cond?.is ?? '') === 'cond.branch')
        )
          i--;
        if (i >= 0) {
          conditions.length = i + 1;
          conditions[i].branch = 'else';
          [openers.length, modes.length] = conditions[i].before;
        } else conditions.push({ branch: 'else', before: [openers.length, modes.length] });
        if (tag(n.is) === 'block') out.down = now();
        else walk(n.then as Reading);
      }
    };
    walk(node);
  };
  if (typeof reading === 'object' && base(reading.is) === 'sentences')
    for (const s of reading.items as Reading[]) sentence(s);
  else sentence(reading);
  return out;
}
