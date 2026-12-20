// Sentence-level forms of the evaluator's steps: the loop heads and limits as the runner holds them,
// and the one-quantified-slot rule. Nothing here reads or writes text.
import { PbError } from '../registry/index.ts';
import type { Operand } from './tree.ts';

// ---------- loops and waits ----------

interface Limits {
  /** A time limit (`or 3 minutes`). */
  ms?: number;
  /** A pass limit (`or 5 times`). */
  times?: number;
}

export type LoopHead =
  /** for every|any|no <what> [as "name"]. */
  | { kind: 'for'; need: 'every' | 'any' | 'no' | 'count'; what: string; as?: string }
  /** repeat N times (a number, {{n}}, or anything read as times: `Rows count times`). */
  | { kind: 'times'; times: string }
  /** repeat until|while <claim> [or limits]. */
  | { kind: 'until' | 'while'; claim: string; limits?: Limits };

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
