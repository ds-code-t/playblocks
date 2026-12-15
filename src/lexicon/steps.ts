// Sentence-level forms of the evaluator's steps: the loop heads and limits as the runner holds them,
// written back in the grammar's wording, and the one-quantified-slot rule. Nothing here reads text.
import { PbError } from '../registry/index.ts';
import type { Operand } from './tree.ts';

// ---------- loops and waits ----------

export interface Limits {
  /** A time limit (`or 3 minutes`). */
  ms?: number;
  /** A pass limit (`or 5 times`). */
  times?: number;
}

export type LoopHead =
  /** for every|any|no <what> [as "name"] (batch 21, 28). */
  | { kind: 'for'; need: 'every' | 'any' | 'no' | 'count'; what: string; as?: string }
  /** repeat N times (a number, {{n}}, or anything read as times: `Rows count times`). */
  | { kind: 'times'; times: string }
  /** repeat until|while <claim> [or limits]. */
  | { kind: 'until' | 'while'; claim: string; limits?: Limits };

/** Write a loop head back in its locked form. */
export function writeLoopHead(h: LoopHead): string {
  switch (h.kind) {
    case 'for':
      return `for ${h.need === 'count' ? '' : `${h.need} `}${h.what}${h.as ? ` as "${h.as}"` : ''}`;
    case 'times':
      return `repeat ${h.times} times`;
    default:
      return `repeat ${h.kind} ${h.claim}${writeLimits(h.limits)}`;
  }
}

export function writeLimits(l?: Limits): string {
  if (!l) return '';
  const parts: string[] = [];
  if (l.ms !== undefined) {
    const ms = l.ms;
    parts.push(
      ms % 3_600_000 === 0
        ? `${ms / 3_600_000} hour${ms === 3_600_000 ? '' : 's'}`
        : ms % 60_000 === 0
          ? `${ms / 60_000} minute${ms === 60_000 ? '' : 's'}`
          : ms % 1000 === 0
            ? `${ms / 1000} second${ms === 1000 ? '' : 's'}`
            : `${ms} ms`,
    );
  }
  if (l.times !== undefined) parts.push(`${l.times} times`);
  return parts.map((p) => ` or ${p}`).join('');
}

// ---------- one quantified slot per step ----------

/**
 * Quantifiers in two slots of one verb (`drag every Card to every Panel`) are a save-time error
 * unless the verb's definition says what they mean.
 */
export function checkQuantifiedSlots(slots: (Operand | undefined)[], verb: string, verbAllows = false): void {
  const q = slots.filter((s) => s?.kind === 'thing' && s.quant !== undefined && s.quant !== 'no');
  if (q.length > 1 && !verbAllows)
    throw new PbError('E_INPUT', `"${verb}" has a quantifier in two slots`, {
      possibleCause:
        'this may be because each to each or paired in order is not said; one quantified slot per step (batch 28), or a verb whose definition says what two mean',
    });
}
