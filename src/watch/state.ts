// What a browser context stored, by name and hash, never by value (principle 15: every test starts
// clean). Library side, so a saved test's fixture and the agent's state tools share one form.
import { createHash } from 'node:crypto';

export interface NamedHash {
  name: string;
  hash: string;
  bytes: number;
}

export interface StateDigest {
  cookies: NamedHash[];
  local: NamedHash[];
  session: NamedHash[];
  idb: NamedHash[];
  caches: NamedHash[];
  workers: NamedHash[];
  quota?: { usage?: number; quota?: number };
}

export const EMPTY_DIGEST: StateDigest = {
  cookies: [],
  local: [],
  session: [],
  idb: [],
  caches: [],
  workers: [],
};

export function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

/** What was added, removed or changed, by `kind:name`. No values. */
export function diffDigest(
  before: StateDigest,
  after: StateDigest,
): { added: string[]; removed: string[]; changed: string[] } {
  const id = (kind: string, row: NamedHash) => `${kind}:${row.name}`;
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  const kinds = ['cookies', 'local', 'session', 'idb', 'caches', 'workers'] as const;
  for (const kind of kinds) {
    const was = new Map(before[kind].map((row) => [row.name, row.hash]));
    const now = new Map(after[kind].map((row) => [row.name, row.hash]));
    for (const row of after[kind]) {
      const prev = was.get(row.name);
      if (prev === undefined) added.push(id(kind, row));
      else if (prev !== row.hash) changed.push(id(kind, row));
    }
    for (const row of before[kind]) if (!now.has(row.name)) removed.push(id(kind, row));
  }
  return { added, removed, changed };
}

/** Playwright's `storageState()` shape, the part read here. */
export interface StorageStateLike {
  cookies: { name: string; value: string; domain: string; path?: string }[];
  origins: { origin: string; localStorage: { name: string; value: string }[] }[];
}

/**
 * A context's cookies (every domain) and local storage (every origin) as names and hashes. It
 * works on a blank page, which has no storage of its own, so it is the test's start and end.
 */
export function digestStorageState(state: StorageStateLike): StateDigest {
  return {
    ...EMPTY_DIGEST,
    cookies: state.cookies.map((c) => ({
      name: `${c.domain}${c.path && c.path !== '/' ? c.path : ''} ${c.name}`,
      hash: hashText(c.value),
      bytes: c.value.length,
    })),
    local: state.origins.flatMap((o) =>
      o.localStorage.map((l) => ({
        name: `${o.origin} ${l.name}`,
        hash: hashText(l.value),
        bytes: l.value.length,
      })),
    ),
  };
}

/** Every `kind:name` a digest holds. */
export function digestNames(d: StateDigest): string[] {
  const kinds = ['cookies', 'local', 'session', 'idb', 'caches', 'workers'] as const;
  return kinds.flatMap((k) => d[k].map((row) => `${k}:${row.name}`));
}
