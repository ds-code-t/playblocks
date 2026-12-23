// The override layer: a test author's fix for a bad tree, a definition of a profile's
// (`define('tree correction', …)`). Each override either corrects nodes a query finds, or
// adds a node at a box where the tree has nothing. They are a layer on top of the composite, never
// merged into its stored facts: a Snapshot lays them on when it reads the file, through the merge
// engine as the source "override" (first in the policy table), so its view shows them in its
// provenance.
import { type SourceRecord, mergeRecords } from './merge.ts';
import { heldRead, holdRead } from './held.ts';
import type { Box, SnapshotFile } from './model.ts';
import { ofProfiles, PbError, type ProfileDefinition } from '../registry/index.ts';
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

/** The corrections of the profiles in force where this is asked. */
export const overridesInForce = ofProfiles(
  'tree correction',
  (defs: readonly ProfileDefinition<Override>[]): readonly Override[] =>
    defs.flatMap(({ parts, own }) => (parts ? [{ ...parts, file: own?.file }] : [])),
);

/**
 * The definitions layer: the composite records only what sources
 * report, so overrides are never written into its facts. This returns the same capture with the
 * overrides that apply to it attached as a layer (`layer.overrides`); a Snapshot reads the layer on
 * top of the facts when it is built, and `file.html` stays exactly as the sources gave it. The
 * corrections are those in force where this is called; who reads a page now and lays them later hands
 * over the ones it was read under.
 */
export function applyOverrides(
  file: SnapshotFile,
  list: readonly Override[] = overridesInForce(),
): SnapshotFile {
  const here = `${file.meta?.title ?? ''} ${file.meta?.url ?? ''} ${file.meta?.app ?? ''}`;
  const apply = list.filter((o) => !o.where || here.includes(o.where));
  if (!apply.length) return file;
  return holdRead(
    { ...file, layer: { ...(file.layer ?? {}), overrides: apply.map((o) => ({ ...o })) } },
    heldRead(file),
  );
}

/** What a correction corrects. It is laid on every page, so one that cannot be asked says which it is. */
function found(snap: Snapshot, o: Override, find: string) {
  try {
    return query(snap, find, { mode: 'full' });
  } catch (e) {
    if (!(e instanceof PbError) || !o.file) throw e;
    throw new PbError('E_CONFIG', `${o.file}: ${e.message}`, {
      possibleCause: e.possibleCause,
      candidates: e.candidates,
    });
  }
}

/** The markup a Snapshot reads: the facts with the definitions layer laid on (the facts unchanged). */
function layeredHtml(file: SnapshotFile): string {
  const apply = file.layer?.overrides ?? [];
  const raw: SnapshotFile = holdRead({ ...file, layer: undefined }, heldRead(file));
  if (!apply.length) return file.html;
  const snap = new Snapshot(raw);
  const records: SourceRecord[] = [];
  apply.forEach((o, i) => {
    const fields = { role: o.role, name: o.name, value: o.value };
    if (o.find)
      for (const m of found(snap, o, o.find))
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
