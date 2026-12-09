// The repeat block (Dan, 2026-12-03, locked): one container that runs its steps again and again.
// Its slot takes a number (counted down: it is decremented each time it is reached and the loop
// ends at zero) or a while / until condition. The slot sits at the top (checked before each pass)
// or the bottom (checked after each pass, so the steps run once before the first check). Every
// pass gives its steps a counter (the pass number, from 1). A safety limit (passes and time) makes
// a condition that never comes true an error instead of an endless loop: running out always throws.
import { markLoop } from './remember.ts';
import { stopIfTold } from './triggers.ts';
import { data, step } from '../data/index.ts';
import { PbError } from '../registry/index.ts';
import { resolve, truthy } from '../template/index.ts';
import { eachScoped, itemsOf, pb } from './run.ts';
import { currentSettings, type SettingsPatch, setSettings } from './settings.ts';
import { currentScope, setLoopPass, useRow } from '../data/index.ts';

/** A condition: a function (its value read by the false-values rule), a value ({{x}}), or a check phrase. */
export type RepeatCondition = string | (() => unknown | Promise<unknown>);

export interface RepeatOptions {
  /** How many passes: a number, or a reference that gives one ("{{rows.count}}"). */
  times?: number | string;
  /** Run while this holds. */
  while?: RepeatCondition;
  /** Run until this holds. */
  until?: RepeatCondition;
  /**
   * Repeat for every row (Dan, 2026-12-03, locked): a table (table([...])) or a table's key or
   * reference ('buyers', '{{buyers}}'). Each pass reads that row's columns by name, and {{row}}.
   */
  forEveryRow?: Record<string, unknown>[] | string;
  /**
   * Repeat over any list (Dan, 2026-12-03, locked): a list, a {{reference}}, a saved key, elements
   * ('the "Order" Rows') or what a get reads. forEvery needs at least one item; forAny allows none.
   * Each pass saves {{$current}} and {{$loop}} (from 1).
   */
  forEvery?: unknown[] | string;
  forAny?: unknown[] | string;
  /** With forEvery / forAny: the current item is the context (a colon in a sentence). */
  context?: boolean;
  /** Where the slot is checked: top (before each pass, the default) or bottom (after each pass). */
  check?: 'top' | 'bottom';
  /** The name the pass number is saved under, for the steps inside (default "pass"). */
  counter?: string;
  /** Safety limit: the most passes (default 1000). */
  max?: number;
  /** Safety limit: the most time, in ms or as text ("5 minutes"; default 10 minutes). */
  maxTime?: number | string;
  /** The step title in the report (default: what the slot says). */
  title?: string;
  /** Settings for every step inside (Dan, 2026-12-03). */
  settings?: SettingsPatch;
  /** Disabled (Dan, 2026-12-03, locked): kept in the code and skipped, with the steps inside. */
  skip?: boolean;
}

const MAX_PASSES = 1000;
const MAX_TIME = 10 * 60_000;

function ms(v: number | string | undefined, fallback: number): number {
  if (v === undefined) return fallback;
  if (typeof v === 'number') return v;
  const m = /^\s*(\d+(?:\.\d+)?)\s*(ms|milliseconds?|s|secs?|seconds?|m|mins?|minutes?|h|hours?)?\s*$/i.exec(
    v,
  );
  if (!m)
    throw new PbError('E_INPUT', `can't read the time "${v}"`, {
      possibleCause:
        'the time may be written in another form (a number of ms, or a time such as "30 seconds" or "5 minutes")',
    });
  const u = (m[2] ?? 'ms').toLowerCase();
  const f = /^ms|^milli/.test(u) ? 1 : /^h/.test(u) ? 3_600_000 : /^m/.test(u) ? 60_000 : 1000;
  return Number(m[1]) * f;
}

async function holds(c: RepeatCondition): Promise<boolean> {
  if (typeof c === 'function') return truthy(await c());
  const t = c.trim();
  if (/^\{\{[\s\S]*\}\}$/.test(t)) return truthy(resolve(t));
  // A condition check looks once, briefly, like an inline if's (the "condition look" setting).
  return pb.test(t, { timeout: currentSettings().conditionLook });
}

