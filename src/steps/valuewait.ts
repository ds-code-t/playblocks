// Waiting for a value: `wait for "{{run: token}}"` looks its one reference up again and again until some
// step has given it a value, in this test or, for a name of the run, in another test, worker or machine.
// The same on a page, in an app and on a live session: nothing here asks what the test is looking at.
// And a saved length of time, `wait for {{pause}} duration`: how long, known when the phrase runs.
import { currentTestInfo, followRunMap, holdsElement, parsePath, refuseLeftOver } from '../data/index.ts';
import { cameSaid, isBareNumber, type Operand, readAsOf, readValue, textOf } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import { keepsSaved, lookFor, onlyReference, reference, resolve } from '../template/index.ts';
import { backgroundEnd } from './background.ts';
import type { StepAction } from './grammar.ts';
import { until } from './lists.ts';
import { valueReadAs } from './readas.ts';
import { whyNothing, text } from './slots.ts';

/** The reference a wait names its thing by, where it stands alone (`wait for {{row}}`). */
function namedBy({ target: t }: StepAction): string | undefined {
  return t && !('it' in t) && !t.category && !t.context.length ? onlyReference(t.text) : undefined;
}

/** The references that stand among several things a wait is for (`the "Done" Text or {{row}}`). */
function amongThings(o: Operand | undefined): string[] {
  if (o?.kind === 'list') return o.items.flatMap(amongSeveral);
  return [];
}
const amongSeveral = (o: Operand): string[] =>
  o.kind === 'value' && o.quote === 'template' && !o.slot && !o.vtype ? [o.text] : amongThings(o);

/** How a saved length of time is said to be one, where that is what a value holds. */
const saidLength = (said: string, v: unknown): string | undefined =>
  lengthIn(v) === undefined
    ? undefined
    : `this may be because it holds a length of time, which is said to be one (${said} duration)`;

/**
 * A bare reference names a thing by what it holds, so one that holds nothing yet names none, and the page
 * is not looked at for it; among several things it is a thing that was kept. Said before the wait begins: no
 * time it is given would bring it.
 */
export async function refuseUnsaved(a: StepAction): Promise<void> {
  const alone = namedBy(a);
  for (const ref of alone === undefined ? amongThings(a.lex?.query) : [alone]) {
    const said = `{{${ref.trim()}}}`;
    const { value, missing } = await lookFor(ref, false);
    if (missing)
      throw new PbError('E_TEMPLATE', `${said} found nothing, so it names no thing to wait for`, {
        possibleCause:
          whyNothing(ref) ??
          `this may be because the wait is for the value itself: in quotes, the step waits until it is there (wait for "${said}")`,
      });
    if (alone !== undefined || holdsElement(resolve(said, { whole: true }))) continue;
    throw new PbError('E_INPUT', `${said} holds ${cameSaid(value)}, which is no thing to wait for`, {
      possibleCause:
        saidLength(said, value) ??
        `this may be because it is a text of the thing: a thing is named with its kind (the "${said}" Text)`,
    });
  }
}

/** How long a phrase says, in milliseconds: written in it, or what a saved value holds; undefined where it says none. */
export const lengthSaid = (a: StepAction): number | undefined =>
  a.msOf === undefined ? a.ms : savedLength(a.msOf);

/** A number that says no unit. */
const noUnit = (v: unknown): boolean => !readAsOf(v) && isBareNumber(textOf(v));

/** The length of time a value is, in milliseconds; undefined for any other. */
function lengthIn(v: unknown): number | undefined {
  const read = readValue(v, 'duration');
  return read.ok && !noUnit(v) && Number(read.plain) >= 0 ? Number(read.plain) : undefined;
}

