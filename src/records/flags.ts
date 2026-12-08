// Flags on a test's steps, and the conditions a test ran under (batch 14, G158 and G160). A flag
// is a warning that does not stop the test: the step goes on, the run log has a warning line, the
// step's record carries the flag, and a later failure in the same test names the flagged step as a
// possible cause (the possible-cause registry's conditions, src/steps/causes.ts). Tags are kept the
// same way: a condition the whole test ran under (a pinned built-in profile of another version),
// added to the record's tags so the dashboard and agents see it.
import { test as base, type TestInfo } from '@playwright/test';
import { currentStepPath, recordEvent } from './events.ts';

/** One flag on a step, or one condition the test ran under. */
export interface Flag {
  /** The condition's name, matched by the registry's `condition:<name>` entries. */
  condition: string;
  /** What happened, as a possible cause would say it. */
  detail: string;
  /** The step it was raised in (its path of titles), when there was one. */
  step?: string;
}

function info(): TestInfo | undefined {
  try {
    return base.info();
  } catch {
    return undefined;
  }
}

/** Outside a test (a tool, a unit test) flags are kept here, for the process. */
const loose: Flag[] = [];
const perTest = new WeakMap<object, Flag[]>();

function listNow(): Flag[] {
  const ti = info();
  if (!ti) return loose;
  let l = perTest.get(ti);
  if (!l) perTest.set(ti, (l = []));
  return l;
}

/**
 * Flag the step running now: a warning line in the run log and a `flag` event on the step. The
 * same detail in the same step is flagged once.
 */
export function flagStep(condition: string, detail: string): Flag {
  const step = currentStepPath() || undefined;
  const list = listNow();
  const had = list.find((f) => f.condition === condition && f.detail === detail && f.step === step);
  if (had) return had;
  const f: Flag = { condition, detail, ...(step ? { step } : {}) };
  list.push(f);
  recordEvent({ type: 'log', level: 'warn', msg: detail });
  recordEvent({ type: 'flag', condition, detail });
  return f;
}

/**
 * A condition the whole test ran under (no step): kept once per test and added to its record's
 * tags as `tag`, with a warning line in the run log.
 */
export function tagTest(condition: string, detail: string, tag: string): Flag {
  const list = listNow();
  const had = list.find((f) => f.condition === condition && f.detail === detail);
  if (had) return had;
  const f: Flag = { condition, detail };
  list.push(f);
  recordEvent({ type: 'log', level: 'warn', msg: detail });
  recordEvent({ type: 'tag', tag, condition, detail });
  return f;
}

/** The flags and conditions of the test running now (or of the process, outside a test). */
export function flagsNow(): Flag[] {
  return [...listNow()];
}

/** Forget the flags kept outside a test (tests of PlayBlocks itself). */
export function clearLooseFlags(): void {
  loose.length = 0;
}

/**
 * The `unresolved` setting (batch 14, G158): what a used value that still holds a `{{...}}`
 * reference does. `warn` (the default: a warning in the run log, the step flagged, and a later
 * failure names it), `error` (the step fails at once), or `off` (sent as written; a block that
 * means to send a reference turns it off for itself). `allow` is read as `off` (older blocks).
 */
export type UnresolvedMode = 'error' | 'warn' | 'off';

export function unresolvedMode(v: unknown): UnresolvedMode {
  const t = String(v ?? '')
    .trim()
    .toLowerCase();
  if (t === 'error' || t === 'fail') return 'error';
  if (t === 'off' || t === 'allow' || t === 'false' || t === 'none') return 'off';
  return 'warn';
}

/** The flag's words for an unfilled value: "the value <how> at step "..." still held {{x}}". */
export function unfilledDetail(how: string, unfilled: string[], step?: string): string {
  const list = [...new Set(unfilled)];
  return `the value ${how}${step ? ` at step "${step.split(' > ').at(-1)}"` : ''} still held ${list.join(', ')}`;
}
