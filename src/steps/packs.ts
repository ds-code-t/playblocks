// Built-in profiles (formerly platform packs; batch 5, G112; batch 11, G145, G146) switched on by
// what each frame shows: once per page address, every profile's markers are counted in every
// frame (a few class, id and tag lookups, read only, inside shadow roots too), the setting
// builtInProfiles pins them on or off, and the profiles switched on put their types in force and
// add their name prefixes and name attributes. The run log says which profiles each frame switched
// on, and why.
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

/** The built-in profiles switched on per frame, as the run log names them (G145). */
let perFrame: { frame: string; on: string[] }[] = [];

/** The built-in profiles switched on in each frame of the page last checked. */
export function profilesPerFrame(): { frame: string; on: string[] }[] {
  return perFrame;
}

/**
 * Check every frame's markers once per address and put the matching built-in profiles in force
 * (batch 11, G145): each frame switches on what its own markers call for, counted inside shadow
 * roots too; the types of every profile on in any frame are in force; a profile that ships a Main
 * Area has it on. The run log names the profiles switched on per frame.
 */
export async function ensurePacks(page: Page | undefined): Promise<string[]> {
  if (!page || typeof page.evaluate !== 'function' || typeof page.url !== 'function') return inForce;
  let pins: Record<string, 'auto' | 'on' | 'off'> = {};
  try {
    const st = currentSettings();
    pins = { ...(st.platformPacks ?? {}), ...(st.builtInProfiles ?? {}) };
  } catch {
    // outside a run: no pins
  }
  // A new document (a navigation, or set content) is checked again.
  if (!watched.has(page) && typeof page.on === 'function') {
    watched.add(page);
    const forget = () => seen.delete(page);
    page.on('domcontentloaded', forget);
    page.on('framenavigated', () => forget());
  }
  const frames = typeof page.frames === 'function' ? page.frames() : [];
  const key = `${page.url()}|${frames.map((f) => f.url()).join(',')}|${JSON.stringify(pins)}`;
  if (seen.get(page) === key) return inForce;
  seen.set(page, key);
  const markers = Object.fromEntries(Object.entries(PACKS).map(([k, p]) => [k, { markers: p.markers }]));
  type Counts = Record<string, Record<string, number>>;
  const main = typeof page.mainFrame === 'function' ? page.mainFrame() : undefined;
  const checks = main
    ? frames.map(async (f) => ({
        f,
        counts: (await f.evaluate(countIn as never, markers as never).catch(() => ({}))) as Counts,
      }))
    : [
        {
          f: undefined,
          counts: (await page.evaluate(countIn as never, markers as never).catch(() => ({}))) as Counts,
        },
      ].map((x) => Promise.resolve(x));
  const results = await Promise.all(checks);
  const now: { frame: string; on: string[]; why: string[] }[] = [];
  for (const { f, counts } of results) {
    const on = packsOn(counts, pins);
    if (!on.length) continue;
    const name = !f || f === main ? 'the page' : `frame "${f.name() || f.url()}"`;
    const why = on.map((k) => {
      const c = counts[k] ?? {};
      const pin =
        pins[k] && pins[k] !== 'auto'
          ? 'pinned on'
          : Object.entries(c)
              .map(([m, n]) => `${m} ${n}`)
              .join(', ');
      return `${k} (${pin})`;
    });
    now.push({ frame: name, on, why });
  }
  const on = [...new Set(now.flatMap((x) => x.on))].sort();
  perFrame = now.map(({ frame, on }) => ({ frame, on }));
  if (on.join() !== inForce.join()) {
    inForce = on;
    setPackTypes(
      on.map((k) => ({
        pack: k,
        types: {
          ...(PACKS[k].types ?? {}),
          // Its Main Area is on as soon as the profile is (a project's own Main Area replaces it).
          ...(PACKS[k].mainArea ? { 'main area': { roles: [], query: PACKS[k].mainArea } } : {}),
        },
      })),
    );
    recordEvent({
      type: 'log',
      level: 'info',
      msg: now.length
        ? `built-in profiles: ${now.map((x) => `${x.frame}: ${x.why.join('; ')}`).join(' | ')}`
        : 'built-in profiles: none',
    });
  }
  return inForce;
}
