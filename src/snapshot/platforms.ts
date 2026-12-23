// The built-in profiles a page switches on by what it shows (Bootstrap, AG Grid, Pega …), read off its
// frame: which are on, why, and what they add where something is found on it. They are the frame's own:
// the same frame always gives the same, two pages of one test each have theirs, and nothing is put in
// force for the next page.
import { countMarkers, type MarkerCounts, markup, PACKS, packsOn } from '../element-types/index.ts';
import { frameCss } from './framecss.ts';
import type { SNode } from './model.ts';
import type { Snapshot } from './snapshot.ts';

/** The setting `builtInProfiles`: the profiles pinned on or off, by name. */
export type Pins = Record<string, 'auto' | 'on' | 'off'>;

/** What the built-in profiles on for a page add to finding on it. */
export interface Platforms {
  /** Each of the page's frames that has some on, and why: the markers it shows, or a pin. */
  frames: { frame: string; on: string[]; why: string[] }[];
  /** Those on in any frame: what they add holds for the whole page. */
  on: string[];
  /** Name prefixes they drop from names in attributes, and the attributes that hold names there. */
  prefixes: string[];
  nameAttributes: string[];
  /** The Main Area the first of them ships, if one does: its query, and the profile's name. */
  mainArea?: { query: string; from: string };
  /** The markup that is an element of a type there, as CSS, by the type's own name. */
  marks: Record<string, string>;
  /** The markup that stands round one, and is that same thing. */
  boxes: Record<string, string>;
}

const counted = new WeakMap<Snapshot, { frame: string; counts: MarkerCounts }[]>();
const known = new WeakMap<Snapshot, Map<string, Platforms>>();

const frameSaid = (el?: Element): string =>
  el
    ? `frame "${el.getAttribute('name') || el.getAttribute('id') || el.getAttribute('src') || ''}"`
    : 'the page';

/** The built-in profiles on for a page's frame, with these pins. The markers are counted once per frame. */
export function platformsOf(snap: Snapshot, pins: Pins = {}): Platforms {
  let by = known.get(snap);
  if (!by) known.set(snap, (by = new Map()));
  const key = JSON.stringify(pins);
  let is = by.get(key);
  if (!is) by.set(key, (is = read(snap, pins)));
  return is;
}

function read(snap: Snapshot, pins: Pins): Platforms {
  let counts = counted.get(snap);
  if (!counts)
    counted.set(
      snap,
      (counts = countMarkers(snap.doc).map((f) => ({ frame: frameSaid(f.frame), counts: f.counts }))),
    );
  const frames = counts.flatMap(({ frame, counts: c }) => {
    const on = packsOn(c, pins);
    const why = on.map((k) =>
      pins[k] === 'on'
        ? `${k} (pinned on)`
        : `${k} (${Object.entries(c[k])
            .map(([m, n]) => `${m} ${n}`)
            .join(', ')})`,
    );
    return on.length ? [{ frame, on, why }] : [];
  });
  const on = [...new Set(frames.flatMap((f) => f.on))].sort();
  const said = (part: 'marks' | 'boxes'): Record<string, string> => {
    const css: Record<string, string[]> = {};
    for (const k of on)
      for (const [type, one] of Object.entries(PACKS[k][part] ?? {})) (css[type] ??= []).push(one);
    return Object.fromEntries(Object.entries(css).map(([type, all]) => [type, markup(all.join(', '))]));
  };
  const [mainArea] = on.flatMap((k) => (PACKS[k].mainArea ? [{ query: PACKS[k].mainArea!, from: k }] : []));
  return {
    frames,
    on,
    prefixes: [...new Set(on.flatMap((k) => PACKS[k].prefixes ?? []))],
    nameAttributes: [...new Set(on.flatMap((k) => PACKS[k].nameAttributes ?? []))],
    ...(mainArea ? { mainArea } : {}),
    marks: said('marks'),
    boxes: said('boxes'),
  };
}

const marked = new WeakMap<Snapshot, Map<string, Set<SNode>>>();

/** The elements of a frame a selector names, looked up once per frame. */
export function markedBy(snap: Snapshot, css: string): Set<SNode> {
  let by = marked.get(snap);
  if (!by) marked.set(snap, (by = new Map()));
  let set = by.get(css);
  if (!set) {
    set = new Set([...snap.doc.querySelectorAll(frameCss(css))].flatMap((el) => snap.byEl.get(el) ?? []));
    by.set(css, set);
  }
  return set;
}
