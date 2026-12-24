// The doers of the pointer and the keys: pressing (the clicks), moving over, pressing keys,
// typing, pasting, clearing, choosing and scrolling. Each word's meaning is written once here and
// done the same way on a page and on a driver; the surface gives the gestures.
import { blanksIn, type Gesture, inOneGo, type MousePath } from '../driver/index.ts';
import { customCategory, type Description, getCategory } from '../element-types/index.ts';
import { convert } from '../lexicon/index.ts';
import { PbError, valueShort } from '../registry/index.ts';
import { defineDoer, type DoKit, testSide } from './doers.ts';
import { filledIn } from './filledin.ts';
import { listOf, said, type StepAction, type Target } from './grammar.ts';
import type { Look } from './surface.ts';
import { asHeld, asTaken } from './datefields.ts';
import { chooseIn } from './choose.ts';
import { parseKeys } from './keys.ts';
import { resolveKeys } from '../driver/index.ts';

/** The thing a phrase acts on, or its clear refusal. */
function thing(a: StepAction): Target {
  if (!a.target) throw new PbError('E_INPUT', `"${a.word}" needs an element`);
  return a.target;
}

/** One gesture at the element a phrase names, or at each one. */
const atEach = (a: StepAction, k: DoKit, g: Gesture) =>
  k.surface.each(a, thing(a), (hit) => k.surface.input(hit, g));

/**
 * The path the mouse takes for a phrase: what the phrase says, else its element type's default (a
 * menu item goes horizontally), else straight.
 */
export function pathOf(a: StepAction, t: Target | undefined = a.target): MousePath {
  if (a.path) return a.path;
  const d = t && !('it' in t) && !listOf(t) ? (t as Description) : undefined;
  return (
    (d?.category
      ? (getCategory(d.category) ?? (d.custom ? customCategory(d.category) : undefined))?.mousePath
      : undefined) ?? 'straight'
  );
}

// The clicks: one press, with the button and the keys the word holds (`shift-click`); `accept` on
// anything but a Dialog presses it.
for (const w of [
  'click',
  'middle-click',
  'shift-click',
  'control-click',
  'alt-click',
  'meta-click',
  'accept',
])
  defineDoer(w, (a, k) =>
    atEach(a, k, {
      pointer: 'press',
      ...(a.button ? { button: a.button } : {}),
      ...(a.modifiers?.length ? { hold: a.modifiers } : {}),
    }),
  );
defineDoer('double-click', (a, k) => atEach(a, k, { pointer: 'press', count: 2 }));
defineDoer('right-click', (a, k) => atEach(a, k, { pointer: 'press', button: 'right' }));
defineDoer('hover over', (a, k) => atEach(a, k, { pointer: 'move', path: pathOf(a) }));

/** The keys a phrase presses, as gestures: chords pressed in turn, and keys held round others. */
export function keyGestures(a: StepAction, k: Pick<DoKit, 'text'>): Gesture[] {
  const by = a.keysBySystem
    ? Object.fromEntries(Object.entries(a.keysBySystem).map(([s, v]) => [s, k.text(v ?? '')]))
    : undefined;
  const expr = resolveKeys(k.text(a.value ?? ''), by);
  if (expr === undefined) return [];
  return parseKeys(expr).map((op) =>
    'press' in op
      ? { keys: op.press }
      : 'down' in op
        ? { keys: op.down, hold: 'down' }
        : { keys: op.up, hold: 'up' },
  );
}

/** Keys given where the focus is, `times` over, in one go; a key held when something fails is let go. */
const giveKeys = (a: StepAction, k: DoKit): Promise<void> => inOneGo(() => keysOf(a, k));
async function keysOf(a: StepAction, k: DoKit): Promise<void> {
  const keys = keyGestures(a, k);
  const held: string[] = [];
  try {
    for (let n = 0; n < (a.times ?? 1); n++)
      for (const g of keys) {
        await k.surface.input(undefined, g);
        if ('hold' in g && g.hold === 'down') held.push(g.keys);
        else if ('hold' in g && g.hold === 'up') held.splice(held.lastIndexOf(g.keys), 1);
      }
  } finally {
    for (const key of held.reverse())
      await k.surface.input(undefined, { keys: key, hold: 'up' }).catch(() => {});
  }
}

