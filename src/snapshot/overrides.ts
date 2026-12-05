// The override layer (composite rebuild C12; Dan, 2026-12-05, locked): a test author's fix for a
// bad tree, as data next to the selectors (`overrides:` in a *.selectors.yaml file). Each override
// either corrects nodes a query finds, or adds a node at a box where the tree has nothing. They go
// through the merge engine as the source "override", which the policy table puts first, so the
// snapshot shows them as overrides in its provenance.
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

/** The snapshot with the overrides that apply to it laid on (the same file when none apply). */
export function applyOverrides(file: SnapshotFile, list: readonly Override[] = overrides): SnapshotFile {
  const here = `${file.meta?.title ?? ''} ${file.meta?.url ?? ''} ${file.meta?.app ?? ''}`;
  const apply = list.filter((o) => !o.where || here.includes(o.where));
  if (!apply.length) return file;
  const snap = new Snapshot(file);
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
  if (!records.length) return file;
  return mergeRecords(file, records, { name: 'override', ms: 0, nodes: records.length }).file;
}
