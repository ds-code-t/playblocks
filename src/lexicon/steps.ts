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
  /** repeat N times (a number, {{n}}, or a value read as one). */
  | { kind: 'times'; times: string }
  /** repeat until|while <claim> [or limits]. */
  | { kind: 'until' | 'while'; claim: string; limits?: Limits };

// ---------- one quantified slot per step ----------

/** Whether a slot takes several: `every Card`, `any Card`, `2 Cards`. */
const takesSeveral = (s: Operand | undefined): boolean =>
  s?.kind === 'thing' && ((s.quant !== undefined && s.quant !== 'no') || (!!s.count && s.count.n !== 1));

/**
 * Quantifiers in two slots of one verb (`drag every Card to every Panel`, `drag 2 Cards to 2 Panels`) are a
 * save-time error unless the verb's definition says what they mean.
 */
export function checkQuantifiedSlots(slots: (Operand | undefined)[], verb: string, verbAllows = false): void {
  if (slots.filter(takesSeveral).length > 1 && !verbAllows)
    throw new PbError('E_INPUT', `"${verb}" has a quantifier in two slots`, {
      possibleCause:
        'this may be because each to each or paired in order is not said; one quantified slot per step, or a verb whose definition says what two mean',
    });
}
