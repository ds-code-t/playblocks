// The override layer (composite rebuild C12; Dan, 2026-12-05, locked): a test author's fix for a
// bad tree, as data next to the selectors (`overrides:` in a *.selectors.yaml file). Each override
// either corrects nodes a query finds, or adds a node at a box where the tree has nothing. Since
// 2026-12-06 they are a layer on top of the composite, never merged into its stored facts: a
// Snapshot lays them on when it reads the file, through the merge engine as the source "override"
// (first in the policy table), so its view shows them in its provenance.
import { type SourceRecord, mergeRecords } from './merge.ts';
import type { Box, SnapshotFile } from './model.ts';
import { query } from './query.ts';
import { Snapshot } from './snapshot.ts';

export interface Override {
  /** Only snapshots whose title or URL contains this. */
  where?: string;
  /** A query that finds the nodes to correct. */
  find?: string;
  /** Or a box (x, y, w, h in snapshot units) where a node is added if none is there. */
  at?: [number, number, number, number];
  role?: string;
  name?: string;
  value?: string;
  /** The file it came from, for messages. */
  file?: string;
}

const overrides: Override[] = [];

export function setOverrides(list: Override[]): void {
  overrides.length = 0;
  overrides.push(...list);
}

export function currentOverrides(): readonly Override[] {
  return overrides;
}

/**
 * The definitions layer (Dan, 2026-12-06 00:44, locked): the composite records only what sources
 * report, so overrides are never written into its facts. This returns the same capture with the
 * overrides that apply to it attached as a layer (`layer.overrides`); a Snapshot reads the layer on
 * top of the facts when it is built, and `file.html` stays exactly as the sources gave it.
 */
export function applyOverrides(file: SnapshotFile, list: readonly Override[] = overrides): SnapshotFile {
  const here = `${file.meta?.title ?? ''} ${file.meta?.url ?? ''} ${file.meta?.app ?? ''}`;
  const apply = list.filter((o) => !o.where || here.includes(o.where));
  if (!apply.length) return file;
  return { ...file, layer: { ...(file.layer ?? {}), overrides: apply.map((o) => ({ ...o })) } };
}

/** The markup a Snapshot reads: the facts with the definitions layer laid on (the facts unchanged). */
export function layeredHtml(file: SnapshotFile): string {
  const apply = file.layer?.overrides ?? [];
  const raw: SnapshotFile = { ...file, layer: undefined };
  if (!apply.length) return file.html;
  const snap = new Snapshot(raw);
  const records: SourceRecord[] = [];
  apply.forEach((o, i) => {
    const fields = { role: o.role, name: o.name, value: o.value };
    if (o.find)
      for (const m of query(snap, o.find, { mode: 'full' }))
        records.push({ source: 'override', key: `o${i}:${m.ref}`, nativeId: m.ref, ...fields });
    else if (o.at) {
      const box: Box = { x: o.at[0], y: o.at[1], w: o.at[2], h: o.at[3] };
      records.push({ source: 'override', key: `o${i}`, box, ...fields });
    }
  });
  if (!records.length) return file.html;
  return mergeRecords(raw, records, { name: 'override', ms: 0, nodes: records.length }).file.html;
}

Snapshot.layer = layeredHtml;
