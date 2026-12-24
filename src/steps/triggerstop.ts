// The stop of a time limit (`whenever a step takes over 5 seconds, …`): what it watches answers for it, so no
// word in between does (`verify`, `try`, `or`), nor what goes on after a failure.
import type { Scope } from '../data/index.ts';
import type { TriggerItem } from '../settings/index.ts';

/** Thrown at the next phrase or loop pass once a watchdog stopped the step, the block or the test. */
export class TriggerStop extends Error {
  readonly trigger: string;
  readonly item: TriggerItem;
  readonly ms: number;
  /** What the watchdog watched, and stops: a step, or the steps of a whenever block; none for the whole test. */
  readonly scope?: Scope;
  constructor(trigger: string, item: TriggerItem, ms: number, scope?: Scope) {
    super(`took too long: the "${trigger}" trigger stopped it after ${Math.round(ms / 100) / 10} s`);
    this.trigger = trigger;
    this.item = item;
    this.ms = ms;
    this.scope = scope;
  }
}
