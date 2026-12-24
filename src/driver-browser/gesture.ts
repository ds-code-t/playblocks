// One gesture given to a browser page, as a person gives it: the real mouse and keyboard through
// Playwright. The browser driver (by ref) and the steps' page adapter (by locator) both give their
// input here.
import type { ElementHandle, Locator, Page } from '@playwright/test';
import { buttonGesture, type Gesture, gestureKind, type MayWait, styledLetters } from '../driver/index.ts';
import { PbError } from '../registry/index.ts';
import { norm } from '../snapshot/index.ts';
import { HANDS_PACE, heldNow, type PressedField, pageTime, pressForText, toItsPlace } from './caret.ts';
import { inParts, type OutsideNode, typeInParts } from './dateparts.ts';
import { engineIn, withEngines, worldEngine } from './engines.ts';
import { inFront, unitOf } from './ownway.ts';
import { pasteText } from './pasted.ts';
import { kept } from './session.ts';
import { emptied, type Keys, typeReadBack } from './typedin.ts';
import { giveUntold } from './untold.ts';

/** Around what the engine says of the options a dropdown has none of, or that nobody can choose now. */
const NO_OPTION = 'pb-no-option';
/** Of the options named, those there are none of, with those of them that the page hides, and those that are off; and the options there are. */
interface OptionsLeft {
  none: string[];
  hidden: string[];
  off: string[];
  has: string[];
}

/**
 * Chained on an element: nothing where it is no dropdown; the dropdown itself; and after it the
 * options named, where Playwright does not come to them by itself: it goes by the words as the page wrote
 * them, where a style may draw them in capitals, and takes the first of two of one name, where that one may
 * be off, or hidden by the page, which a person does not find in the list. A name that only the markup says
 * is none.
 */
const DROPDOWN = worldEngine(
  'pb-dropdown',
  `(() => {
  const styledLetters = ${styledLetters};
  const norm = ${norm};
  const all = (root, body) => {
    if (root.localName !== 'select') return [];
    const letters = getComputedStyle(root).textTransform;
    const drawn = letters !== 'none';
    // Playwright goes by an option's label as the page wrote it, its spacing aside.
    const label = (s) => s.replace(/\\s+/g, ' ').trim();
    const words = (o) => (drawn ? styledLetters(norm(o.text), letters) : norm(o.label));
    const isOff = (o) => o.disabled || (o.parentElement.localName === 'optgroup' && o.parentElement.disabled);
    const { choose, unseen } = JSON.parse(body);
    const out = (o) => getComputedStyle(o).display === 'none' || (o.parentElement !== root && out(o.parentElement));
    const there = [...root.options].filter((o) => unseen || !out(o));
    const none = [], off = [], found = [];
    let given = drawn || there.length < root.options.length;
    for (const want of choose) {
      const named = there.filter((o) => words(o) === norm(want));
      const o = named.find((x) => !isOff(x));
      given ||= !!o && (o !== named[0] || label(o.label) !== label(want));
      if (o) found.push(o);
      else (named.length ? off : none).push(want);
    }
    if (!none.length && !off.length) return given ? [root, ...found] : [root];
    const has = there.map(words).slice(0, 12);
    const hidden = none.filter((want) => [...root.options].some((o) => words(o) === norm(want)));
    const mark = ${JSON.stringify(NO_OPTION)};
    throw new Error(mark + JSON.stringify({ none, off, hidden, has }) + mark);
  };
  return { queryAll: all, query: (root, body) => all(root, body)[0] || null };
})()`,
);

const CANONICAL_KEYS = [
  'CapsLock',
  'NumLock',
  'ScrollLock',
  'Enter',
  'Escape',
  'Tab',
  'Backspace',
  'Delete',
  'Insert',
  'Home',
  'End',
  'PageUp',
  'PageDown',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Control',
  'Shift',
  'Alt',
  'Meta',
  'Space',
];

/** Key names in any letter case ("capslock", "f13") become the names the browser knows. */
export function browserKey(chord: string): string {
  return chord
    .split('+')
    .map((k) => {
      if (/^f\d{1,2}$/i.test(k)) return k.toUpperCase();
      return CANONICAL_KEYS.find((c) => c.toLowerCase() === k.toLowerCase()) ?? k;
    })
    .join('+');
}

