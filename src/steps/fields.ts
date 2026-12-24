// The doer of `set`: a name ends holding a value (kept by the saving rules, as `save` keeps one), or
// a field ends holding exactly the value given, each kind of field reaching it its own way: a list
// is chosen from, by typing where it is typed in, a box that is checked or not is pressed until it is
// as said, a slider is moved by its keys, and a text field is emptied and typed into (filled straight in
// full access).
import { inOneGo } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import { plainOf } from '../lexicon/index.ts';
import { setIn, setTyped } from './choose.ts';
import { asHeld, asTaken } from './datefields.ts';
import { defineDoer, type DoKit } from './doers.ts';
import { filledIn } from './filledin.ts';
import { nameFilled } from './slots.ts';
import { PARTLY } from './surface.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** The words that leave a checkable box unchecked; anything else checks it. */
const OFF = /^(false|no|off|0|unchecked)$/i;

/** The roles of a box that is checked or not. */
const CHECKABLE = new Set(['checkbox', 'radio', 'switch', 'menuitemcheckbox']);

defineDoer('set', async (a, k) => {
  if (a.saveAs !== undefined) {
    const v = k.value(a.value ?? '');
    k.keep(nameFilled(a, k), v);
    return v;
  }
  if (!a.target) throw new PbError('E_INPUT', `"${a.word}" needs a field or a name`);
  const want = k.text(a.value, 'typed');
  const setTo = async (hit: unknown): Promise<unknown> => {
    const look = await k.surface.look(hit);
    // A list a person chooses from; one that is typed in is searched by typing.
    const how = k.mode === 'full' ? 'set' : 'replace';
    if (look.role === 'listbox' || look.role === 'combobox')
      return look.states.includes('editable') ? setTyped(hit, { text: want, how }, k) : setIn(hit, want, k);
    if (CHECKABLE.has(look.role)) {
      const on = !OFF.test(want.trim());
      const press = () => k.surface.input(hit, { pointer: 'press' });
      if (!look.states.includes(PARTLY)) {
        if (look.states.includes('checked') !== on) await press();
        return;
      }
      // A press on a box ticked partly ticks it or clears it, as the page has it: it is looked at
      // once the dash is gone (a second at most), and pressed again when it is the other way.
      await press();
      for (const end = Date.now() + 1000; ; await sleep(50)) {
        const now = await k.surface.seen(hit);
        if (!now || (await now.state(on ? 'checked' : 'unchecked'))) return;
        if ((await now.state(on ? 'unchecked' : 'checked')) || Date.now() > end) return press();
      }
    }
    if (look.role === 'slider') return slideTo(hit, Number(plainOf(want.trim(), 'number')), k);
    const text = look.inParts ? asHeld(want, look.inParts) : asTaken(want, look);
    const give = () => k.surface.input(hit, { text, how });
    return filledIn(hit, { whole: text, ...(look.inParts ? {} : { text }) }, k, give);
  };
  await k.surface.each(a, a.target, (hit) => inOneGo(() => setTo(hit)));
});

/** How long a slider that has not moved yet is waited for after a key (ms). */
const ANSWERS = 250;
/** Keys that go straight to a slider's number; past that many, the larger jumps go first. */
const STRAIGHT = 20;

/**
 * Move a slider to a number with the keys, as a person does with the focus on it. How far a key moves
 * it, and which way, is the slider's own, so it is read off the first press; a far number is come near
 * to by the larger jumps (Page Up, Page Down) where the slider has them.
 */
async function slideTo(hit: unknown, want: number, k: DoKit): Promise<void> {
  const read = async () => {
    const at = await k.surface.look(hit);
    const n = Number(at.value);
    if (!at.value || Number.isNaN(n))
      throw new PbError('E_STATE', 'the slider does not say which number it stands at');
    if (at.states.includes('disabled')) throw new PbError('E_STATE', 'it is disabled now');
    return n;
  };
  let now = await read();
  const there = () => Math.abs(want - now) <= 1e-9 * Math.max(1, Math.abs(want));
  if (there()) return;
  await k.surface.input(hit, { focus: true });
  /** Press a key of a pair towards the number, `times` over; how far it moved. */
  const press = async ([up, down]: readonly [string, string], times = 1) => {
    const [from, more] = [now, want > now];
    for (let i = 0; i < times; i++) await k.surface.input(undefined, { keys: more ? up : down });
    now = await read();
    // A page of a script's own, or an app, may move it a moment after the key.
    for (const end = Date.now() + ANSWERS; now === from && Date.now() < end; now = await read())
      await sleep(25);
    return more ? now - from : from - now;
  };
  let step: readonly [string, string] = ['ArrowUp', 'ArrowDown'];
  let jump: readonly [string, string] = ['PageUp', 'PageDown'];
  const from = now;
  let by = await press(step);
  if (by < 0) {
    // This slider's keys go the other way.
    step = ['ArrowDown', 'ArrowUp'];
    jump = ['PageDown', 'PageUp'];
    by = -by;
  }
  if (!by)
    throw new PbError('E_STATE', `the slider stays at ${from}: its keys do not move it towards ${want}`, {
      possibleCause: `this may be because ${from} is as far as it goes, or it is moved only by dragging`,
    });
  const left = () => Math.floor(Math.abs(want - now) / by + 1e-6);
  if (left() > STRAIGHT) {
    const far = Math.abs(await press(jump));
    if (far > by && !there()) {
      const jumps = Math.floor(Math.abs(want - now) / far + 1e-6);
      if (jumps) await press(jump, jumps);
    }
  }
  if (!there() && left()) await press(step, left());
  if (there()) return;
  const before = now;
  await press(step);
  if (there()) return;
  throw new PbError('E_STATE', `the slider never stands at ${want}: from ${before} it goes to ${now}`, {
    possibleCause: `this may be because it moves ${by} at a time, or ${before} is as far as it goes`,
  });
}
