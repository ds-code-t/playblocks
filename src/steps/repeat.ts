// The repeat block: one container that runs its steps again and again.
// Its slot takes a number (counted down: it is decremented each time it is reached and the loop
// ends at zero) or a while / until condition. The slot sits at the top (checked before each pass)
// or the bottom (checked after each pass, so the steps run once before the first check). Every
// pass gives its steps a counter (the pass number, from 1). A safety limit (passes and time) makes
// a condition that never comes true an error instead of an endless loop: running out always throws.
import type { TriggerItem } from '../settings/index.ts';
import { fires, mayFire, stopIfTold } from './triggers.ts';
import { recordEvent } from '../records/index.ts';
import { currentTestInfo, data, step } from '../data/index.ts';
import { durationMs } from '../lexicon/index.ts';
import { later, PbError, valueShort } from '../registry/index.ts';
import { hasReference, isReference, resolveAsync, truthy } from '../template/index.ts';
import { noneForEvery, startPass, switchedOn } from './loop.ts';
import { inPlace, itemsOf, pb, stopIfLate } from './run.ts';
import { readQuery } from './bind.ts';
import {
  currentSettings,
  rowsInForce,
  runProfileBodies,
  type SettingsPatch,
  startProfile,
} from '../settings/index.ts';
import { currentScope, markLoop, setLoopPass, withScope } from '../data/index.ts';

/** A condition: a function (its value read by the false-values rule), a value ({{x}}), or a check phrase. */
type RepeatCondition = string | (() => unknown | Promise<unknown>);

export interface RepeatOptions {
  /** How many passes: a number, or a reference that gives one ("{{rows.count}}"). */
  times?: number | string;
  /** Run while this holds. */
  while?: RepeatCondition;
  /** Run until this holds. */
  until?: RepeatCondition;
  /**
   * Repeat for every row: a table (table([...])) or a table's key or
   * reference ('buyers', '{{buyers}}'). Each pass reads that row's columns by name, and {{row}}.
   */
  forEveryRow?: Record<string, unknown>[] | string;
  /**
   * Repeat over any list: a list, a {{reference}}, a saved key, elements
   * ('the "Order" Rows') or what a get reads. forEvery needs at least one item; forAny allows none.
   * Each pass saves {{$current}}.
   */
  forEvery?: unknown[] | string;
  forAny?: unknown[] | string;
  /** With forEvery / forAny: the current item is the context (a colon in a sentence). */
  context?: boolean;
  /** Where the slot is checked: top (before each pass, the default) or bottom (after each pass). */
  check?: 'top' | 'bottom';
  /** The name the pass number (from 1, of elements the place among them, `{{$loop}}` in every loop) is saved under, for the steps inside (default "pass"). */
  counter?: string;
  /** Safety limit: the most passes (default 1000). */
  max?: number;
  /** Safety limit: the most time, in ms or as text ("5 minutes"; default 10 minutes). */
  maxTime?: number | string;
  /** The step title in the report (default: what the slot says). */
  title?: string;
  /** The loop's own profile, for every step inside: a map of settings or a named profile. */
  profile?: string | SettingsPatch;
  /** Disabled: kept in the code and skipped, with the steps inside. */
  skip?: boolean;
}

const MAX_PASSES = 1000;
const MAX_TIME = 10 * 60_000;

async function holds(c: RepeatCondition): Promise<boolean> {
  if (typeof c === 'function') return truthy(await c());
  const t = c.trim();
  if (isReference(t)) return truthy(await resolveAsync(t));
  // A condition check looks once, briefly, like an inline if's (the "condition look" setting).
  return pb.test(t, { timeout: currentSettings().conditionLook });
}

/** Whether the grammar reads a description as saying its own how-many (`every '**.id' Data`, `2 Rows`). */
async function saysHowMany(text: string): Promise<boolean> {
  try {
    const { stepEngine } = await later(() => import('./core.ts'));
    const q = readQuery(text, stepEngine());
    return q.kind === 'thing' && (!!q.quant || !!q.count);
  } catch {
    return false;
  }
}

