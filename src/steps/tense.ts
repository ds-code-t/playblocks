// Tense on checks (Dan, voice, 2026-12-04 12:53 to 13:06, locked), as one option beside negation:
//   present  is visible, has value "x"              (now, as before)
//   past     was visible, had value "x"             (at some moment since the last block; it may
//                                                    still be so now)
//   new      has appeared, has become "x"           (not so when the last block started, so at some
//                                                    moment after: a second "Saved" toast, not the
//                                                    old one still fading)
// Negation combines with every tense: was not visible (at no moment since the last block), has not
// appeared. The time window is a third option: "since the last block" by default; "in the last 5
// seconds" reaches as far back as the change log keeps.
//
// The change log: every page PlayBlocks watches keeps a small log of elements that appeared,
// changed or went away (a MutationObserver, capped), so a check can ask about the past, even about a
// toast that showed for a moment between two steps.
import type { Page } from '@playwright/test';
import type { Description } from '../describe/index.ts';

export type Tense = 'past' | 'new';

export interface ChangeEntry {
  t: number;
  kind: 'appear' | 'change' | 'hide';
  text: string;
  name: string;
  role: string;
  value?: string;
}

/** Runs in the page: keep a capped log of what appeared, changed or went away. */
export function changeRecorder(): void {
  const w = window as unknown as { __pbChanges?: ChangeEntry[]; __pbChangeObs?: MutationObserver };
  if (w.__pbChangeObs) return;
  const log: ChangeEntry[] = (w.__pbChanges = []);
  const shown = new WeakMap<Element, string>();
  const ROLE: Record<string, string> = {
    BUTTON: 'button',
    A: 'link',
    INPUT: 'textbox',
    TEXTAREA: 'textbox',
    SELECT: 'combobox',
    H1: 'heading',
    H2: 'heading',
    H3: 'heading',
    H4: 'heading',
    IMG: 'img',
    DIALOG: 'dialog',
  };
  const visible = (el: Element) =>
    (el as Element & { checkVisibility?: (o?: object) => boolean }).checkVisibility?.({
      visibilityProperty: true,
      opacityProperty: true,
    }) ?? !!(el as HTMLElement).offsetParent;
  const note = (el: Element) => {
    if (!(el instanceof HTMLElement) || el.id === 'pb-layer') return;
    // textContent, not innerText: no layout is forced for the log.
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const value =
      'value' in el && typeof (el as HTMLInputElement).value === 'string'
        ? (el as HTMLInputElement).value
        : undefined;
    const sig = `${text}|${value ?? ''}`;
    const was = shown.get(el);
    const now = visible(el);
    const entry = {
      t: Date.now(),
      text,
      name:
        el.getAttribute('aria-label') ||
        (el.getAttribute('aria-labelledby') || '')
          .split(/\s+/)
          .map((id) => document.getElementById(id)?.textContent ?? '')
          .join(' ')
          .trim() ||
        [...((el as HTMLInputElement).labels ?? [])]
          .map((l) => l.innerText)
          .join(' ')
          .trim() ||
        el.getAttribute('placeholder') ||
        el.getAttribute('title') ||
        el.getAttribute('alt') ||
        '',
      role: el.getAttribute('role') ?? ROLE[el.tagName] ?? 'generic',
      ...(value !== undefined ? { value } : {}),
    };
    if (now && was === undefined) log.push({ ...entry, kind: 'appear' });
    else if (now && was !== sig) log.push({ ...entry, kind: 'change' });
    else if (!now && was !== undefined) log.push({ ...entry, kind: 'hide' });
    if (now) shown.set(el, sig);
    else shown.delete(el);
    if (log.length > 2000) log.splice(0, log.length - 2000);
  };
  const sweep = (root: Element) => {
    note(root);
    const all = root.querySelectorAll('*');
    for (let i = 0; i < all.length && i < 100; i++) note(all[i]);
  };
  let pending = new Set<Element>();
  let queued = false;
  const flush = () => {
    queued = false;
    // At most 200 changed elements per batch: the log stays cheap on big pages.
    const els = [...pending].slice(0, 200);
    pending = new Set();
    for (const el of els) {
      sweep(el);
      // An element's text changed: its ancestors' text did too (a Text element around it).
      for (let p = el.parentElement, n = 0; p && n < 3; p = p.parentElement, n++) note(p);
    }
  };
  const obs = new MutationObserver((ms) => {
    for (const m of ms) {
      const el = m.target.nodeType === 1 ? (m.target as Element) : m.target.parentElement;
      if (el) pending.add(el);
      for (const n of m.addedNodes) if (n.nodeType === 1) pending.add(n as Element);
    }
    if (!queued) {
      queued = true;
      queueMicrotask(flush);
    }
  });
  w.__pbChangeObs = obs;
  const start = () => {
    if (!document.documentElement) return;
    obs.observe(document.documentElement, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['style', 'class', 'hidden', 'open', 'aria-hidden', 'value', 'disabled'],
    });
    if (document.body) sweep(document.body);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  document.addEventListener(
    'input',
    (e) => {
      if (e.target instanceof Element) pending.add(e.target);
      if (!queued) {
        queued = true;
        queueMicrotask(flush);
      }
    },
    true,
  );
}

