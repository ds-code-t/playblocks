// A text given to a page without Playwright telling it. Playwright's own reports title each of its
// calls, a typed text included (`Type "…"`), and a masked value may stand in no title. So its keys are
// given through DevTools, on PlayBlocks' own session: the same events, in the same order, that
// Playwright's keyboard gives. A browser without DevTools has only Playwright's keyboard.
import type { Page } from '@playwright/test';
import { PbError } from '../registry/index.ts';
import { outside } from './session.ts';

/** The keys of a US keyboard that write something else with Shift held, by their code: `[key code, plain, shifted]`. */
const SIGNS: Record<string, [number, string, string]> = {
  Backquote: [192, '`', '~'],
  Digit1: [49, '1', '!'],
  Digit2: [50, '2', '@'],
  Digit3: [51, '3', '#'],
  Digit4: [52, '4', '$'],
  Digit5: [53, '5', '%'],
  Digit6: [54, '6', '^'],
  Digit7: [55, '7', '&'],
  Digit8: [56, '8', '*'],
  Digit9: [57, '9', '('],
  Digit0: [48, '0', ')'],
  Minus: [189, '-', '_'],
  Equal: [187, '=', '+'],
  Backslash: [220, '\\', '|'],
  BracketLeft: [219, '[', '{'],
  BracketRight: [221, ']', '}'],
  Semicolon: [186, ';', ':'],
  Quote: [222, "'", '"'],
  Comma: [188, ',', '<'],
  Period: [190, '.', '>'],
  Slash: [191, '/', '?'],
  Space: [32, ' ', ' '],
};

interface Key {
  key: string;
  code: string;
  windowsVirtualKeyCode: number;
  text: string;
}

/** The key that writes a letter; nothing where the keyboard has none (it goes in as text alone). */
function keyOf(c: string): Key | undefined {
  if (/^[a-z]$/i.test(c)) {
    const up = c.toUpperCase();
    return { key: c, code: `Key${up}`, windowsVirtualKeyCode: up.charCodeAt(0), text: c };
  }
  if (c === '\n' || c === '\r') return { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' };
  for (const [code, [n, plain, shifted]] of Object.entries(SIGNS))
    if (c === plain || c === shifted) return { key: c, code, windowsVirtualKeyCode: n, text: c };
  return undefined;
}

/**
 * Give a text to what has the focus, key by key (`type`, with what is waited for `between` them) or at once (`paste`),
 * told in no title. False where the browser has no DevTools: nothing was given.
 */
export async function giveUntold(
  page: Page,
  text: string,
  how: 'type' | 'paste',
  signal?: AbortSignal,
  between?: () => Promise<void>,
): Promise<boolean> {
  const cdp = await outside(page);
  if (!cdp) return false;
  if (how === 'paste') {
    await cdp.send('Input.insertText', { text });
    return true;
  }
  for (const c of text) {
    if (signal?.aborted) throw new PbError('E_STATE', 'the call was cancelled (the client went away)');
    const key = keyOf(c);
    if (!key) await cdp.send('Input.insertText', { text: c });
    else {
      const { text: writes, ...at } = key;
      await cdp.send('Input.dispatchKeyEvent', {
        type: 'keyDown',
        ...at,
        text: writes,
        unmodifiedText: writes,
      });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...at });
    }
    await between?.();
  }
  return true;
}
