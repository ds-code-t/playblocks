// A loop as it runs, whoever wrote it (`repeat` in code, `3 times:`, `until …:` and `for every …:` in a line):
// which pass its steps are in, and the limits on loops in force there.
import { currentScope, currentTestInfo, loopIn } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { currentSettings, rowsInForce, type TriggerItem } from '../settings/index.ts';
import { fires, inTrigger, mayFire } from './triggers.ts';

/** How long a loop may run: so many passes, and so long (ms). */
type LoopLimits = Pick<TriggerItem, 'passes' | 'over'>;

interface LoopOptions {
  /** What the loop itself says of how long it may run, each in place of what the `loop limit` row says. */
  own?: LoopLimits;
  /** Do the step of a whenever line that stopped the loop. None: no whenever line is in force there (a live session). */
  stopped?(row: TriggerItem): Promise<unknown>;
}

/** A loop, from its first pass to its last. */
export class Loop {
  readonly #title: string;
  readonly #o: LoopOptions;
  readonly #began = Date.now();
  /** The steps from here on are in this pass (from 1). */
  readonly pass = loopIn(currentScope());

  /** It begins in the scope the steps are in. `title`: as a message says it. */
  constructor(title: string, o: LoopOptions = {}) {
    this.#title = title;
    this.#o = o;
  }

  /**
   * Whether one more pass may run after so many. Past the `loop limit` row, or what the loop itself says in its
   * place, it fails; past a whenever line on loops, one that a pass switched on too, that line's step is done, and
   * the loop is over.
   */
  async goesOn(ran: number): Promise<boolean> {
    const { 'loop limit': usual, ...rows } = rowsInForce(currentSettings()).triggers;
    const { own = {}, stopped } = this.#o;
    const ms = Date.now() - this.#began;
    const isOver = ({ passes, over }: LoopLimits) =>
      (passes !== undefined && ran >= passes) || (over !== undefined && ms > over);
    const limit: LoopLimits = { ...(usual === 'off' ? {} : usual), ...own };
    if (isOver(limit))
      throw new PbError(
        'E_TIMEOUT',
        `${this.#title} ran out: ${ran} pass${ran === 1 ? '' : 'es'}${ms > (limit.over ?? ms) ? ', out of time' : ''}`,
        {
          possibleCause:
            "this may be because it goes through more than the limit on loops allows, or what ends it never came; a loop that is to run for longer says so itself (max and maxTime of a repeat, \"or the Step's round is greater than 5000\" after until), or the limit is switched off (whenever: { 'loop limit': 'off' })",
        },
      );
    // The step of a whenever line may hold a loop of its own: none of them stops that.
    if (!stopped || inTrigger.getStore()) return true;
    const ti = currentTestInfo();
    for (const [name, row] of Object.entries(rows)) {
      if (row === 'off' || row.on !== 'loop' || !isOver(row) || !mayFire(ti, name, row)) continue;
      fires(ti, name);
      recordEvent({ type: 'trigger', name, on: 'loop', stopped: true });
      await stopped(row);
      return false;
    }
    return true;
  }
}