/** What a saved length of time comes to, in milliseconds. */
function savedLength(written: string): number {
  const v = resolve(written);
  // One reference that finds nothing stops the step, as wherever a step needs a value.
  if (v === null || v === undefined) text(written);
  const ms = lengthIn(v);
  if (ms !== undefined) return ms;
  throw new PbError('E_INPUT', `${written} holds ${cameSaid(v)}, which is no length of time`, {
    possibleCause: noUnit(v)
      ? `this may be because its unit is missing (${textOf(v)} seconds)`
      : 'this may be because it holds another value: a length of time is a number and its unit, zero or more (2 minutes)',
  });
}

/**
 * `… or 20 seconds`: the wait ends when either happens and never fails. It gives back what it waited for
 * as the wait does, true where that is nothing to keep, and false when the time ran out. `wait` is given the
 * phrase with its time, where that is a saved one.
 */
export async function inItsTime(a: StepAction, wait: (a: StepAction) => Promise<unknown>): Promise<unknown> {
  const timed = a.timeoutOf === undefined ? a : { ...a, timeout: savedLength(a.timeoutOf) };
  try {
    const got = await wait(timed);
    return got === undefined && a.orTime ? true : got;
  } catch (e) {
    if (!(e instanceof PbError) || e.code !== 'E_TIMEOUT') throw e;
    if (a.orTime) return false;
    // The thing a saved length of time would name is looked for, and may be there: a clock's text.
    const ref = a.word === 'wait for' && !e.possibleCause ? namedBy(a) : undefined;
    const why = ref && saidLength(`{{${ref.trim()}}}`, (await lookFor(ref, false)).value);
    throw why ? new PbError(e.code, e.message, { possibleCause: why, cause: e }) : e;
  }
}

/** The run in the background a reference reads from (`upload.$RETURN`), where it reads from one. */
function runRead(ref: string): string | undefined {
  const { layers, source, rest } = reference.readHead(ref);
  if (source || (layers && !layers.includes('test'))) return undefined;
  const name = String(parsePath(rest)[0]);
  return backgroundEnd(name) && name;
}

/** Whether a reference reads what is saved to the run, where nothing nearer has it: what another test can give. */
function ofTheRun(ref: string): boolean {
  const { layers, source } = reference.readHead(ref);
  return !source && (!layers || layers.includes('run'));
}

/** Why a value has not come, as far as it can be told. */
function whyNot(ref: string): string {
  if (keepsSaved(reference.readHead(ref).source))
    return 'this may be because nothing on this computer saved it to the ledger meanwhile; what another machine saves comes once its run is published';
  const workers = currentTestInfo()?.config.workers;
  if (workers === undefined) return 'this may be because nothing has saved it';
  if (!ofTheRun(ref))
    return `this may be because it is a value of this test alone, so only what the test runs in the background can save it; what another test saves to the run is read as {{run: ${reference.readHead(ref).rest}}}`;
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
  const run = await followRunMap();
  try {
    const got = await until(timeout, async () => {
      refuseLeftOver('the rest of the wait');
      const reads = runRead(ref);
      const end = reads === undefined ? undefined : backgroundEnd(reads);
      const { value, missing } = await run.look(() => lookFor(ref));
      if (!missing) return { value };
      if (!end) return undefined;
      const failed = a.orTime ? undefined : end.tell();
      if (failed) throw failed;
      // With a time beside the wait, no more to come is as good as that time running out.
      throw new PbError(
        a.orTime ? 'E_TIMEOUT' : 'E_STATE',
        `"${reads}" ended (${end.status}), and ${said} has no value`,
        {
          possibleCause:
            whyNothing(ref) ??
            'this may be because the run gives nothing back, or saves it under another name',
        },
      );
    });
    if (got) return valueReadAs(a, a.value, got.value);
    const away = ofTheRun(ref) ? run.away() : undefined;
    throw new PbError('E_TIMEOUT', `${said} has no value yet: timed out after ${timeout} ms`, {
      possibleCause:
        whyNothing(ref) ??
        (away === undefined
          ? whyNot(ref)
          : `this may be because the machine that holds what is saved to the run is not reached: ${away}`),
    });
  } finally {
    run.stop();
  }
}
