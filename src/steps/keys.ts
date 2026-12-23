// The key expression language (pickleball's keyboard DSL as the idea): a space means
// one after another, "+" means together, and KEY[ ... ] holds a key (or a chord) down while the
// keys inside run. Holds nest: "Control+Shift[A B Alt[C]]". A single character is that key; a
// longer word must be a key name (Enter, Tab, Escape, ArrowDown, F5, ...), any case.
import { PbError } from '../registry/index.ts';

type KeyOp = { press: string } | { down: string } | { up: string };

const NAMES: Record<string, string> = {
  enter: 'Enter',
  return: 'Enter',
  tab: 'Tab',
  esc: 'Escape',
  escape: 'Escape',
  space: ' ',
  spacebar: ' ',
  backspace: 'Backspace',
  back_space: 'Backspace',
  delete: 'Delete',
  del: 'Delete',
  insert: 'Insert',
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
  arrowup: 'ArrowUp',
  arrowdown: 'ArrowDown',
  arrowleft: 'ArrowLeft',
  arrowright: 'ArrowRight',
  arrow_up: 'ArrowUp',
  arrow_down: 'ArrowDown',
  arrow_left: 'ArrowLeft',
  arrow_right: 'ArrowRight',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown',
  page_up: 'PageUp',
  page_down: 'PageDown',
  ctrl: 'Control',
  control: 'Control',
  shift: 'Shift',
  alt: 'Alt',
  option: 'Alt',
  meta: 'Meta',
  cmd: 'Meta',
  command: 'Meta',
  win: 'Meta',
  controlormeta: 'ControlOrMeta',
  capslock: 'CapsLock',
  contextmenu: 'ContextMenu',
};

const KEY_NAMES = [...new Set(Object.values(NAMES))].filter((k) => k !== ' ').concat(['Space', 'F1-F24']);

/** One key by its one name (as Playwright and a page's key event say it), or an error naming the known keys. */
export function keyOf(word: string): string {
  if ([...word].length === 1) return word;
  const n = NAMES[word.toLowerCase()];
  if (n) return n;
  if (/^f([1-9]|1\d|2[0-4])$/i.test(word)) return word.toUpperCase();
  if (/^(Digit\d|Key[A-Z]|Numpad\w+)$/.test(word)) return word;
  throw new PbError('E_INPUT', `unknown key "${word}"`, {
    possibleCause:
      'this may be because it is neither one character nor a key name (Enter, Tab, Escape, Backspace, Delete, Space, ArrowDown, Home, End, PageUp, F5, Control, Shift, Alt, Meta)',
    candidates: KEY_NAMES,
  });
}

/** "Control+A Backspace" or "Control[A B]" -> the presses, downs and ups in order. */
export function parseKeys(expr: string): KeyOp[] {
  const src = expr.trim();
  if (!expr)
    throw new PbError('E_INPUT', 'there is no key to press: the value is empty', {
      possibleCause:
        'this may be because the value it reads is an empty text; the space bar is pressed by its name (press "Space") or as one space',
    });
  if (!src) return [{ press: ' ' }];
  let i = 0;
  const seq = (close: boolean): KeyOp[] => {
    const out: KeyOp[] = [];
    for (;;) {
      while (i < src.length && /\s/.test(src[i])) i++;
      if (i >= src.length) {
        if (close)
          throw new PbError('E_INPUT', `"${expr}": a "[" is not closed`, {
            possibleCause:
              'this may be because a "[" holds keys pressed together and closes with "]" (Control[A B])',
          });
        return out;
      }
      if (src[i] === ']') {
        if (!close) throw new PbError('E_INPUT', `"${expr}": a "]" has no "[" before it`);
        i++;
        return out;
      }
      // A chord: one or more keys joined by "+". "+" alone (or at the end) is the plus key.
      let chord = '';
      while (i < src.length && !/[\s[\]]/.test(src[i])) chord += src[i++];
      if (!chord)
        throw new PbError('E_INPUT', `"${expr}": a "[" needs a key before it`, {
          possibleCause:
            'this may be because the keys in brackets are held with the key before them (Shift[A B])',
        });
      const keys =
        chord === '+'
          ? ['+']
          : chord
              .split(/\+(?!$)/)
              .map((k) => (k === '' ? '+' : k))
              .map(keyOf);
      if (src[i] === '[') {
        i++;
        const inner = seq(true);
        for (const k of keys) out.push({ down: k });
        out.push(...inner);
        for (const k of [...keys].reverse()) out.push({ up: k });
      } else out.push({ press: keys.join('+') });
    }
  };
  return seq(false);
}
