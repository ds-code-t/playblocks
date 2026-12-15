// What a browser context stored, by name and hash, never by value (principle 15: every test starts
// clean). Library side, so a saved test's fixture and the agent's state tools share one form.
import { createHash } from 'node:crypto';

export interface NamedHash {
  name: string;
  hash: string;
  bytes: number;
}

/** What a person sees of the page: its address, title and text, and each field's shown value. */
export const SHOWN_KINDS = ['page', 'fields'] as const;
/** What the page stored, which only full access reads. */
export const STORED_KINDS = ['cookies', 'local', 'session', 'idb', 'caches', 'workers'] as const;
export const DIGEST_KINDS = [...SHOWN_KINDS, ...STORED_KINDS] as const;
export type DigestKind = (typeof DIGEST_KINDS)[number];

/**
 * A digest holds the kinds it read: in human mode only the shown kinds, in full mode all of them.
 * A kind it did not read is absent, never an empty list.
 */
export type StateDigest = { [K in DigestKind]?: NamedHash[] } & {
  quota?: { usage?: number; quota?: number };
};

/** An empty page: it shows nothing and stored nothing. */
export const EMPTY_DIGEST: StateDigest = Object.fromEntries(DIGEST_KINDS.map((k) => [k, []]));

export function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 12);
}

/** What was added, removed or changed, by `kind:name`, in the kinds both digests read. No values. */
export function diffDigest(
  before: StateDigest,
  after: StateDigest,
): { added: string[]; removed: string[]; changed: string[] } {
  const id = (kind: string, row: NamedHash) => `${kind}:${row.name}`;
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  for (const kind of DIGEST_KINDS) {
    const a = before[kind];
    const b = after[kind];
    if (!a || !b) continue;
    const was = new Map(a.map((row) => [row.name, row.hash]));
    const now = new Map(b.map((row) => [row.name, row.hash]));
    for (const row of b) {
      const prev = was.get(row.name);
      if (prev === undefined) added.push(id(kind, row));
      else if (prev !== row.hash) changed.push(id(kind, row));
    }
    for (const row of a) if (!now.has(row.name)) removed.push(id(kind, row));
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
  return DIGEST_KINDS.flatMap((k) => (d[k] ?? []).map((row) => `${k}:${row.name}`));
}
