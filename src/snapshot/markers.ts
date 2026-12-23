/**
 * Error, warning and info markers attached to an element.
 * A marker is linked to the element (aria-errormessage, aria-describedby) or placed next to it
 * (its siblings and its field's container, up to two levels up), and is visible. An element type
 * named Error, Warning or Info sets how a marker looks; these are the defaults.
 */
import { frameCss } from './framecss.ts';
import { byIdFrom } from './ids.ts';
import { pageOrder } from './order.ts';
import type { Snapshot } from './snapshot.ts';
import type { SNode } from './model.ts';

type MarkerKind = 'error' | 'warning' | 'info';

const MARKER_CSS: Record<MarkerKind, string> = {
  error:
    '[role="alert"], .error, .errors, .invalid-feedback, .field-error, .error-message, [class*="error" i], [class*="invalid" i]',
  warning: '[class*="warning" i], [class*="warn" i]',
  info: '[class*="info" i], .help, .hint, .help-text, [class*="hint" i], [role="status"]',
};

/** The element type that overrides a marker kind's look. */
export const MARKER_TYPE: Record<MarkerKind, string> = { error: 'Error', warning: 'Warning', info: 'Info' };

const CONTROLS =
  'input:not([type=hidden]), select, textarea, [role="textbox"], [role="combobox"], [role="checkbox"], [role="radio"], [contenteditable="true"]';

/** The markers of one kind attached to a node, from a snapshot (desktop apps and stored pages). */
export function markersIn(
  snap: Snapshot,
  n: SNode,
  kind: MarkerKind,
  look = MARKER_CSS[kind],
): { words: string[]; invalid: boolean } {
  const el = n.el;
  const css = frameCss(look);
  const shown = (m: Element) => {
    const x = snap.byEl.get(m);
    return !x || x.level === 'visible';
  };
  const words = (m: Element) => (snap.byEl.get(m)?.text || m.textContent || '').trim();
  const looks = (m: Element) => {
    try {
      return m.matches(css) || !!m.querySelector(css);
    } catch {
      return false;
    }
  };
  const found = new Set<Element>();
  const errIds = kind === 'error' ? (el.getAttribute('aria-errormessage') ?? '').split(/\s+/) : [];
  const ids = [...errIds, ...(el.getAttribute('aria-describedby') ?? '').split(/\s+/)].filter(Boolean);
  for (const id of ids) {
    const m = byIdFrom(el, id);
    if (m && shown(m) && words(m) && (errIds.includes(id) || looks(m))) found.add(m);
  }
  let box: Element | null = el.parentElement;
  for (let k = 0; box && !found.size && k < 2; k++, box = box.parentElement) {
    let all: Element[] = [];
    try {
      all = Array.from(box.querySelectorAll(css));
    } catch {
      break;
    }
    const ctrls = Array.from(box.querySelectorAll(CONTROLS));
    for (const m of all) {
      if (m === el || m.contains(el) || el.contains(m)) continue;
      if (!ownedBy(m, el, ctrls)) continue;
      if (shown(m) && words(m)) found.add(m);
    }
  }
  const out = [...found].filter((m) => ![...found].some((o) => o !== m && o.contains(m)));
  return {
    words: out.map(words),
    invalid: kind === 'error' && (n.states.includes('invalid') || el.getAttribute('aria-invalid') === 'true'),
  };
}

/** A marker belongs to the control nearest before it (or, with none before, the one after). */
function ownedBy(m: Element, el: Element, ctrls: Element[]): boolean {
  const before = ctrls.filter((c) => pageOrder(c, m) < 0);
  const near = before.length ? before[before.length - 1] : ctrls.find((c) => pageOrder(m, c) < 0);
  return !near || near === el || el.contains(near) || near.contains(el);
}
