// The per-field policy table (composite rebuild C3; Dan, 2026-12-05, locked): the one place that
// says which source wins for each field when sources disagree. A missing value is filled silently;
// two different values are a conflict, kept with every source's value (alternatives) so a stored
// snapshot can be resolved again later. Sources derived from each other never conflict with or
// confirm each other (sources.ts, `independent`).
import { independent } from './sources.ts';

export type Field = 'role' | 'name' | 'text' | 'value' | 'box' | 'states';

/**
 * choose: the first source in `order` that has a value wins.
 * coalesce: as choose, for fields where a source often has nothing (names).
 * longest: the longest text wins (a source that cut it loses to one that did not).
 * escalate: as choose, and a disagreement also asks for a deeper source (pixels, OCR).
 */
export type Rule = 'choose' | 'coalesce' | 'longest' | 'escalate';

export interface FieldPolicy {
  rule: Rule;
  /** Source precedence, strongest first. Sources not listed come after, in the order given. */
  order: string[];
}

const TREE = ['dom', 'devtools-closed', 'domsnapshot', 'uia', 'ax-mac', 'atspi'];

export const POLICY: Record<Field, FieldPolicy> = {
  // An author's override first; then the structure; a role refined from the window class beats a
  // generic one (that refinement runs as a classifier before the merge); pixels and OCR last.
  role: {
    rule: 'choose',
    order: ['override', ...TREE, 'msaa', 'uia-class', 'ax-browser', 'ax-cdp', 'canvas-text', 'pixels', 'ocr'],
  },
  name: { rule: 'escalate', order: ['override', ...TREE, 'ax-browser', 'ax-cdp', 'canvas-text', 'ocr'] },
  text: { rule: 'longest', order: ['override', ...TREE, 'canvas-text', 'ocr'] },
  value: { rule: 'choose', order: ['override', ...TREE, 'ax-browser', 'ax-cdp', 'ocr'] },
  box: { rule: 'choose', order: ['override', ...TREE, 'canvas-text', 'pixels', 'ocr'] },
  states: { rule: 'coalesce', order: ['override', ...TREE, 'ax-browser', 'ax-cdp'] },
};

export interface Candidate<T = unknown> {
  source: string;
  value: T | undefined;
}

export interface Resolved<T = unknown> {
  value: T | undefined;
  from?: string;
  /** Every source's value, kept when sources disagree. */
  alternatives?: Candidate<T>[];
  conflict: boolean;
  /** The rule asks for a deeper look (pixels, OCR) because sources disagree. */
  escalate?: boolean;
}

const empty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

/** Values that count as the same: equal JSON, or text equal after spaces and case. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'string' && typeof b === 'string')
    return a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
  if (Array.isArray(a) && Array.isArray(b))
    return [...a].sort().join('\u0000') === [...b].sort().join('\u0000');
  return JSON.stringify(a) === JSON.stringify(b);
}

function rank(policy: FieldPolicy, source: string, i: number): number {
  const k = policy.order.indexOf(source);
  return k < 0 ? policy.order.length + i : k;
}

export function resolve<T>(field: Field, candidates: Candidate<T>[], policy = POLICY[field]): Resolved<T> {
  const have = candidates
    .map((c, i) => ({ c, r: rank(policy, c.source, i) }))
    .filter((x) => !empty(x.c.value))
    .sort((a, b) => a.r - b.r)
    .map((x) => x.c);
  if (!have.length) return { value: undefined, conflict: false };
  let win = have[0];
  if (policy.rule === 'longest')
    win = have.reduce((a, b) => (String(b.value).length > String(a.value).length ? b : a), have[0]);
  // Only independent sources can disagree; a derived copy that differs is its own bug, not evidence.
  const conflict = have.some(
    (c) => c !== win && independent(c.source, win.source) && !sameValue(c.value, win.value),
  );
  // Text that one source cut and another kept whole is not a conflict for "longest".
  const cutOnly =
    policy.rule === 'longest' &&
    have.every((c) =>
      String(win.value)
        .replace(/\s+/g, ' ')
        .startsWith(String(c.value).replace(/\s+/g, ' ').replace(/…$/, '')),
    );
  // An author's override is a decision, not a disagreement: kept with what it replaced, not suspect.
  const real = conflict && !cutOnly && win.source !== 'override';
  if (conflict && win.source === 'override')
    return { value: win.value, from: win.source, conflict: false, alternatives: have };
  return {
    value: win.value,
    from: win.source,
    conflict: real,
    ...(real ? { alternatives: have } : {}),
    ...(real && policy.rule === 'escalate' ? { escalate: true } : {}),
  };
}
