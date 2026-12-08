// Remote machines and maps as sentences (Dan, 2026-12-06, design part 7): each is an ordinary
// phrase, so it is a phrase block in the Workbench and runs in plain Playwright tests.
import { test as base } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { recordEvent } from '../records/index.ts';
import { resolve } from '../template/index.ts';
import { spanMs } from './ledger.ts';
import { reserveDesktop } from './remote.ts';
import { defineStep } from './run.ts';
import { currentSettings, settings } from './settings.ts';

const info = () => {
  try {
    return base.info();
  } catch {
    return undefined;
  }
};

defineStep(
  'reserve the desktop',
  {
    help: "Mark the test as controlling a machine's desktop: its desktop lease is taken now (on a machine) and kept until it ends. Put it first, or set desktop: true on the test's top block.",
  },
  async () => {
    settings({ desktop: true });
    await reserveDesktop(info());
  },
);

function isSet(key: string): boolean {
  try {
    const v = resolve(`{{$hasValue(${key})}}`);
    return v === true || v === 'true';
  } catch {
    return false;
  }
}

/** Wait until a value is set (another test, another worker, another machine may set it). */
export async function waitUntilSet(key: string, ms?: number): Promise<void> {
  const limit = ms ?? currentSettings().waitTime ?? 30_000;
  const start = Date.now();
  while (!isSet(key)) {
    if (Date.now() - start > limit)
      throw new PbError(
        'E_TIMEOUT',
        `the value "${key}" was never set: waited ${Math.round(limit / 1000)} s`,
        {
          possibleCause: `no test may save "${key}" to the run, or it takes longer than the wait (wait until the value "${key}" is set within 2m waits longer)`,
        },
      );
    await new Promise((r) => setTimeout(r, 200));
  }
  recordEvent({ type: 'log', level: 'info', msg: `"${key}" is set after ${Date.now() - start} ms` });
}

defineStep(
  'wait until the value {key} is set',
  {
    help: 'Wait until a value is set in any map this step reads (the test, the run map other tests write); fails naming it after the wait time (30 s by default).',
    slots: { key: { type: 'key' } },
  },
  async (_ctx, key) => waitUntilSet(key),
);

defineStep(
  'wait until the value {key} is set within {span}',
  {
    help: 'The same, with its own time limit (30s, 2m, 1h).',
    slots: { key: { type: 'key' }, span: { type: 'text' } },
  },
  async (_ctx, key, span) => {
    const ms = spanMs(span);
    if (ms === undefined)
      throw new PbError('E_INPUT', `"${span}" is not a span of time`, {
        possibleCause: 'the span may be written in another form (a number and a unit: 30s, 2m, 1h)',
      });
    await waitUntilSet(key, ms);
  },
);
