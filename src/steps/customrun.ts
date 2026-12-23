// The doer of a custom step of the project's (`'(apply discount to (the "Ada" Row) in (red))'`): what fills
// its slots is read and asked for its kind, and its code runs with them, in the line's own step. It opens no
// scope: the steps in its code read a slot by its name (`{{row}}`) until it ends, and what they save goes
// where the line's own would. Running code belongs to a test, so on a live session it is refused.
import { readFileSync } from 'node:fs';
import { customKey } from '../backbone/index.ts';
import { data, NamedElement, stepsFailed } from '../data/index.ts';
import { type CustomStepKit, type Level, PbError } from '../registry/index.ts';
import { isReference } from '../template/index.ts';
import { addToError } from './adderror.ts';
import { customStepsNow } from './core.ts';
import { customInputs, type CustomStepSays, USUAL_LEVEL } from './customstep.ts';
import { liveCode } from './definitioncode.ts';
import { defineDoer, type DoKit } from './doers.ts';
import type { StepAction } from './grammar.ts';
import { giveTo } from './itvalue.ts';
import { foundNothing } from './slots.ts';
import { handedIn, holdsKind, ofKind } from './ofkind.ts';
import type { HeldDefinition } from './profilefiles.ts';

/** The custom step a phrase says, as the profiles in force define it. */
function stepOf(a: StepAction): HeldDefinition {
  const step = customStepsNow().get(a.custom!);
  if (step) return step.held;
  // It was there when the line was read.
  throw new PbError('E_NOT_FOUND', `no custom step "${a.custom}" is defined in the profiles in force`);
}

/** How far the custom step of a phrase reaches into the app. */
export const customLevel = (a: StepAction): Level =>
  (customStepsNow().get(a.custom!)?.held.parts as CustomStepSays | undefined)?.level ?? USUAL_LEVEL;

/** What fills each slot, by its name, as the kind the slot says. */
async function filled(a: StepAction, k: DoKit, h: HeldDefinition): Promise<Record<string, unknown>> {
  const inputs = customInputs(h.key, h.parts as CustomStepSays);
  const out: Record<string, unknown> = {};
  for (const { name, from } of a.passing ?? []) {
    const v = await k.handed(from);
    if ((v === undefined || v === null) && from.value && isReference(from.value))
      throw foundNothing(from.value, `the slot (${name})`);
    const one = (x: unknown) => ofKind(x, inputs[name].kind, `(${name}) takes`);
    // Several things, `every Row …`, are each of the kind.
    const things = Array.isArray(v) && v.length > 0 && v.every((x) => x instanceof NamedElement);
    out[name] = handedIn(v, name, () => (things ? v.map(one) : one(v)));
  }
  return out;
}

/** Run something with names of its own in the line's step, and what stood there under them put back after it. */
async function withNames<T>(names: Record<string, unknown>, fn: () => Promise<T>): Promise<T> {
  const { map } = data.scope;
  const before = Object.keys(names).map((n) => [n, map.entries(n)] as const);
  for (const [n, v] of Object.entries(names)) map.put(n, v);
  try {
    return await fn();
  } finally {
    for (const [n, had] of before) {
      if (had) map.keep(n, [...had]);
      else map.forget(n);
    }
  }
}

/**
 * The line of a custom step's file that a step in its code is written on; the definition's own where the
 * step is put together there, or written twice. (Playwright tells the lines of a file it loads while a test
 * runs as they are after it is compiled.)
 */
function lineIn({ own }: HeldDefinition, sentence: string | undefined): number | undefined {
  const parts = sentence ? readFileSync(own.path, 'utf8').split(sentence) : [];
  return parts.length === 2 ? parts[0].split('\n').length : own.line;
}

/** Say on an error which custom step it came from, where that is, and the step in its code that failed. */
function tellWhere(e: unknown, h: HeldDefinition): void {
  if (!(e instanceof Error)) return;
  // The step that failed right under this one is the last the error came through.
  const inner = stepsFailed(e).at(-1);
  const line = lineIn(h, inner?.title);
  addToError(
    e,
    `In the custom step "${h.key}" (${h.own.file}${line === undefined ? '' : `:${line}`})${inner ? `, at: ${inner.title}` : ''}`,
  );
}

defineDoer('action.custom', async (a, k) => {
  const h = stepOf(a);
  if (!k.test)
    throw new PbError(
      'E_UNSUPPORTED',
      `the custom step "${h.key}" is code of the project (${h.own.file}), and a live session runs none`,
      {
        possibleCause:
          'this may be because a live session reads a project and never runs its code: put the line in a test and run that (npx playblocks test <file>)',
      },
    );
  const says = h.parts as CustomStepSays;
  const inputs = await filled(a, k, h);
  const run = liveCode(h, 'run') as (given: Record<string, unknown>, kit: CustomStepKit) => unknown;
  k.say('info', `the custom step "${h.key}" (${h.own.file})`);
  const out = await withNames(inputs, async () => {
    // What a phrase before it gave is no `it` of the steps in its code.
    giveTo(data.scope, {});
    try {
      return await run(inputs, { page: k.test!.page()!, is: holdsKind });
    } catch (e) {
      tellWhere(e, h);
      throw e;
    }
  });
  return says.gives === undefined || out === undefined
    ? out
    : ofKind(out, says.gives, `the custom step "${customKey(h.key)}" gives`, true);
});
