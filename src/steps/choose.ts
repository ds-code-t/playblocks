// Choosing from a list: the browser's own and an app's by a gesture, one the page draws itself as a person
// does, by opening it, turning the wheel over it where it shows its options a few at a time, and pressing
// each option by its words. The options are the ones the type Option finds in the frame.
import { PbError } from '../registry/index.ts';
import { textMatches } from '../element-types/index.ts';
import type { DoKit } from './doers.ts';
import type { ShownList, Surface } from './surface.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** How long a list takes to draw its next options after the wheel, and between two looks (ms). */
const SETTLES = 40;
const GAP = 100;
/** One that still says it is shut this long after the press is pressed once more: its last list may have been closing (ms). */
const AGAIN = 600;
/** A list that goes on for ever (it loads more as it is scrolled) is turned this many times at most, each way. */
const TURNS = 200;

type Option = ShownList<unknown>['options'][number];

const isIt = (words: string, want: string): boolean => textMatches(words, want, undefined, 'equals');
/** What a drop-down says is chosen in it, as a person reads it. */
const holds = async (hit: unknown, s: Surface): Promise<string> => (await s.seen(hit))?.held ?? '';
/** Whether an option is one of several a drop-down says are chosen. */
const among = (held: string, want: string): boolean => held.split(/,\s*/).some((one) => isIt(one, want));

/** What choosing asks of the step's kit: in human mode, as where none is said, an option the page hides is none. */
type ChooseKit = Pick<DoKit, 'surface' | 'timeout'> & Partial<Pick<DoKit, 'mode'>>;

/** Choose the options named, in turn; one that is chosen already stays so. */
export async function chooseIn(hit: unknown, values: string[], k: ChooseKit): Promise<void> {
  const s = k.surface;
  if (!(await s.list(hit)))
    return s.input(hit, { choose: values, ...(k.mode === 'full' ? { unseen: true } : {}) });
  for (const want of values) if (!isIt(await holds(hit, s), want)) await chooseShown(hit, want, s, k.timeout);
}

/**
 * Bring a list to one option and no other: one that is chosen stays so, and what else a list of several has
 * chosen is pressed away. Which list takes several shows once the option is chosen beside another.
 */
export async function setIn(hit: unknown, want: string, k: ChooseKit): Promise<void> {
  const s = k.surface;
  await chooseIn(hit, [want], k);
  if (!(await s.list(hit))) return;
  let end = Date.now() + AGAIN;
  for (let several = false; ; await sleep(GAP)) {
    const now = await holds(hit, s);
    if (isIt(now, want)) return;
    const all = (await s.list(hit))?.options.filter((o) => o.chosen) ?? [];
    const others = all.some((o) => isIt(o.words, want)) ? all.filter((o) => !isIt(o.words, want)) : [];
    if (!several && (others.length || among(now, want))) {
      several = true;
      end = Date.now() + k.timeout;
    }
    const other = others[0] && (await held(others[0].hit));
    if (other) await s.input(other, { pointer: 'press' });
    if (Date.now() < end) continue;
    if (!several) return;
    throw new PbError('E_STATE', `the list holds "${now}", where it was set to "${want}"`, {
      possibleCause: 'this may be because what is chosen in it is taken away by its cross alone',
    });
  }
}

/** Numbers by what they count, words by the alphabet. */
const inOrder = new Intl.Collator(undefined, { numeric: true }).compare;

/** Which way to turn a list first: up where it stands in order and the option comes before those that show; both are tried. */
function firstWay(want: string, shown: Option[]): 'down' | 'up' {
  const [a, b] = [shown[0]!.words, shown.at(-1)!.words];
  return inOrder(a, b) * inOrder(want, a) > 0 ? 'up' : 'down';
}

/** Press an option of a list the page draws; of a list of several, one that is chosen is left so. */
async function chooseShown(hit: unknown, want: string, s: Surface, timeout: number): Promise<void> {
  let list = await s.list(hit);
  // Where nothing says whose the options that show are, those that showed before it opened are not its own.
  const others = new Set(list && !list.own && !list.open ? list.options.map((o) => o.ref) : []);
  const its = () => (list?.options ?? []).filter((o) => list!.own || !others.has(o.ref));
  /** The option, held; undefined where it does not show, or was drawn again since the look. */
  const one = () => its().find((o) => isIt(o.words, want));
  const named = async () => held(one()?.hit);
  let option = list?.open === false ? undefined : await named();
  const open = async () => s.input((await list?.arrow?.()) ?? hit, { pointer: 'press' });
  if (!option && !list?.open) await open();
  let again: number | undefined = Date.now() + AGAIN;
  let way: 'down' | 'up' | undefined;
  let other = false;
  let turns = 0;
  for (let end = Date.now() + timeout; !option; ) {
    list = await s.list(hit);
    option = await named();
    if (option) break;
    const shown = its();
    if (shown.length) way ??= firstWay(want, shown);
    // At its end, or turned long enough: the other way, once.
    if (way && !other && (!list?.[way] || turns >= TURNS)) {
      other = true;
      way = way === 'down' ? 'up' : 'down';
      turns = 0;
    }
    const by = way && shown.length && turns < TURNS ? list?.[way] : undefined;
    const over = by && (await held(list?.over));
    if (over) {
      turns++;
      await s.input(over, { scroll: { dx: 0, dy: way === 'down' ? by : -by } });
      await sleep(SETTLES);
      end = Date.now() + timeout;
      continue;
    }
    if (again && list?.open) again = undefined;
    if (again && list?.open === false && Date.now() >= again) {
      again = undefined;
      await open();
    }
    if (Date.now() >= end) {
      // One that is chosen may be on the list no more (react-select).
      if (among(await holds(hit, s), want)) return;
      throw noOption(
        want,
        its().map((o) => o.words),
      );
    }
    await sleep(GAP);
  }
  if (!list?.several || !one()?.chosen) await s.input(option, { pointer: 'press' });
}

/** An option held to act on; undefined where the page drew it again since it was read. */
async function held(hit: Option['hit'] | undefined): Promise<unknown> {
  try {
    return await hit?.();
  } catch (e) {
    if ((e as PbError).code === 'E_STALE_REF') return undefined;
    throw e;
  }
}

function noOption(want: string, has: string[]): PbError {
  return new PbError('E_NOT_FOUND', `the list has no option "${want}"`, {
    ...(has.length
      ? { candidates: has.slice(0, 12) }
      : { possibleCause: 'this may be because it did not open, or its options are drawn as something else' }),
  });
}
