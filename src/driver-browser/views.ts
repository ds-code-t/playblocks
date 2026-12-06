// Views of the complete copy (Dan, voice, 2026-12-06 01:47, call 14, locked: build now).
//
// - Other sizes: the copy opened at other window sizes, and one element's level at each ("off the
//   page at 390x844, visible at 1280x800"). Run on request or after a failure, never on normal steps.
// - One component: the copy with one element alone (its page's styles kept), to look at it or test
//   it by itself.
//
// Both work on the copy only: the live page is never touched (principle 19). The copy has no
// scripts, so what a script would do at another size (a menu that collapses into a button) shows
// only when the page's own styles do it.
import type { Browser, Page } from '@playwright/test';
import { query, Snapshot } from '../snapshot/index.ts';
import { openCopy } from './copy.ts';
import { BrowserDriver } from './driver.ts';

export interface SizeView {
  size: string;
  /** The element's level at this size, or "absent" when nothing matches. */
  level: string;
  why?: string;
}

/** Window sizes tried by default: a wide desktop, a laptop, a tablet and a phone. */
export const VIEW_SIZES = [
  { width: 1280, height: 800 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
];

/** The level of the element the query names, at each size, on the copy. */
export async function otherSizes(
  html: string,
  q: string,
  opts: {
    sizes?: { width: number; height: number }[];
    launch?: (engine: string) => Promise<Browser>;
    browser?: Browser;
    mode?: 'human' | 'full';
  } = {},
): Promise<{ views: SizeView[]; engine: string; note?: string }> {
  const sizes = opts.sizes ?? VIEW_SIZES;
  const opened = await openCopy(html, { viewport: sizes[0], launch: opts.launch, browser: opts.browser });
  try {
    const views: SizeView[] = [];
    for (const s of sizes) {
      await opened.page.setViewportSize(s);
      views.push({ size: `${s.width}x${s.height}`, ...(await levelOf(opened.page, q, opts.mode ?? 'full')) });
    }
    return { views, engine: opened.engine, ...(opened.note ? { note: opened.note } : {}) };
  } finally {
    await opened.close();
  }
}

async function levelOf(
  page: Page,
  q: string,
  mode: 'human' | 'full',
): Promise<{ level: string; why?: string }> {
  const snap = new Snapshot(await new BrowserDriver(page).snapshot());
  const hit = query(snap, q, { mode })[0];
  if (!hit) return { level: 'absent' };
  const n = snap.node(hit.ref);
  return { level: n.level, ...(n.why ? { why: n.why } : {}) };
}

/** One line a failure message or a report can show: where the element is seen and where not. */
export function sizesLine(views: SizeView[]): string {
  const shown = views.filter((v) => v.level === 'visible').map((v) => v.size);
  const not = views
    .filter((v) => v.level !== 'visible')
    .map((v) => `${v.level} at ${v.size}${v.why ? ` (${v.why})` : ''}`);
  if (!not.length) return `visible at every size tried (${shown.join(', ')})`;
  return `${not.join('; ')}${shown.length ? `; visible at ${shown.join(', ')}` : ''}`;
}

/**
 * The copy with one element alone: the page's head (styles) kept, the body holding only that
 * element (with its own subtree). The element is found in the copy by the query.
 */
export async function oneComponent(
  html: string,
  q: string,
  opts: { launch?: (engine: string) => Promise<Browser> } = {},
): Promise<{ html: string; ref: string }> {
  const opened = await openCopy(html, { launch: opts.launch });
  try {
    const snap = new Snapshot(await new BrowserDriver(opened.page).snapshot());
    const hit = query(snap, q, { mode: 'full' })[0];
    if (!hit) throw new Error(`nothing in the copy matches ${q}`);
    // The element in the opened copy is the one at the same place in document order.
    const order = snap.nodes.filter((n) => n.tag === snap.node(hit.ref).tag).indexOf(snap.node(hit.ref));
    const tag = snap.node(hit.ref).tag;
    const out = await opened.page.evaluate(
      ({ tag, order }) => {
        const el = Array.from(document.getElementsByTagName(tag))[order];
        if (!el) return undefined;
        const head = document.head.outerHTML;
        const attrs = Array.from(document.documentElement.attributes)
          .map((a) => ` ${a.name}="${a.value.replace(/"/g, '&quot;')}"`)
          .join('');
        return `<!doctype html><html${attrs} data-pb-component="1">${head}<body>${el.outerHTML}</body></html>`;
      },
      { tag, order },
    );
    if (!out) throw new Error(`could not cut ${q} out of the copy`);
    return { html: out, ref: hit.ref };
  } finally {
    await opened.close();
  }
}