/** F13 to F24: Playwright's keyboard has no such keys, so Chromium gets them through CDP. */
async function extraFunctionKey(page: Page, chord: string): Promise<void> {
  const parts = chord.split('+');
  const key = parts.pop()!;
  const n = Number(key.slice(1));
  const mods =
    (parts.includes('Alt') ? 1 : 0) |
    (parts.includes('Control') ? 2 : 0) |
    (parts.includes('Meta') ? 4 : 0) |
    (parts.includes('Shift') ? 8 : 0);
  const cdp = await kept(page, key);
  const base = { key, code: key, windowsVirtualKeyCode: 0x7c + n - 13, modifiers: mods };
  await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
}

/** The field each page was last pressed at for a text (`toType`), till the text is in it. */
const forText = new WeakMap<Page, PressedField>();

/** A press or a move was called off while it waited for its element: nothing was given. */
export class CalledOff extends Error {}

/** What Playwright's log says last of a call whose mouse did its part: no try after it. */
const DID = /performing \w+ action(?![\s\S]*retrying \w+ action)/;

/**
 * A call of Playwright's that gives the mouse to an element, and may be called off while it waits for that one to be
 * ready (`waits`), where Playwright can be told to (1.62 and later). Where the mouse did its part by then, it was
 * given: a press goes to the browser as one, all of it.
 */
export function orCalledOff(
  waits: MayWait | undefined,
  act: (o: { signal?: AbortSignal }) => Promise<void>,
): Promise<void> {
  if (!waits) return act({});
  return waits((signal) =>
    act({ signal }).catch((e: Error) => {
      if (!signal.aborted || e.name === 'TimeoutError') throw e;
      if (!DID.test(e.message)) throw new CalledOff(e.message);
    }),
  );
}

/** Whether a locator's field takes a text letter by letter, not a value of its own kind (a date, a colour). */
async function takesText(at: Locator): Promise<boolean> {
  if (!('locator' in at)) return false;
  const kinds = '|color|date|datetime-local|month|range|time|week|';
  return !(await at.locator(`xpath=self::input[contains("${kinds}", concat("|", @type, "|"))]`).count());
}

/** Chained on an element: itself where the focus is on it or in it. */
const FOCUSED = worldEngine(
  'pb-focused',
  `(() => {
  const all = (root) => (root.contains(root.getRootNode().activeElement) ? [root] : []);
  return { queryAll: all, query: (root) => all(root)[0] || null };
})()`,
);

/** The events a press is where no pointer gets to the element. */
const pressEvents = (g: Extract<Gesture, { pointer: 'press' }>): string[] =>
  g.button === 'right'
    ? ['contextmenu']
    : g.button === 'middle'
      ? ['auxclick']
      : g.count === 2
        ? ['click', 'click', 'dblclick']
        : ['click'];

/**
 * Give one gesture at an element (a locator, or a handle after a read in the page), or at the page
 * itself. `node` tells the element as DevTools knows it, for a field whose parts are read from outside. The
 * mouse's first part waits for the element in `waits`, which may call it off (`CalledOff`).
 */
export async function giveGesture(
  page: Page,
  el: ElementHandle | Locator | undefined,
  g: Gesture,
  timeout?: number,
  node?: () => Promise<OutsideNode | undefined>,
  waits?: MayWait,
): Promise<void> {
  const { away } = g;
  if (away === undefined) return giving(page, el, g, timeout, node, waits);
  await giving(page, el, g, timeout, node).catch((e: Error) => {
    throw e.name === 'TimeoutError' ? noPointer(away) : e;
  });
}

/** The refusal of what cannot be given to an element that is not where a person, or a pointer, gets to it. */
const outOfReach = (what: string, away: string): PbError =>
  new PbError('E_STATE', `${what} (${away}), in full mode either`, {
    possibleCause:
      'this may be because it shows only after something else is done: a step that does that first brings it there',
  });

/** The same of what only the mouse gives. */
export const noPointer = (away: string): PbError => outOfReach('no pointer gets to it', away);

