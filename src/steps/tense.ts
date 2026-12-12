// Tense on checks (Dan, voice, 2026-12-04 12:53 to 13:06, locked), as one option beside negation:
//   present  is visible, is "x"                     (now, as before)
//   past     was visible, was "x"                   (at some moment since the last block; it may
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
import { randomBytes } from 'node:crypto';
import type { ElementHandle, Page } from '@playwright/test';
import type { Description } from '../describe/index.ts';
import { isSecretField } from '../driver/index.ts';
import { maskText } from '../template/index.ts';

export type Tense = 'past' | 'new';

export interface ChangeEntry {
  t: number;
  kind: 'appear' | 'change' | 'hide';
  text: string;
  name: string;
  role: string;
  value?: string;
}

/**
 * Runs in the page: keep a capped log of what appeared, changed or went away.
 *
 * Kept private (R12-1, R13-2): the log lives in this closure, not on the page's window. The one
 * way in is a reader under a random name of this process's (nothing a page can guess, take first
 * or wrap: it cannot be redefined), which hands the log over only with this process's token, as
 * text made with the JSON builtin captured when this script first ran (before any page script).
 * Values of secret fields (the one rule PlayBlocks uses everywhere: passwords, card numbers,
 * one-time codes ...) are never kept: their entries say "[redacted]"; so are those of a field
 * PlayBlocks typed a known secret into (it says so through the reader), the past ones included.
 */
export function changeRecorder(o: { key: string; token: string }, isSecret: (el: Element) => boolean): void {
  // Labels found from the labels' side: Chromium's element.labels walks the whole document the
  // first time it is read for each element, 20 s for 20,000 buttons (Grok's Casita retest, 2026-12-06).
  const labelsOf = (e: Element): HTMLLabelElement[] => {
    const r = e.getRootNode() as Document | ShadowRoot;
    const all =
      'getElementsByTagName' in r
        ? (r as Document).getElementsByTagName('label')
        : r.querySelectorAll('label');
    const out: HTMLLabelElement[] = [];
    for (const l of Array.from(all))
      if ((l as HTMLLabelElement).control === e) out.push(l as HTMLLabelElement);
    return out;
  };
  const w = window as unknown as Record<string, unknown>;
  // The builtins this relies on, taken while they are the page's own: this runs before the page's
  // scripts (an init script added earlier, or an extension, could still run first: R14-2).
  const define = Object.defineProperty;
  const stringify = JSON.stringify;
  if (Object.hasOwn(w, o.key)) return;
  const log: ChangeEntry[] = [];
  const elOf = new WeakMap<ChangeEntry, Element>();
  const secretEls = new WeakSet<Element>();
  define(w, o.key, {
    value: (t: string, mark?: Element) => {
      if (t !== o.token) return '[]';
      if (mark) {
        secretEls.add(mark);
        for (const e of log) if (elOf.get(e) === mark && e.value !== undefined) e.value = '[redacted]';
        return '[]';
      }
      return stringify(log);
    },
    writable: false,
    configurable: false,
    enumerable: false,
  });
  const shown = new WeakMap<Element, string>();
  let lastEl: Element | undefined;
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
    const raw =
      'value' in el && typeof (el as HTMLInputElement).value === 'string'
        ? (el as HTMLInputElement).value
        : undefined;
    const value = raw !== undefined && raw !== '' && (secretEls.has(el) || isSecret(el)) ? '[redacted]' : raw;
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
          .map(
            (id) =>
              ((el.getRootNode() as Document).getElementById?.(id) ?? document.getElementById(id))
                ?.textContent ?? '',
          )
          .join(' ')
          .trim() ||
        labelsOf(el)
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
    const add = (x: ChangeEntry) => {
      elOf.set(x, el);
      log[log.length] = x;
    };
    if (now && was === undefined) add({ ...entry, kind: 'appear' });
    else if (now && was !== sig) {
      // Typing changes a field once per key: typing on into the same field within a second is one
      // entry (the latest), so a typed word is not twenty entries and the cap lasts (R12-1). A
      // value that does not carry on from the last one (cleared, replaced) is its own entry.
      const last = log[log.length - 1];
      const typingOn =
        last?.kind === 'change' &&
        lastEl === el &&
        entry.t - last.t < 1000 &&
        last.value !== undefined &&
        entry.value !== undefined &&
        entry.value !== '[redacted]' &&
        entry.value.startsWith(last.value) &&
        entry.text === last.text;
      if (typingOn) {
        const x: ChangeEntry = { ...entry, kind: 'change' };
        elOf.set(x, el);
        log[log.length - 1] = x;
      } else add({ ...entry, kind: 'change' });
    } else if (!now && was !== undefined) add({ ...entry, kind: 'hide' });
    if (now) shown.set(el, sig);
    else shown.delete(el);
    lastEl = el;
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
// This process's key and token for the change log's reader (R12-1).
const LOG = {
  key: `playblocks.changes.${randomBytes(6).toString('hex')}`,
  token: randomBytes(16).toString('hex'),
};
const script = () => `(${changeRecorder.toString()})(${JSON.stringify(LOG)}, ${isSecretField.toString()})`;

/** Keep the change log on a page (from its next document on, and on the one it shows now). */
export async function recordChanges(page: Page | undefined): Promise<void> {
  if (!page || installed.has(page) || typeof page.addInitScript !== 'function') return;
  installed.add(page);
  await page.addInitScript({ content: script() }).catch(() => undefined);
  await page.evaluate(script()).catch(() => undefined);
}

/** The page's change log since a moment. */
export async function changesSince(page: Page, since: number): Promise<ChangeEntry[]> {
  const text = await page
    .evaluate(
      ([key, token]) => {
        const read = (window as unknown as Record<string, ((t: string) => string) | undefined>)[key];
        return typeof read === 'function' ? read(token) : '[]';
      },
      [LOG.key, LOG.token] as const,
    )
    .catch(() => '[]');
  let all: ChangeEntry[] = [];
  try {
    all = JSON.parse(String(text)) as ChangeEntry[];
  } catch {}
  // A known secret is masked on this side too, wherever it shows (an element's text, say).
  return all
    .filter((e) => e.t >= since)
    .map((e) => ({
      ...e,
      text: maskText(e.text),
      name: maskText(e.name),
      ...(e.value !== undefined ? { value: maskText(e.value) } : {}),
    }));
}

/**
 * PlayBlocks typed a known secret into this field (R13-2): the change log treats it as a secret
 * field from now on, and redacts what it already kept of it.
 */
export async function markSecretField(page: Page | undefined, el: ElementHandle | null): Promise<void> {
  if (!page || !el) return;
  await page
    .evaluate(
      ([key, token, e]) => {
        const read = (window as unknown as Record<string, ((t: string, m?: Element) => string) | undefined>)[
          key
        ];
        if (typeof read === 'function') read(token, e as Element);
      },
      [LOG.key, LOG.token, el] as const,
    )
    .catch(() => undefined);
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
