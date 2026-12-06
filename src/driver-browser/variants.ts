// A page's own variants (Dan, voice, 2026-12-06 01:47, call 14, locked): read the page's list of
// media conditions from its style sheets through DevTools, from outside (widths, orientation,
// pointer, colour scheme, motion, contrast, forced colours, print), and turn them into the exact
// set of variants worth trying. Trying one changes only the browser's emulation, never the page.
import type { CDPSession, Page } from '@playwright/test';
import { RECIPES, Snapshot } from '../snapshot/index.ts';
import { BrowserDriver } from './driver.ts';

export interface Variant {
  /** A short name: "width < 768", "prefers-color-scheme: dark", "print". */
  name: string;
  viewport?: { width: number; height: number };
  media?: 'print' | 'screen';
  features?: { name: string; value: string }[];
  touch?: boolean;
}

export interface PageVariants {
  /** Every media condition the page's style sheets use, as written. */
  conditions: string[];
  /** The variants those conditions call for (each edge of a width, each feature value). */
  variants: Variant[];
}

const FEATURES: Record<string, string[]> = {
  'prefers-color-scheme': ['dark', 'light'],
  'prefers-reduced-motion': ['reduce'],
  'prefers-contrast': ['more', 'less'],
  'forced-colors': ['active'],
  'prefers-reduced-transparency': ['reduce'],
};

/** The page's media conditions, read through DevTools (every frame's sheets in the main process). */
export async function pageVariants(page: Page): Promise<PageVariants> {
  let cdp: CDPSession;
  try {
    cdp = await page.context().newCDPSession(page);
  } catch {
    return { conditions: [], variants: [] };
  }
  try {
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const { medias } = (await cdp.send('CSS.getMediaQueries')) as { medias: { text: string }[] };
    const conditions = [...new Set(medias.map((m) => m.text.trim()).filter(Boolean))];
    return {
      conditions,
      variants: variantsOf(conditions, page.viewportSize() ?? { width: 1280, height: 720 }),
    };
  } finally {
    await cdp.detach().catch(() => undefined);
  }
}

/** The variants a list of media conditions calls for (pure: tested on its own). */
export function variantsOf(conditions: string[], base: { width: number; height: number }): Variant[] {
  const out = new Map<string, Variant>();
  const add = (v: Variant) => out.set(v.name, v);
  for (const c of conditions) {
    for (const m of c.matchAll(/\((min|max)-width:\s*([\d.]+)(px|em|rem)?\)/g)) {
      const px = Number(m[2]) * (m[3] === 'em' || m[3] === 'rem' ? 16 : 1);
      // Each edge of a width condition: just inside and just outside it.
      const below = Math.max(200, Math.floor(m[1] === 'max' ? px : px - 1));
      const above = Math.ceil(m[1] === 'max' ? px + 1 : px);
      add({ name: `width ${below}`, viewport: { width: below, height: base.height } });
      add({ name: `width ${above}`, viewport: { width: above, height: base.height } });
    }
    for (const m of c.matchAll(/\((?:width|inline-size)\s*([<>]=?)\s*([\d.]+)px\)/g)) {
      const px = Number(m[2]);
      add({
        name: `width ${Math.floor(px - 1)}`,
        viewport: { width: Math.floor(px - 1), height: base.height },
      });
      add({
        name: `width ${Math.ceil(px + 1)}`,
        viewport: { width: Math.ceil(px + 1), height: base.height },
      });
    }
    if (/orientation:\s*portrait/.test(c) || /orientation:\s*landscape/.test(c)) {
      add({
        name: 'portrait',
        viewport: { width: Math.min(base.width, base.height), height: Math.max(base.width, base.height) },
      });
      add({
        name: 'landscape',
        viewport: { width: Math.max(base.width, base.height), height: Math.min(base.width, base.height) },
      });
    }
    if (/\b(?:any-)?(?:pointer|hover):\s*(?:coarse|none)/.test(c))
      add({ name: 'touch (coarse pointer, no hover)', touch: true });
    if (/\bprint\b/.test(c)) add({ name: 'print', media: 'print' });
    for (const [f, values] of Object.entries(FEATURES))
      if (c.includes(f))
        for (const v of values) add({ name: `${f}: ${v}`, features: [{ name: f, value: v }] });
  }
  return [...out.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** Apply a variant to the page (emulation only); returns how to undo it. */
export async function applyVariant(page: Page, v: Variant): Promise<() => Promise<void>> {
  const before = page.viewportSize();
  const cdp = await page.context().newCDPSession(page);
  if (v.viewport) await page.setViewportSize(v.viewport);
  if (v.media || v.features)
    await cdp.send('Emulation.setEmulatedMedia', { media: v.media ?? '', features: v.features ?? [] });
  if (v.touch) {
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await cdp.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'pointer', value: 'coarse' },
        { name: 'hover', value: 'none' },
        { name: 'any-pointer', value: 'coarse' },
        { name: 'any-hover', value: 'none' },
      ],
    });
  }
  return async () => {
    await cdp.send('Emulation.setEmulatedMedia', { media: '', features: [] }).catch(() => undefined);
    if (v.touch)
      await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false }).catch(() => undefined);
    if (before && v.viewport) await page.setViewportSize(before);
    await cdp.detach().catch(() => undefined);
  };
}

/** Try each variant: what a person sees changes how (names appearing and disappearing). */
export async function tryVariants(
  page: Page,
  variants: Variant[],
): Promise<{ name: string; visible: number; appears: string[]; disappears: string[] }[]> {
  // DOMSnapshot reads the screen's layout even while print is emulated: print is read by the walker.
  const seen = async (v?: Variant) => {
    const recipe = v?.media === 'print' ? { ...RECIPES.step, base: 'walker' as const } : undefined;
    const snap = new Snapshot(await new BrowserDriver(page).snapshot(recipe));
    return new Set(
      snap.nodes.filter((n) => n.level === 'visible' && n.name).map((n) => `${n.role} "${n.name}"`),
    );
  };
  const base = await seen();
  const out = [];
  for (const v of variants) {
    const undo = await applyVariant(page, v);
    try {
      const now = await seen(v);
      out.push({
        name: v.name,
        visible: now.size,
        appears: [...now].filter((x) => !base.has(x)).slice(0, 10),
        disappears: [...base].filter((x) => !now.has(x)).slice(0, 10),
      });
    } finally {
      await undo();
    }
  }
  return out;
}