async function giving(
  page: Page,
  el: ElementHandle | Locator | undefined,
  g: Gesture,
  timeout?: number,
  node?: () => Promise<OutsideNode | undefined>,
  waits?: MayWait,
): Promise<void> {
  // A handle and a locator take the same calls.
  const at = el as Locator | undefined;
  const untold = 'text' in g && g.untold;
  const signal = 'text' in g ? g.signal : undefined;
  // Where on the element the mouse goes: its middle, or the spot of it that shows.
  const mouse = { timeout, ...(g.on ? { position: g.on } : {}) };
  // An unknown key name is the caller's mistake (E_INPUT), as on the desktop, not an internal error.
  const press = async (raw: string) => {
    const key = browserKey(raw);
    const fn = /^F(1[3-9]|2[0-4])$/.exec(key.split('+').at(-1) ?? '');
    if (fn) return extraFunctionKey(page, key);
    return page.keyboard.press(key).catch((e: Error) => {
      if (/Unknown key/i.test(e.message))
        throw new PbError('E_INPUT', `unknown key "${key}"`, {
          possibleCause:
            'the key name may be misspelt (Enter, Tab, Escape, Backspace, Delete, ArrowDown, PageDown, F5, Control+A, or one character)',
        });
      throw e;
    });
  };
  /** Press a field that a text goes into. */
  const pressToType = async (press: () => Promise<void>): Promise<PressedField> => {
    forText.get(page)?.field?.free();
    forText.delete(page);
    const pressed = await pressForText(await node?.(), press);
    forText.set(page, pressed);
    return pressed;
  };
  // Long text goes in pieces, so a caller that has gone away stops it between them.
  const type = async (text: string, signal?: AbortSignal) => {
    if (untold && (await giveUntold(page, text, 'type', signal))) return;
    const chars = Array.from(text);
    for (let i = 0; i < chars.length; i += 256) {
      if (signal?.aborted) throw new PbError('E_STATE', 'the call was cancelled (the client went away)');
      await page.keyboard.type(chars.slice(i, i + 256).join(''));
    }
  };
  /** The focus put on the element; where no pointer gets there, it has to take it. */
  const focus = async (): Promise<void> => {
    await at!.focus();
    if (g.away === undefined) return;
    const frame = page.mainFrame();
    const there = await withEngines(frame, [FOCUSED], () => {
      const asked = `${engineIn(FOCUSED, frame)}=here`;
      return 'locator' in at!
        ? at.locator(asked).count()
        : (at as unknown as ElementHandle).$$(asked).then((all) => all.length);
    });
    if (!there) throw outOfReach('it cannot take the focus, so no key or text gets to it', g.away);
  };
  /** The mouse pressed on a field a text goes into, or, where no pointer gets there, the focus put on it. */
  const pressField = (press: () => Promise<void>) => pressToType(g.away === undefined ? press : focus);
  const choose = () => page.keyboard.press(process.platform === 'darwin' ? 'Meta+A' : 'Control+A');
  const empty = async () => {
    await choose();
    await page.keyboard.press('Backspace');
  };
  const keys: Keys = {
    type: (text, between) => (between ? giveUntold(page, text, 'type', signal, between) : type(text, signal)),
    choose,
    empty,
  };
  /** The text goes into the field that was pressed for it, its caret in place. */
  const typeThere = async (g: Extract<Gesture, { text: string }>, before?: string) => {
    const pressed = forText.get(page);
    if (!pressed) return type(g.text, g.signal);
    await typeReadBack(page, pressed, g.text, keys, { before, noted: g.noted });
    pressed.field?.free();
    forText.delete(page);
  };
  /** The text arrives at once, as one input event, where the caret is. */
  const insert = async (text: string) => {
    if (!untold || !(await giveUntold(page, text, 'paste'))) await page.keyboard.insertText(text);
  };
  const paste = async (text: string) => {
    if (!(await pasteText(page, text, 'text' in g ? g.filled : undefined))) await insert(text);
  };
  /** The same into the field that was pressed for it: one that takes nothing behind its unit gets it in front of that. */
  const pasteThere = async (text: string) => {
    const pressed = forText.get(page);
    const had = await heldNow(pressed?.field);
    const unit = had && !had.inPlace ? unitOf(inFront(had), text) : '';
    if (!pressed || !unit) return paste(text);
    let refused: unknown;
    await paste(text).catch((e) => void (refused = e));
    await pageTime(pressed.field, HANDS_PACE);
    if ((await heldNow(pressed.field))?.text === had!.text) {
      await toItsPlace(page, pressed, { unit, masked: true });
      return paste(text);
    }
    if (refused) throw refused;
  };
  // Holding a key down or letting it go, wherever the focus is.
  if ('keys' in g && g.hold) {
    const key = browserKey(g.keys);
    return g.hold === 'down' ? page.keyboard.down(key) : page.keyboard.up(key);
  }
  // The mouse's button where the mouse is.
  if (buttonGesture(g)) return g.pointer === 'down' ? page.mouse.down() : page.mouse.up();
  if ('pointer' in g && g.pointer === 'move' && g.by)
    throw new PbError(
      'E_INPUT',
      'moving the mouse by an offset needs where the mouse is; the page adapter keeps it',
    );
  if (!at) {
    if ('keys' in g) return press(g.keys);
    // The page itself scrolls with the wheel, as a person scrolls it.
    if ('scroll' in g) {
      const vp = page.viewportSize() ?? { width: 1280, height: 720 };
      await page.mouse.move(vp.width / 2, vp.height / 2);
      await page.mouse.wheel(g.scroll.dx, g.scroll.dy);
      return;
    }
    if ('text' in g && g.how === 'type') return g.pressed ? typeThere(g) : type(g.text, g.signal);
    if ('text' in g && g.how === 'paste') return g.pressed ? pasteThere(g.text) : paste(g.text);
    // Where the caret is, at once.
    if ('text' in g && g.how === 'set') return insert(g.text);
    // A point on the page, as a person's pointer goes there.
    if ('pointer' in g && g.at) {
      const [x, y] = g.at;
      await page.mouse.move(x, y, { steps: 4 });
      if (g.pointer === 'press')
        await page.mouse.click(x, y, { button: g.button ?? 'left', clickCount: g.count ?? 1 });
      return;
    }
    throw new PbError('E_INPUT', `a ${gestureKind(g)} needs an element, or a point on the page`);
  }
  if ('pointer' in g) {
    if (g.pointer === 'move') return orCalledOff(waits, (o) => at.hover({ ...mouse, ...o }));
    const modifiers = g.hold?.map(browserKey) as ('Alt' | 'Control' | 'Meta' | 'Shift')[] | undefined;
    const o = { button: g.button ?? 'left', ...mouse, ...(modifiers?.length ? { modifiers } : {}) } as const;
    const press = async (give: (o: { signal?: AbortSignal }) => Promise<void>) => {
      if (!modifiers?.length) return orCalledOff(waits, give);
      // Keys held round a press would stay down were it called off: it is waited for with none, and given then.
      if (waits) await orCalledOff(waits, (off) => at.click({ ...mouse, ...off, trial: true }));
      return give({});
    };
    if (g.toType) {
      await toItsPlace(page, await pressField(() => press((off) => at.click({ ...o, ...off }))));
      return;
    }
    if (g.away !== undefined) {
      if (!(await at.isEnabled({ timeout }))) throw new PbError('E_STATE', 'it is disabled');
      const held = (key: string) => !!modifiers?.includes(key as 'Alt');
      const keys = {
        altKey: held('Alt'),
        ctrlKey: held('Control'),
        metaKey: held('Meta'),
        shiftKey: held('Shift'),
      };
      // Playwright gives an event in the page's own world, which knows nothing of what holds the element.
      const one = 'locator' in at ? await at.elementHandle({ timeout }) : (at as unknown as ElementHandle);
      for (const type of pressEvents(g)) await one.dispatchEvent(type, keys);
      if ('locator' in at) await one.dispose();
      return;
    }
    return press((off) => (g.count === 2 ? at.dblclick({ ...o, ...off }) : at.click({ ...o, ...off })));
  }
  if ('focus' in g) return focus();
  if ('keys' in g) {
    await focus();
    return press(g.keys);
  }
  if ('text' in g) {
    // A date the page draws in parts takes its keys part by part, however it is given.
    if ((await at.getAttribute('role', { timeout })) === 'group') {
      const outer = await node?.();
      const digits = (d: string) => type(d, g.signal);
      if (outer) return typeInParts(page, at, undefined, g.text, outer, digits, timeout, g.noted);
    }
    if (g.how === 'set') {
      // Playwright fills no field that has no size or is not drawn: the text goes where the focus does.
      if (g.away !== undefined && (await takesText(at))) {
        await focus();
        await empty();
        return insert(g.text);
      }
      // What Playwright does for a field that takes text, in steps: the text goes in untold. A field
      // of another kind (a date, a colour) takes its value in one call, whose title is masked later.
      if (!untold || !(await takesText(at))) return at.fill(g.text, { timeout });
      await at.fill('', { timeout });
      await at.focus({ timeout });
      return insert(g.text);
    }
    const kind = await at.getAttribute('type', { timeout });
    if (inParts(kind)) {
      const outer = await node?.();
      // A browser with no DevTools does not tell the parts it draws.
      if (!outer) return at.fill(g.text, { timeout });
      const digits = (d: string) => type(d, g.signal);
      return typeInParts(page, at, kind, g.text, outer, digits, timeout, g.noted);
    }
    const pressed = await pressField(() => orCalledOff(waits, (o) => at.click({ ...mouse, ...o })));
    if (g.how === 'paste') return pasteThere(g.text);
    if (g.how === 'type') return type(g.text, g.signal);
    return typeThere(g, await emptied(pressed, keys));
  }
  if ('choose' in g) {
    // Asked in Playwright's isolated world, where an element found in the frame is held.
    const frame = page.mainFrame();
    const named = () => `${engineIn(DROPDOWN, frame)}=${JSON.stringify(g)}`;
    const asked = () =>
      withEngines(frame, [DROPDOWN], () =>
        'locator' in at
          ? at.locator(named()).count()
          : (at as ElementHandle).$$(named()).then((all) => all.length),
      );
    let count = 0;
    // An option that comes a moment later is waited for, as Playwright waits.
    for (const end = Date.now() + (timeout ?? 5000); ; await page.waitForTimeout(100)) {
      const left = await asked().then(
        (n) => void (count = n),
        (e: Error) => new RegExp(`${NO_OPTION}(.*?)${NO_OPTION}`).exec(e.message)?.[1],
      );
      if (!left) break;
      if (Date.now() < end) continue;
      const { none, off, hidden, has } = JSON.parse(left) as OptionsLeft;
      const said = (names: string[], by: string) => names.map((n) => JSON.stringify(n)).join(by);
      if (!none.length)
        throw new PbError('E_STATE', `the option ${said(off, ' and ')} of the list is disabled`, {
          possibleCause:
            'this may be because the page lets it be chosen only after something else is done (another field filled first)',
        });
      throw new PbError('E_NOT_FOUND', `the list has no option ${said(none, ' and ')}`, {
        candidates: has,
        possibleCause: hidden.length
          ? `this may be because the page hides ${said(hidden, ' and ')}, so no person finds it in the list (it shows ${said(has, ', ') || 'none'})`
          : `this may be because the option is named in another way (it has ${said(has, ', ') || 'none'})`,
      });
    }
    if (!count)
      throw new PbError(
        'E_INPUT',
        'a list the page draws itself has no options of the browser to choose from',
        {
          possibleCause:
            'this may be because it is opened by a press, and each option is an element of the page (the step `select` does both)',
        },
      );
    const options =
      count === 1
        ? []
        : ((await ('locator' in at
            ? at.locator(named()).elementHandles()
            : (at as ElementHandle).$$(named()))) as ElementHandle[]);
    await at.selectOption(count === 1 ? g.choose.map((label) => ({ label })) : options.slice(1), { timeout });
    return;
  }
  if ('scroll' in g) {
    await at.hover(mouse);
    await page.mouse.wheel(g.scroll.dx, g.scroll.dy);
    return;
  }
  return at.setInputFiles(g.files, { timeout });
}
