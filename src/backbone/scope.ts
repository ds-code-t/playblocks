// What each step of a line stands under: the openers that narrow it and the conditions it depends
// on. Worked out from the one reading by the rule of the record (2026-12-12 20:57):
//   - a comma after an opener reaches to the end of its sentence;
//   - a colon reaches to the end of the line, and to the lines under it;
//   - a period ends a sentence: its comma openers and its conditions; not a colon opener;
//   - `else` turns the nearest `if` that has none to its other branch, and ends the ones inside it;
//   - a line that ends with a colon hands what is in force at that point down to the lines under it.
import type { Reading, ReadingNode } from './engine.ts';

export interface Under {
  /** The openers in force, outermost first. */
  openers: ReadingNode[];
  /** The conditions in force, outermost first. A missing `cond` is the `if` of the line before. */
  conditions: { cond?: ReadingNode; branch: 'then' | 'else' }[];
}

export interface StepScope extends Under {
  at: number;
  step: ReadingNode;
}

export interface LineScope {
  steps: StepScope[];
  /** For a line that ends with a colon: what the lines under it stand under. */
  down?: Under & { step?: ReadingNode };
}

const base = (is: string): string => is.split('/')[0];
const tag = (is: string): string | undefined => is.split('/')[1];

export function scopes(reading: Reading): LineScope {
  const out: LineScope = { steps: [] };
  /** Colon openers: they last to the end of the line. */
  const line: ReadingNode[] = [];
  const sentence = (node: Reading): void => {
    const openers: ReadingNode[] = [];
    const conditions: { cond?: ReadingNode; branch: 'then' | 'else' }[] = [];
    const now = (): Under => ({
      openers: [...line, ...openers],
      conditions: conditions.map((c) => ({ ...c })),
    });
    const walk = (n: Reading | undefined): void => {
      if (n === undefined || typeof n === 'string') return;
      const id = base(n.is);
      if (id === 'steps') {
        for (const item of n.items as Reading[]) walk(item);
      } else if (id.startsWith('step.')) {
        out.steps.push({ at: n.at, step: n, ...now() });
      } else if (id === 'chain.block') {
        walk(n.steps as Reading);
        out.down = { ...now(), step: out.steps[out.steps.length - 1]?.step };
      } else if (id === 'chain.opener') {
        const opener = n.opener as ReadingNode;
        const colon =
          tag(n.is) === 'block' ||
          base((n.mark as ReadingNode).is) + '/' + tag((n.mark as ReadingNode).is) === 'mark.opener/colon';
        (colon ? line : openers).push(opener);
        if (tag(n.is) === 'block') out.down = now();
        else walk(n.then as Reading);
      } else if (id === 'chain.cond') {
        conditions.push({ cond: n.cond as ReadingNode, branch: 'then' });
        if (tag(n.is) === 'block') out.down = now();
        else walk(n.then as Reading);
      } else if (id === 'chain.else') {
        walk(n.steps as Reading);
        walk(n.else as Reading);
      } else if (id === 'else') {
        // The nearest `if` still on its first branch; the conditions inside it have ended.
        let i = conditions.length - 1;
        while (
          i >= 0 &&
          !(conditions[i].branch === 'then' && base(conditions[i].cond?.is ?? '') === 'cond.branch')
        )
          i--;
        if (i >= 0) {
          conditions.length = i + 1;
          conditions[i].branch = 'else';
        } else conditions.push({ branch: 'else' });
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
