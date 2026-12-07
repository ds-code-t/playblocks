// Platform packs switched on by what the page shows (batch 5, G112): once per page address, the
// markers of every pack are counted in the page (a few class, id and tag lookups, read only), the
// setting platformPacks pins packs on or off, and the packs switched on put their types in force
// (between the project's own definitions and the built-ins) and add their name prefixes and name
// attributes. The run log says which packs a page switched on, and why.
import type { Page } from '@playwright/test';
import { countMarkers, PACKS, packsOn, setPackTypes } from '../describe/index.ts';
import { recordEvent } from '../records/index.ts';
import { currentSettings } from './settings.ts';

const seen = new WeakMap<Page, string>();
const watched = new WeakSet<Page>();
/** The marker count as a page function (read only; it is sent to the page as text). */
const countIn = new Function('packs', `return (${countMarkers.toString()})(document, packs);`);
let inForce: string[] = [];

/** The packs in force for the page last checked. */
export function packsNow(): string[] {
  return inForce;
}

/** Name prefixes the packs in force add (to the names.prefixes setting). */
export function packPrefixes(): string[] {
  return [...new Set(inForce.flatMap((k) => PACKS[k]?.prefixes ?? []))];
}

/** Attributes that hold names on the platforms in force. */
export function packAttrs(): string[] {
  return [...new Set(inForce.flatMap((k) => PACKS[k]?.nameAttributes ?? []))];
}

/** Check the page's markers once per address and put the matching packs in force. */
export async function ensurePacks(page: Page | undefined): Promise<string[]> {
  if (!page || typeof page.evaluate !== 'function' || typeof page.url !== 'function') return inForce;
  let pins: Record<string, 'auto' | 'on' | 'off'> = {};
  try {
    pins = currentSettings().platformPacks ?? {};
  } catch {
    // outside a run: no pins
  }
  // A new document (a navigation, or set content) is checked again.
  if (!watched.has(page) && typeof page.on === 'function') {
    watched.add(page);
    const forget = () => seen.delete(page);
    page.on('domcontentloaded', forget);
    page.on('framenavigated', (f) => {
      if (f === page.mainFrame()) forget();
    });
  }
  const key = `${page.url()}|${JSON.stringify(pins)}`;
  if (seen.get(page) === key) return inForce;
  seen.set(page, key);
  const markers = Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, { markers: p.markers }]));
  const counts = await page.evaluate(countIn as never, markers as never).catch(() => ({}) as never);
  const on = packsOn(counts as Record<string, Record<string, number>>, pins);
  if (on.join() !== inForce.join()) {
    inForce = on;
    setPackTypes(on.map((k) => ({ pack: k, types: PACKS[k].types ?? {} })));
    const why = on.map((k) => {
      const c = (counts as Record<string, Record<string, number>>)[k] ?? {};
      const pin =
        pins[k] && pins[k] !== 'auto'
          ? 'pinned on'
          : Object.entries(c)
              .map(([m, n]) => `${m} ${n}`)
              .join(', ');
      return `${k} (${pin})`;
    });
    recordEvent({
      type: 'log',
      level: 'info',
      msg: on.length ? `platform packs: ${why.join('; ')}` : 'platform packs: none',
    });
  }
  return inForce;
}
