// The value map as the Workbench and agents see it while a test is paused: what the current test holds
// and what the run does. Each value is under the address it is read by (`checkout.total` for one in the map
// of a step's name), with its fixed id, when it was saved, where from, which test saved it, and what is
// said of it. Masked values stay masked here.
import { currentScope, getTestScope, runMap, type Scope, useTextMask, ValueMap } from '../data/index.ts';
import { maskText, maskValue } from '../template/index.ts';

// A sentence a value was saved from, and a step's error, show with their secrets masked, as logs do.
useTextMask(maskText);

export interface ValueEntry {
  key: string;
  value: unknown;
  id: string;
  at: string;
  from: string;
  test?: string;
  attrs: string[];
  /** Set when any part of the value was masked: shown masked, never edited back in. */
  masked?: boolean;
}

const shown = (v: unknown): { value: unknown; masked?: boolean } => {
  const m = maskValue(v);
  return JSON.stringify(m) === JSON.stringify(v) ? { value: m } : { value: m, masked: true };
};

const entriesOf = (map: ValueMap): ValueEntry[] =>
  map.names().flatMap((name): ValueEntry[] => {
    const e = map.latest(name);
    if (e?.value instanceof ValueMap) return entriesOf(e.value);
    // What PlayBlocks tells of a run is not a value the test saved.
    if (!e || (map.under && name.startsWith('$'))) return [];
    const { at, from, test, attrs } = e;
    return [
      {
        key: map.address(name),
        id: map.id(name),
        at,
        from: maskText(from),
        ...(test ? { test } : {}),
        attrs,
        ...shown(map.read(name)),
      },
    ];
  });

/** The value maps: the current test's (its own saves and its master block's) and the run's. */
export function valueMap(from: Scope = currentScope()): { test: ValueEntry[]; run: ValueEntry[] } {
  const t = getTestScope() ?? from;
  const master = t.parent && t.parent.kind === 'step' ? t.parent : undefined;
  return { test: [...(master ? entriesOf(master.map) : []), ...entriesOf(t.map)], run: entriesOf(runMap()) };
}
