// The caret of a field a text goes into: whether it stands where the text goes on, asked in Playwright's
// isolated world, and whether a script of the page may still move it, read from outside.
import { blanksIn } from '../driver/index.ts';
import type { OutsideNode } from './dateparts.ts';
import { type WorldEngine, worldEngine } from './engines.ts';

/**
 * Chained on a field: the field, where the key named brings its caret on to where its text goes on: the next
 * blank of a mask that shows its blanks (an arrow, where they are a mask's for sure), else the end. No key
 * (`-`) is named where it stands there, and where that cannot be told.
 */
const CARET = worldEngine(
  'pb-caret',
  `(() => {
  const blanksIn = ${blanksIn};
  const key = ({ value, selectionStart: start, selectionEnd: end }) => {
    if (typeof value !== 'string' || typeof start !== 'number') return '-';
    const blanks = blanksIn(value);
    if (!blanks) return start === value.length ? '-' : 'End';
    const { from, to, sure } = blanks;
    if (to < from || (start === end && start >= from && start <= to)) return '-';
    return !sure ? 'End' : end > to ? 'ArrowLeft' : 'ArrowRight';
  };
  const all = (field, name) => (key(field) === name ? [field] : []);
  return { queryAll: all, query: (root, body) => all(root, body)[0] || null };
})()`,
);

/** The key that brings a field's caret on to where its text goes on; undefined where it stands there. `ask` counts what an engine gives of the field. */
export async function caretKey(
  ask: (engine: WorldEngine, body: string) => Promise<number>,
): Promise<string | undefined> {
  for (const key of ['-', 'ArrowRight', 'ArrowLeft', 'End'])
    if (await ask(CARET, key).catch(() => 0)) return key === '-' ? undefined : key;
  return undefined;
}

/** What a press on a field tells its scripts, and what a key there does. */
const OF_PRESS = /^(focus(in)?|click|(mouse|pointer)(down|up))$/;
const OF_KEYS = /^((before)?input|key(down|press|up))$/;
/** The name DevTools keeps what is asked here under, let go at once. */
const ASKED = 'pb-hears';

/** What scripts of the page listen for on a field itself: a press on it, and its keys. */
export async function heardOn({
  cdp,
  backendNodeId,
}: OutsideNode): Promise<{ press: boolean; keys: boolean }> {
  try {
    const { object } = await cdp.send('DOM.resolveNode', { backendNodeId, objectGroup: ASKED });
    const { listeners } = await cdp.send('DOMDebugger.getEventListeners', { objectId: object.objectId! });
    cdp.send('Runtime.releaseObjectGroup', { objectGroup: ASKED }).catch(() => {});
    const hears = (what: RegExp) => listeners.some((l) => what.test(l.type));
    return { press: hears(OF_PRESS), keys: hears(OF_KEYS) };
  } catch {
    // Gone: the press says so.
    return { press: false, keys: false };
  }
}
