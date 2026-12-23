// Choosing from a list: the browser's own and an app's by a gesture, one the page draws itself as a person
// does, by opening it, turning the wheel over it where it shows its options a few at a time, and pressing
// each option by its words. One that is typed in is searched as a person does: what is typed brings its
// options up. The options are the ones the type Option finds in the frame.
import { PbError } from '../registry/index.ts';
import { textMatches } from '../element-types/index.ts';
import type { Gesture } from '../driver/index.ts';
import { lettersOf } from '../watch/index.ts';
import type { DoKit } from './doers.ts';
import type { ShownList, Surface } from './surface.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** How long a list takes to draw its next options after the wheel, and between two looks (ms). */
const SETTLES = 40;
const GAP = 100;
/** One that still says it is shut this long after the press is pressed once more: its last list may have been closing (ms). */
const AGAIN = 600;
/** What is typed has brought up what it will once nothing of the list changes for this long, and no answer is awaited (ms). */
const FOUND = 1000;
/** What a page takes away of a text it does not take is gone this soon after the field is left (ms). */
const LEFT = 300;
/** A list that goes on for ever (it loads more as it is scrolled) is turned this many times at most, each way. */
const TURNS = 200;

type Option = ShownList<unknown>['options'][number];

const isIt = (words: string, want: string): boolean => textMatches(words, want, undefined, 'equals');
/** What a drop-down says is chosen in it, as a person reads it: the words on it where it holds none (Material UI). */
const holds = async (hit: unknown, s: Surface): Promise<string> => {
  const now = await s.seen(hit);
  return now?.held ?? now?.text ?? '';
};
/** Whether an option is one of several a drop-down says are chosen. */
const among = (held: string, want: string): boolean => held.split(/,\s*/).some((one) => isIt(one, want));

/** What choosing asks of the step's kit: in human mode, as where none is said, an option the page hides is none. */
type ChooseKit = Pick<DoKit, 'surface' | 'timeout'> & Partial<Pick<DoKit, 'mode'>>;

/** Whether a text still stands in a field that was left: as it was typed, or with other signs in it (`0915` as `09:15`). */
const stands = (now: string, typed: string): boolean =>
  isIt(now, typed) || (!!lettersOf(typed) && lettersOf(now) === lettersOf(typed));

/** Choose the options named, in turn; one that is chosen already stays so. */
export async function chooseIn(hit: unknown, values: string[], k: ChooseKit): Promise<void> {
  const s = k.surface;
  const list = await s.list(hit);
  if (!list) return s.input(hit, { choose: values, ...(k.mode === 'full' ? { unseen: true } : {}) });
  const typedIn = !list.aside && (await s.look(hit)).states.includes('editable');
  // What stands in one that is typed in may be typed and not chosen.
  for (const want of values)
    if (typedIn) await searchIn(hit, want, k);
    else if (!isIt(await holds(hit, s), want)) await chooseShown(hit, want, s, k.timeout);
}

/** Choose from a list that is typed in: opened, and searched by typing where the option does not show so. */
async function searchIn(hit: unknown, want: string, k: ChooseKit): Promise<void> {
  const s = k.surface;
  const patience = Math.min(FOUND, k.timeout);
  const shown = await pressOption(hit, want, s, k.timeout, { patience });
  if (!shown) return;
  const type = () => s.input(hit, { text: want, how: 'replace' });
  const has = await pressOption(hit, want, s, k.timeout, { type, patience: k.timeout });
  if (has) throw noOption(want, has.length ? has : shown);
}

/** Bring a list to one option and no other: one that is chosen stays so. */
export async function setIn(hit: unknown, want: string, k: ChooseKit): Promise<void> {
  await chooseIn(hit, [want], k);
  if (await k.surface.list(hit)) await alone(hit, want, k);
}

/**
 * Bring a list that is typed in to one option and no other: what is typed brings the option up, and it is
 * pressed. A text its list does not have stays as it is typed where the page lets it stand once the field is
 * left; where the page takes it away, the list has no such option.
 */
export async function setTyped(
  hit: unknown,
  typing: Extract<Gesture, { text: string }>,
  k: Pick<DoKit, 'surface' | 'timeout'>,
): Promise<void> {
  const s = k.surface;
  const want = typing.text;
  const type = () => s.input(hit, typing);
  const list = await s.list(hit);
  if (!list || list.aside || !want.trim()) return type();
  // Where the text does not stand, an option may only have been late: it is typed once more, and waited for.
  let held = '';
  let has: string[] | undefined;
  for (const patience of [Math.min(FOUND, k.timeout), k.timeout]) {
    has = await pressOption(hit, want, s, k.timeout, { type, patience });
    if (!has) return alone(hit, want, k);
    await s.input(undefined, { keys: 'Tab' });
    let now = await s.seen(hit);
    for (const end = Date.now() + LEFT; now && stands(now.held ?? '', want); now = await s.seen(hit)) {
      if (Date.now() >= end) return s.input(hit, { focus: true });
      await sleep(GAP);
    }
    // A field that goes as it is left (a cell of a grid) has taken it.
    if (!now) return;
    held = now.held ?? '';
  }
  throw noOption(
    want,
    has!,
    `this may be because it takes only what is on its list: once it is left, it holds ${held ? `"${held}"` : 'nothing'}`,
  );
}

/**
 * What else a list of several has chosen beside an option is pressed away. Which list takes several shows
 * once the option is chosen beside another.
 */