const installed = new WeakSet<Page>();

/** Keep the change log on a page (from its next document on, and on the one it shows now). */
export async function recordChanges(page: Page | undefined): Promise<void> {
  if (!page || installed.has(page) || typeof page.addInitScript !== 'function') return;
  installed.add(page);
  await page.addInitScript(changeRecorder).catch(() => undefined);
  await page.evaluate(changeRecorder).catch(() => undefined);
}

/** The page's change log since a moment. */
export async function changesSince(page: Page, since: number): Promise<ChangeEntry[]> {
  const all = await page
    .evaluate(() => (window as unknown as { __pbChanges?: ChangeEntry[] }).__pbChanges ?? [])
    .catch(() => [] as ChangeEntry[]);
  return all.filter((e) => e.t >= since);
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();

/** Whether a log entry is the element a description names (its text or name, and its kind). */
export function entryMatches(e: ChangeEntry, d: Description, roles?: string[]): boolean {
  if (roles?.length && !roles.includes(e.role) && !(roles.includes('textbox') && e.value !== undefined))
    return false;
  if (d.text === undefined) return true;
  const want = d.mode === 'ignore-case' ? norm(d.text).toLowerCase() : norm(d.text);
  const has = [e.name, e.text].map((x) => (d.mode === 'ignore-case' ? norm(x).toLowerCase() : norm(x)));
  if (d.match === 'starts') return has.some((x) => x.startsWith(want));
  if (d.match === 'ends') return has.some((x) => x.endsWith(want));
  return d.exact ? has.some((x) => x === want) : has.some((x) => x.includes(want));
}

/**
 * Block starts per test: the time window "since the last block" begins when the step before the
 * current one started (or the current one, when it is the first).
 */
const starts = new WeakMap<object, number[]>();

export function noteBlockStart(test: object | undefined): void {
  if (!test) return;
  const l = starts.get(test) ?? [];
  l.push(Date.now());
  if (l.length > 50) l.splice(0, l.length - 50);
  starts.set(test, l);
}

export function lastBlockStart(test: object | undefined): number {
  const l = (test && starts.get(test)) || [];
  return l.at(-2) ?? l.at(-1) ?? Date.now();
}

/** "in the last 5 seconds" -> ms. */
export function windowMs(n: number, unit: string): number {
  const u = unit.toLowerCase();
  return (
    n *
    (u.startsWith('ms') || u.startsWith('milli')
      ? 1
      : u.startsWith('min')
        ? 60_000
        : u.startsWith('h')
          ? 3_600_000
          : 1000)
  );
}