function slotText(o: RepeatOptions): string {
  const c = o.while ?? o.until;
  const over = o.forEvery ?? o.forAny;
  const what =
    over !== undefined
      ? `for ${o.forEvery !== undefined ? 'every' : 'any'} ${typeof over === 'string' ? over : 'item of the list'}`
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
    await step(`${o.title ?? slotText(o)}`, () => 0, { skip: true });
    return 0;
  }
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
        ? resolve(/\{\{/.test(o.forEveryRow) ? o.forEveryRow : `{{${o.forEveryRow}}}`)
        : o.forEveryRow;
    if (!Array.isArray(r))
      throw new PbError(
        'E_INPUT',
        `repeat for every row needs a table, got ${JSON.stringify(r)?.slice(0, 80)}`,
        {
          possibleCause:
            "this may be because forEveryRow is given something other than a table or a table's key (table([...]), 'buyers')",
        },
      );
    // Rows switched off are skipped.
    rows = (r as Record<string, unknown>[]).filter((x) => !x?.$skip);
  }
  let list: Awaited<ReturnType<typeof itemsOf>> | undefined;
  const over = o.forEvery ?? o.forAny;
  if (over !== undefined) {
    list = await itemsOf(over);
    if (!list.locs)
      list.items = list.items.filter(
        (x) => !(x && typeof x === 'object' && (x as { $skip?: unknown }).$skip),
      );
    if (o.forEvery !== undefined && !list.items.length)
      throw new PbError(
        'E_NOT_FOUND',
        `repeat for every ${typeof over === 'string' ? over : 'item of the list'}: there is nothing to repeat for`,
        { possibleCause: 'this may be because forEvery needs at least one (forAny allows none)' },
      );
  }
  if (kinds !== 1)
    throw new PbError('E_INPUT', 'repeat takes one of: a number of times, while, until, or forEveryRow', {
      possibleCause:
        "this may be because repeat(3, ...), repeat({ while: 'the \"Next\" Button is enabled' }, ...), repeat({ forAny: '{{orders}}' }, ...)",
    });
  let left: number | undefined = rows?.length ?? list?.items.length;
  if (o.times !== undefined) {
    const n = Number(typeof o.times === 'string' ? resolve(o.times) : o.times);
    if (!Number.isFinite(n))
      throw new PbError('E_INPUT', `repeat needs a number of times, got ${JSON.stringify(o.times)}`);
    left = Math.floor(n);
  }
  const bottom = o.check === 'bottom';
  // The loop limit is a built-in trigger on the master block (2026-12-04): inherited, overridable,
  // removable ("loop limit": off). The block's own max and maxTime still win.
  const limit = currentSettings().triggers['loop limit'];
  const lim = limit && limit !== 'off' && limit.on === 'loop' ? limit : undefined;
  const max = o.max ?? (limit === 'off' ? Number.POSITIVE_INFINITY : (lim?.passes ?? MAX_PASSES));
  const until =
    Date.now() +
    (o.maxTime !== undefined
      ? ms(o.maxTime, MAX_TIME)
      : limit === 'off'
        ? Number.POSITIVE_INFINITY
        : (lim?.over ?? MAX_TIME));
  const counter = o.counter ?? 'pass';
  const title = o.title ?? slotText(o);
  // The slot: a number is decremented each time it is reached, and the loop ends at zero. At the
  // top it is checked before the decrement (2 runs twice, 0 never); at the bottom after it (2 runs
  // twice, 0 once).
  const go = async (): Promise<boolean> => {
    if (left !== undefined) {
      if (bottom) return --left > 0;
      if (left <= 0) return false;
      left--;
      return true;
    }
    return o.while !== undefined ? holds(o.while) : !(await holds(o.until!));
  };
  return step(title, async () => {
    // "Remember within the loop" finds this scope (Dan, 2026-12-04).
    markLoop(currentScope());
    if (o.settings) setSettings(currentScope(), o.settings);
    let pass = 0;
    for (;;) {
      if (!bottom && !(await go())) break;
      if (pass >= max || Date.now() > until)
        throw new PbError(
          'E_TIMEOUT',
          `${title} ran out: ${pass} passes${Date.now() > until ? ', out of time' : ''}`,
          {
            possibleCause: 'this may be because the condition never ended the loop before its max or maxTime',
          },
        );
      // A watchdog trigger stopped the step this loop is in: stop between passes.
      stopIfTold();
      pass++;
      // Per-pass caching in definitions sees the pass (batch 17, G166).
      setLoopPass(currentScope(), pass);
      // Passes share the repeat's own scope, so a value saved in one pass is seen by the next pass
      // and by the condition; nothing leaks out to the caller once the repeat ends.
      data.set(counter, pass);
      if (rows) {
        data.set('$current', rows[pass - 1]);
        data.set('$loop', pass);
        useRow(rows[pass - 1] ?? {}, currentScope());
      }
      if (list) {
        const item = list.items[pass - 1];
        data.set('$current', item);
        data.set('$loop', pass);
        if (o.context && !list.locs && item && typeof item === 'object' && !Array.isArray(item))
          useRow(item as Record<string, unknown>, currentScope());
        if (o.context && list.locs && list.page) {
          const here = list.locAt ? await list.locAt(pass - 1) : list.locs[pass - 1];
          if (here) await eachScoped(list.page, here, () => fn({ pass, item }));
          if (bottom && !(await go())) break;
          continue;
        }
      }
      await fn({ pass, item: list?.items[pass - 1] ?? rows?.[pass - 1] });
      if (bottom && !(await go())) break;
    }
    return pass;
  });
}