async function slotText(o: RepeatOptions): Promise<string> {
  const c = o.while ?? o.until;
  const over = o.forEvery ?? o.forAny;
  const what =
    over !== undefined
      ? typeof over === 'string' && (await saysHowMany(over))
        ? `for ${over}`
        : `for ${o.forEvery !== undefined ? 'every' : 'any'} ${typeof over === 'string' ? over : 'item of the list'}`
      : o.forEveryRow !== undefined
        ? `for every row${typeof o.forEveryRow === 'string' ? ` of ${o.forEveryRow}` : ''}`
        : o.times !== undefined
          ? `${o.times} times`
          : `${o.while !== undefined ? 'while' : 'until'} ${typeof c === 'function' ? 'the condition' : c}`;
  return `repeat ${what}${o.check === 'bottom' ? ' (checked after each pass)' : ''}`;
}

/**
 * Run fn again and again: repeat(3, fn), repeat({ while: 'the "Next" Button is enabled' }, fn),
 * repeat({ until: () => done, check: 'bottom' }, fn). fn gets { pass } (from 1); the steps inside
 * read it as {{pass}} (or the name in `counter`). Gives back how many passes ran.
 */
export async function repeat(
  slot: number | string | RepeatOptions,
  fn: (it: { pass: number; item?: unknown }) => unknown | Promise<unknown>,
): Promise<number> {
  const o: RepeatOptions = typeof slot === 'object' ? slot : { times: slot };
  if (o.skip) {
    await step(`${o.title ?? (await slotText(o))}`, () => 0, { skip: true });
    return 0;
  }
  // What a profile switched on around here says in its body holds for what the slot reads, too.
  await runProfileBodies(currentScope());
  const kinds = [
    o.times !== undefined,
    o.while !== undefined,
    o.until !== undefined,
    o.forEveryRow !== undefined,
    o.forEvery !== undefined,
    o.forAny !== undefined,
  ].filter(Boolean).length;
  let rows: Record<string, unknown>[] | undefined;
  if (o.forEveryRow !== undefined) {
    const r =
      typeof o.forEveryRow === 'string'
        ? await resolveAsync(hasReference(o.forEveryRow) ? o.forEveryRow : `{{${o.forEveryRow}}}`)
        : o.forEveryRow;
    if (!Array.isArray(r))
      throw new PbError('E_INPUT', `repeat for every row needs a table, got ${valueShort(r)}`, {
        possibleCause:
          "this may be because forEveryRow is given something other than a table or a table's key (table([...]), 'buyers')",
      });
    rows = (r as Record<string, unknown>[]).filter(switchedOn);
  }
  let list: Awaited<ReturnType<typeof itemsOf>> | undefined;
  const over = o.forEvery ?? o.forAny;
  if (over !== undefined) {
    list = await itemsOf(over);
    if (!list.turns) list.items = list.items.filter(switchedOn);
    if (o.forEvery !== undefined && !list.items.length)
      throw new PbError('E_NOT_FOUND', `${await slotText(o)}: there is nothing to repeat for`, {
        possibleCause: 'this may be because forEvery needs at least one (forAny allows none)',
      });
  }
  if (kinds !== 1)
    throw new PbError('E_INPUT', 'repeat takes one of: a number of times, while, until, or forEveryRow', {
      possibleCause:
        "this may be because repeat(3, ...), repeat({ while: 'the \"Next\" Button is enabled' }, ...), repeat({ forAny: '{{orders}}' }, ...)",
    });
  let left: number | undefined = rows?.length ?? list?.items.length;
  if (o.times !== undefined) {
    const n = Number(typeof o.times === 'string' ? await resolveAsync(o.times) : o.times);
    if (!Number.isFinite(n))
      throw new PbError('E_INPUT', `repeat needs a number of times, got ${JSON.stringify(o.times)}`);
    left = Math.floor(n);
  }
  // Elements have turns: those away at theirs come again once the rest are done.
  const turns = o.context ? list?.turns?.(o.forAny !== undefined) : undefined;
  const order = turns?.order(list!.items.length)[Symbol.asyncIterator]();
  /** Which element the pass is for. */
  let one: number | undefined;
  const bottom = o.check === 'bottom' && !order;
  const counter = o.counter ?? 'pass';
  const title = o.title ?? (await slotText(o));
  // The slot: a number is decremented each time it is reached, and the loop ends at zero. At the
  // top it is checked before the decrement (2 runs twice, 0 never); at the bottom after it (2 runs
  // twice, 0 once).
  const go = async (): Promise<boolean> => {
    if (order) {
      const next = await order.next();
      one = next.value;
      return !next.done;
    }
    if (left !== undefined) {
      if (bottom) return --left > 0;
      if (left <= 0) return false;
      left--;
      return true;
    }
    return o.while !== undefined ? holds(o.while) : !(await holds(o.until!));
  };
  return step(title, async () => {
    // "Remember within the loop" finds this scope.
    markLoop(currentScope());
    if (o.profile) await startProfile(currentScope(), o.profile);
    /** How many passes ran. */
    let ran = 0;
    let gone = false;
    const started = Date.now();
    // The loop limit is PlayBlocks' default whenever row "loop limit", switched off by name
    // (whenever: { 'loop limit': 'off' }). The block's own max and maxTime still win.
    const limit = rowsInForce(currentSettings()).triggers['loop limit'] ?? 'off';
    const lim = limit !== 'off' && limit.on === 'loop' ? limit : undefined;
    const max = o.max ?? (limit === 'off' ? Number.POSITIVE_INFINITY : (lim?.passes ?? MAX_PASSES));
    const until =
      started +
      (o.maxTime !== undefined
        ? durationMs(o.maxTime ?? MAX_TIME)
        : limit === 'off'
          ? Number.POSITIVE_INFINITY
          : (lim?.over ?? MAX_TIME));
    for (;;) {
      if (!bottom && !(await go())) break;
      if (ran >= max || Date.now() > until)
        throw new PbError(
          'E_TIMEOUT',
          `${title} ran out: ${ran} passes${Date.now() > until ? ', out of time' : ''}`,
          {
            possibleCause: 'this may be because the condition never ended the loop before its max or maxTime',
          },
        );
      // A watchdog trigger stopped the step this loop is in, or the test: stop between passes.
      stopIfTold();
      await stopIfLate();
      // A loop watchdog in force (whenever a loop runs over …), one that a pass switched on too: past it, the
      // loop stops between passes and the row's step runs (failing the test, or a cleanup the test goes on from).
      const dog = Object.entries(rowsInForce(currentSettings()).triggers).find(
        (e): e is [string, TriggerItem] => {
          const [name, d] = e;
          if (name === 'loop limit' || d === 'off' || d.on !== 'loop') return false;
          const over = d.over !== undefined && Date.now() - started > d.over;
          return ((d.passes !== undefined && ran >= d.passes) || over) && mayFire(currentTestInfo(), name, d);
        },
      );
      if (dog) {
        fires(currentTestInfo(), dog[0]);
        recordEvent({ type: 'trigger', name: dog[0], on: 'loop', stopped: true });
        const { cleanup, names } = dog[1];
        if (cleanup) await pb(cleanup, names ? { defines: names } : {});
        break;
      }
      // An element's pass is numbered by its place among them.
      const pass = (one ?? ran) + 1;
      // Per-pass caching in definitions sees the pass.
      setLoopPass(currentScope(), pass);
      // The condition reads the counter too; a pass is a group of its own, which its row and what is
      // saved `to the parent` in it end with.
      data.scope.set(counter, pass);
      data.scope.set('$loop', pass);
      await withScope('step', `pass ${pass}`, async () => {
        if (rows) startPass(rows[pass - 1], pass, true);
        const item = list?.items[pass - 1];
        if (list) startPass(item, pass, !!o.context && !turns);
        if (turns) {
          const here = await turns.at(pass - 1);
          if (!here) {
            gone = true;
            return;
          }
          await inPlace(here, () => fn({ pass, item }));
        } else await fn({ pass, item: item ?? rows?.[pass - 1] });
        ran++;
      });
      if (bottom && !(await go())) break;
    }
    if (o.forEvery !== undefined && gone && !ran) noneForEvery(`${o.forEvery}`, title, list!.items.length);
    return ran;
  });
}