// Keys go to the element, focused first: the one the phrase names, or the field the context gives. Else they go to
// whatever has the focus.
defineDoer('press', async (a, k) => {
  const on = (hit: unknown) =>
    inOneGo(async () => {
      await k.surface.input(hit, { focus: true });
      await giveKeys(a, k);
    });
  if (a.target) return k.surface.each(a, a.target, on);
  const here = await k.surface.here();
  return here ? on(here) : giveKeys(a, k);
});

const lettersOf = (text: string) => text.replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * In an app's window, which tells of no caret, the caret goes behind the last letter by a key, but where a mask
 * shows its blanks (`____ ____`): past those it takes no letter. A page's own press brings it there (`toType`).
 */
async function toItsEnd(value = '', k: DoKit): Promise<void> {
  const blanks = blanksIn(value);
  if (blanks && !lettersOf(value.slice(blanks.to))) return;
  const last = k.surface.tags.includes('mac') ? 'Meta+ArrowDown' : 'Control+End';
  await k.surface.input(undefined, { keys: /[\r\n]/.test(value) ? last : 'End' });
}

/** How long a field may take to show a text just typed, in ms. */
const SHOWS_IN = 1000;

/**
 * A field of a page that holds just what it held before a text was given to it took none of it: its mask or
 * its rules have no place for it. One that ends with the text's letters may hold them by it (`0` into
 * `0.00`), and one that was empty and is may have handed the text on (a box of tags, a scanner's), but for a
 * number's. A window of an app may tell late what its field holds, or never.
 */
async function tookIt(hit: unknown, had: Look, text: string, a: StepAction, k: DoKit): Promise<void> {
  const { value, role } = had;
  const letters = lettersOf(text);
  if (!k.surface.tags.includes('browser')) return;
  if (!letters || value === undefined || (!value && role !== 'spinbutton')) return;
  if (lettersOf(value).endsWith(letters)) return;
  for (const end = Date.now() + SHOWS_IN; ; await new Promise((ok) => setTimeout(ok, 100))) {
    const now = await k.surface.look(hit).catch(() => undefined);
    if (now?.value !== value) return;
    if (Date.now() >= end) break;
  }
  const holds = value ? `it still holds ${valueShort(value)}` : 'it is still empty';
  throw new PbError('E_STATE', `${said(a)}: the field took none of the text: ${holds}`, {
    possibleCause: `this may be because its mask or its rules take no such text there${value ? '; `set` empties the field first, and gives it the text alone' : " (a number's field takes digits)"}`,
  });
}

/**
 * Text goes in after what a field holds: the field is pressed, the caret goes to the end, and the
 * text is typed, or pasted with `paste`. Full access sets a named field's value straight to what it held
 * and the text, and puts a text for any other place in at once where the caret is, which no page takes for a
 * paste. A field drawn in parts (a date, a time) holds one value and no text, so what goes in is that
 * value whole.
 */
async function textIn(a: StepAction, k: DoKit, how: 'type' | 'paste'): Promise<void> {
  let typed = k.text(a.value, 'typed');
  const straight = k.mode === 'full';
  const given = straight && how === 'type' ? 'set' : how;
  /** Into a field, by the way it is drawn. */
  const into = async (hit: unknown): Promise<void> => {
    const look = await k.surface.look(hit);
    if (look.inParts) {
      const text = asHeld(typed, look.inParts);
      const give = () => k.surface.input(hit, { text, how: straight ? 'set' : 'replace' });
      return filledIn(hit, { whole: text }, k, give);
    }
    typed = asTaken(typed, look);
    const after = look.list ? '' : (look.value ?? '');
    const whole = after + typed;
    if (given === 'set' && a.target)
      return filledIn(hit, { whole, text: whole }, k, () =>
        k.surface.input(hit, { text: whole, how: 'set' }),
      );
    let filled = false;
    const heard = { filled: () => void (filled = true) };
    await filledIn(hit, { whole, text: typed, after }, k, async () => {
      await k.surface.input(hit, { pointer: 'press', toType: true });
      if (!k.surface.tags.includes('browser')) await toItsEnd(look.value, k);
      await k.surface.input(undefined, { text: typed, how: given, pressed: true, ...heard });
    });
    if (!filled) await tookIt(hit, look, typed, a, k);
  };
  if (a.target) return k.surface.each(a, a.target, (hit) => inOneGo(() => into(hit)));
  // Into the element the context gives, else wherever the focus is.
  const here = await k.surface.here();
  if (here) return inOneGo(() => into(here));
  return k.surface.input(undefined, { text: typed, how: given });
}
defineDoer('enter', (a, k) => textIn(a, k, 'type'));
defineDoer('paste', (a, k) => textIn(a, k, 'paste'));