async function alone(hit: unknown, want: string, k: Pick<DoKit, 'surface' | 'timeout'>): Promise<void> {
  const s = k.surface;
  let end = Date.now() + AGAIN;
  let opened = 0;
  for (let several = false; ; await sleep(GAP)) {
    const now = await holds(hit, s);
    if (isIt(now, want)) return;
    const list = await s.list(hit);
    const all = list?.options.filter((o) => o.chosen) ?? [];
    const others = all.some((o) => isIt(o.words, want)) ? all.filter((o) => !isIt(o.words, want)) : [];
    if (!several && (others.length || among(now, want))) {
      several = true;
      end = Date.now() + k.timeout;
    }
    const other = others[0] && (await held(others[0].hit));
    if (other) await s.input(other, { pointer: 'press' });
    // One that shuts at each choice shows what is chosen once it is open again.
    else if (several && list?.open === false && Date.now() > opened + AGAIN) {
      opened = Date.now();
      await openList(hit, list, s);
    }
    if (Date.now() < end) continue;
    if (!several) return;
    throw new PbError('E_STATE', `the list holds "${now}", where it was set to "${want}"`, {
      possibleCause: 'this may be because what is chosen in it is taken away by its cross alone',
    });
  }
}

/** Open a list by a press on it, or on its arrow where a press on the rest is there to type in. */
const openList = async (hit: unknown, list: ShownList<unknown> | undefined, s: Surface): Promise<void> =>
  s.input((await list?.arrow?.()) ?? hit, { pointer: 'press' });

/** Numbers by what they count, words by the alphabet. */
const inOrder = new Intl.Collator(undefined, { numeric: true }).compare;

/** Which way to turn a list first: up where it stands in order and the option comes before those that show; both are tried. */
function firstWay(want: string, shown: Option[]): 'down' | 'up' {
  const [a, b] = [shown[0]!.words, shown.at(-1)!.words];
  return inOrder(a, b) * inOrder(want, a) > 0 ? 'up' : 'down';
}

/** Press an option of a list the page draws; one that is chosen may be on the list no more (react-select). */
async function chooseShown(hit: unknown, want: string, s: Surface, timeout: number): Promise<void> {
  const has = await pressOption(hit, want, s, timeout);
  if (has && !among(await holds(hit, s), want)) throw noOption(want, has);
}

/** How a list that is typed in is looked through. */
interface Search {
  /** What brings the option up, in the place of a press that opens the list. */
  type?(): Promise<void>;
  /** How long after the last change of the list the option is waited for (ms). */
  patience: number;
}

/**
 * Open a list the page draws and press an option of it; of a list of several, one that is chosen is left so.
 * Where the time is up and it has none of those words, the options that show.
 */
async function pressOption(
  hit: unknown,
  want: string,
  s: Surface,
  timeout: number,
  search?: Search,
): Promise<string[] | undefined> {
  let list = await s.list(hit);
  // Where nothing says whose the options that show are, those that showed before it opened are not its own.
  const others = new Set(list && !list.own && !list.open ? list.options.map((o) => o.ref) : []);
  const its = () => (list?.options ?? []).filter((o) => list!.own || !others.has(o.ref));
  /** The option, held; undefined where it does not show, or was drawn again since the look. */
  const one = () => its().find((o) => isIt(o.words, want));
  const named = async () => held(one()?.hit);
  let option = list?.open === false ? undefined : await named();
  const open = () => openList(hit, list, s);
  // What the page asks as it goes on, long after, is no answer to it (a page that asks all the while).
  let done = Number.POSITIVE_INFINITY;
  const asks = search && s.asks?.(() => Date.now() < done + FOUND);
  try {
    if (!option && search?.type) await search.type();
    else if (!option && !list?.open) await open();
    done = Date.now();
    let again: number | undefined = done + AGAIN;
    let way: 'down' | 'up' | undefined;
    let other = false;
    let turns = 0;
    let shows = '';
    let changed = Date.now();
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
        changed = Date.now();
        end = changed + timeout;
        continue;
      }
      if (again && list?.open) again = undefined;
      if (again && list?.open === false && Date.now() >= again) {
        again = undefined;
        // A press on a text box is there to type in; its arrow opens the list.
        if (!search?.type || list.arrow) await open();
      }
      const now = JSON.stringify([list?.open, shown.map((o) => o.words)]);
      if (now !== shows || asks?.open()) [shows, changed] = [now, Date.now()];
      if (Date.now() >= (search ? Math.min(end, changed + search.patience) : end)) {
        if (!asks?.open()) return shown.map((o) => o.words);
        throw new PbError(
          'E_TIMEOUT',
          `cannot tell whether the list has an option "${want}": its page still waits for an answer`,
          {
            possibleCause:
              'this may be because its server is slow (a longer wait time helps), or because the page asked for something else (`enter` types the text and chooses nothing)',
          },
        );
      }
      await sleep(GAP);
    }
  } finally {
    asks?.stop();
  }
  if (!list?.several || !one()?.chosen) await s.input(option, { pointer: 'press' });
  return undefined;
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

function noOption(want: string, has: string[], why?: string): PbError {
  const shut = 'this may be because it did not open, or its options are drawn as something else';
  const possibleCause = why ?? (has.length ? undefined : shut);
  return new PbError('E_NOT_FOUND', `the list has no option "${want}"`, {
    ...(has.length ? { candidates: has.slice(0, 12) } : {}),
    ...(possibleCause ? { possibleCause } : {}),
  });
}
