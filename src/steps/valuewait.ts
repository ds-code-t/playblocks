// Waiting for a value: `wait for "{{run: token}}"` looks its one reference up again and again until some
// step has given it a value, in this test or, for a name of the run, in another test, worker or machine.
// The same on a page, in an app and on a live session: nothing here asks what the test is looking at.
// And a saved length of time, `wait for {{pause}} duration`: how long, known when the phrase runs.
import { currentTestInfo, followRunMap, parsePath, refuseLeftOver } from '../data/index.ts';
import { cameSaid, isBareNumber, readAsOf, readValue, textOf } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { lookFor, onlyReference, reference, resolve } from '../template/index.ts';
import { backgroundEnd } from './background.ts';
import type { StepAction } from './grammar.ts';
import { until } from './lists.ts';
import { valueReadAs } from './readas.ts';
import { ranWithNoKey, text } from './slots.ts';

/**
 * A bare reference names a thing by what it holds, so one that holds nothing yet names none, and the page
 * is not looked at for it. Said before the wait begins: no time it is given would bring it.
 */
export async function refuseUnsaved(a: StepAction): Promise<void> {
  const t = a.target;
  const ref = t && !('it' in t) && !t.category && !t.context.length ? onlyReference(t.text) : undefined;
  if (ref === undefined || !(await lookFor(ref, false)).missing) return;
  const said = `{{${ref.trim()}}}`;
  throw new PbError('E_TEMPLATE', `${said} found nothing, so it names no thing to wait for`, {
    possibleCause: `this may be because the wait is for the value itself: in quotes, the step waits until it is there (wait for "${said}")`,
  });
}

/** How long a phrase says, in milliseconds: written in it, or what a saved value holds; undefined where it says none. */
export function lengthSaid(a: StepAction): number | undefined {
  if (a.msOf === undefined) return a.ms;
  const v = resolve(a.msOf);
  // One reference that finds nothing stops the step, as wherever a step needs a value.
  if (v === null || v === undefined) text(a.msOf);
  const read = readValue(v, 'duration');
  const bare = !readAsOf(v) && isBareNumber(textOf(v));
  if (read.ok && !bare && Number(read.plain) >= 0) return Number(read.plain);
  throw new PbError('E_INPUT', `${a.msOf} holds ${cameSaid(v)}, which is no length of time`, {
    possibleCause: bare
      ? `this may be because its unit is missing (${textOf(v)} seconds)`
      : 'this may be because it holds another value: a length of time is a number and its unit, zero or more (2 minutes)',
  });
}

/** The run in the background a reference reads from (`upload.$RETURN`), where it reads from one. */
function runRead(ref: string): string | undefined {
  const { layers, source, rest } = reference.readHead(ref);
  if (source || (layers && !layers.includes('test'))) return undefined;
  const name = String(parsePath(rest)[0]);
  return backgroundEnd(name) && name;
}

/** Why a value has not come, as far as it can be told. */
function whyNot(): string {
  const workers = currentTestInfo()?.config.workers;
  if (workers === undefined) return 'this may be because nothing has saved it';
  // Another machine's tests save to the same run's map.
  if (workers === 1 && !process.env.PLAYBLOCKS_RUN_MAP)
    return 'this may be because the run has one worker: no other test runs while this one waits, so only what it runs in the background can save it';
  return 'this may be because the test that saves it failed, or comes later: the tests of one file run in order, in one worker, unless they are set to run in parallel';
}

/**
 * Wait until a phrase's reference finds something, and give it, read as the phrase says (`"{{run: due}}"
 * date`). A run in the background that ends without it is waited for no longer: that fails, and where a
 * time stands beside the wait (`or 2 minutes`) gives false, as that time running out does.
 */
export async function waitForValue(a: StepAction, usual: number): Promise<unknown> {
  const timeout = a.timeout ?? usual;
  const ref = onlyReference(a.value)!;
  const said = `{{${ref.trim()}}}`;
  const stop = followRunMap();
  try {
    const got = await until(timeout, async () => {
      refuseLeftOver('the rest of the wait');
      const run = runRead(ref);
      const end = run === undefined ? undefined : backgroundEnd(run);
      const { value, missing } = await lookFor(ref);
      if (!missing) return { value };
      if (!end) return undefined;
      const failed = a.orTime ? undefined : end.tell();
      if (failed) throw failed;
      // With a time beside the wait, no more to come is as good as that time running out.
      throw new PbError(
        a.orTime ? 'E_TIMEOUT' : 'E_STATE',
        `"${run}" ended (${end.status}), and ${said} has no value`,
        {
          possibleCause:
            ranWithNoKey(ref) ??
            'this may be because the run gives nothing back, or saves it under another name',
        },
      );
    });
    if (got) return valueReadAs(a, a.value, got.value);
  } finally {
    stop();
  }
  throw new PbError('E_TIMEOUT', `${said} has no value yet: timed out after ${timeout} ms`, {
    possibleCause: ranWithNoKey(ref) ?? whyNot(),
  });
}