defineDoer('clear', (a, k) =>
  k.surface.each(a, thing(a), (hit) =>
    inOneGo(() =>
      filledIn(hit, { whole: '', text: '' }, k, () =>
        k.surface.input(hit, { text: '', how: k.mode === 'full' ? 'set' : 'replace' }),
      ),
    ),
  ),
);

defineDoer('select', (a, k) => {
  const values = (a.values ?? [a.value ?? '']).map((v) => k.text(v, 'selected'));
  return k.surface.each(a, thing(a), (hit) => inOneGo(() => chooseIn(hit, values, k)));
});

// Scrolling to a thing brings it into view as a person does; with none, the page scrolls by an
// amount in the word's direction.
for (const w of ['scroll', 'scroll up', 'scroll down', 'scroll left', 'scroll right'])
  defineDoer(w, async (a, k) => {
    if (a.target) return k.surface.each(a, a.target, (hit) => k.surface.show(hit));
    const by =
      (a.direction === 'up' || a.direction === 'left' ? -1 : 1) *
      (a.value === undefined ? 600 : (convert(k.text(a.value), 'number') as number));
    const across = a.direction === 'left' || a.direction === 'right';
    return k.surface.input(undefined, { scroll: { dx: across ? by : 0, dy: across ? 0 : by } });
  });

// Files go to a file input: a path the step writes (relative to the project), or a file made on the
// spot from the phrase's value.
defineDoer('attach', async (a, k) => {
  const name = k.text(a.value);
  const file = a.newFile ? testSide(k, a.word, 'a new file').newFile(name, a.input) : k.path(name);
  await atEach(a, k, { files: [file] });
  return a.newFile ? { name, file } : undefined;
});

// Dragging presses on the thing and lets go on the destination (or by an offset), along the
// phrase's path or the destination type's.
defineDoer('drag', async (a, k) => {
  if (a.by) {
    const by = a.by;
    return k.surface.each(a, thing(a), (from) => k.surface.drag(from, { by }, 'straight'));
  }
  if (!a.to) throw new PbError('E_INPUT', `"${a.word}" needs where to drag it`);
  let to: unknown;
  await k.surface.each(a, a.to, async (hit) => {
    to = hit;
  });
  return k.surface.each(a, thing(a), (from) => k.surface.drag(from, to, pathOf(a, a.to)));
});

// The mouse on its own: its button pressed on a thing (moved there first), let go (on a thing, or
// where it is), and moved to a thing or by an offset.
defineDoer('press the mouse on', (a, k) =>
  inOneGo(async () => {
    await atEach(a, k, { pointer: 'move', path: pathOf(a) });
    await k.surface.input(undefined, { pointer: 'down' });
  }),
);
defineDoer('release the mouse', (a, k) =>
  inOneGo(async () => {
    if (a.target) await atEach(a, k, { pointer: 'move', path: pathOf(a) });
    await k.surface.input(undefined, { pointer: 'up' });
  }),
);
defineDoer('move the mouse', (a, k) =>
  a.by
    ? k.surface.input(undefined, { pointer: 'move', by: a.by })
    : atEach(a, k, { pointer: 'move', path: pathOf(a) }),
);
