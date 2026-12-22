// The tracked map (agreed): one global map of things saved
// to the run's log for later analysis: case IDs, account numbers, anything worth following.
// Business entities are one use of it. It is not scoped to a test or a step; tests can read it;
// the dashboard links runs through it (the same ID seen in two runs or two scripts). A step can say
// the role outright (created, reused, modified, closed); without one, the dashboard can tell an ID
// seen for the first time from one seen before.
import { noteStoredSecrets, readRunStore, updateRunStore } from '../data/index.ts';
import { entity } from '../records/index.ts';
import { PbError } from '../registry/index.ts';

export type TrackRole = 'created' | 'reused' | 'modified' | 'closed';
const ROLES: TrackRole[] = ['created', 'reused', 'modified', 'closed'];

/** The run store key the tracked map lives under (shared by every test and worker of the run). */
const KEY = '$tracked';

export interface Tracked {
  kind: string;
  value: string;
  role?: TrackRole;
  test?: string;
  at: string;
}

/** Track a value under a kind: in the run's log (as an entity) and in the run's tracked map. */
export function track(kind: string, value: string | number, role?: TrackRole, test?: string): void {
  if (!kind) throw new PbError('E_INPUT', 'track needs a kind: track("order", "ORD-7")');
  if (role && !ROLES.includes(role))
    throw new PbError('E_INPUT', `a tracked value's role is one of ${ROLES.join(', ')}`);
  const v = String(value);
  entity(kind, v, undefined, role ?? 'mention');
  updateRunStore((d) => {
    const list = ((d.values[KEY] as Tracked[] | undefined) ?? []).slice();
    list.push({
      kind,
      value: v,
      ...(role ? { role } : {}),
      ...(test ? { test } : {}),
      at: new Date().toISOString(),
    });
    d.values[KEY] = list;
    noteStoredSecrets(d, [kind, v]);
  });
}

/** The run's tracked map: every value tracked so far, by any test, oldest first (one kind, or all). */
export function trackedValues(kind?: string): Tracked[] {
  const list = (readRunStore().values[KEY] as Tracked[] | undefined) ?? [];
  return kind ? list.filter((t) => t.kind === kind) : list;
}
