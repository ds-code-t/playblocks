// Which phrase of its line an action is, as the line's blocks show them. The record of a run says it of
// each phrase it did, and so does a session of a line it ran, so a view finds a phrase by its number.
import { phraseStarts, type ReadingNode } from '../backbone/index.ts';
import { allActions } from './bind.ts';
import type { Plan, StepAction } from './grammar.ts';

const numbers = new WeakMap<ReadingNode, number>();

/** A line is run as it is written: its phrases have their numbers, from 1. Lines run inside it have none. */
export function numberPhrases(plan: Plan): void {
  const starts = phraseStarts(plan.reading);
  for (const { reading } of allActions(plan.actions))
    if (reading) numbers.set(reading, starts.findLastIndex((at) => at <= reading.at) + 1);
}

/** The phrases these actions are, each once: one, or those of a gesture. */
export const nthOf = (...actions: StepAction[]): number[] => [
  ...new Set(actions.flatMap((a) => (a.reading && numbers.get(a.reading)) || [])),
];
