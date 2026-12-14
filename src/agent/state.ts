// Names and hashes of what a page stored. Values stay in the page; the reply has neither.
import { createHash } from 'node:crypto';
import type { Page } from '@playwright/test';
import { defineOp, type OpContext, PbError } from '../registry/index.ts';
import type { SessionManager } from './sessions.ts';

function sessionsOf(ctx: OpContext): SessionManager {
  const m = ctx.services.sessions as SessionManager | undefined;
  if (!m) throw new PbError('E_STATE', 'this surface has no session host');
  return m;
}

const tags = { input: ['control'], view: ['full'], on: ['cli', 'mcp', 'gui'], effect: 'read' } as const;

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

const EMPTY: StateDigest = {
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

interface PageDigest {
  local: NamedHash[];
  session: NamedHash[];
  idb: NamedHash[];
  caches: NamedHash[];
  workers: NamedHash[];
  quota?: { usage?: number; quota?: number };
}

/** Hash inside the page so a stored value is never sent back. */
async function pageDigest(page: Page): Promise<PageDigest> {
  return page.evaluate(async () => {
    const enc = new TextEncoder();
    const hash = async (text: string) => {
      const buf = await crypto.subtle.digest('SHA-256', enc.encode(text));
      return [...new Uint8Array(buf)]
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .slice(0, 12);
    };
    const bag = async (store: Storage) => {
      const out: { name: string; hash: string; bytes: number }[] = [];
      for (let i = 0; i < store.length; i++) {
        const name = store.key(i);
        if (name === null) continue;
        const value = store.getItem(name) ?? '';
        out.push({ name, hash: await hash(value), bytes: value.length });
      }
      return out;
    };
    const idb: { name: string; hash: string; bytes: number }[] = [];
    const dbs = (await indexedDB.databases?.()) ?? [];
    for (const db of dbs) {
      if (!db.name) continue;
      const opened = await new Promise<IDBDatabase>((res, rej) => {
        const req = indexedDB.open(db.name!);
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      });
      let bytes = 0;
      const parts: string[] = [];
      for (const storeName of opened.objectStoreNames) {
        const rows = await new Promise<unknown[]>((res, rej) => {
          const tx = opened.transaction(storeName, 'readonly');
          const q = tx.objectStore(storeName).getAll();
          q.onsuccess = () => res(q.result as unknown[]);
          q.onerror = () => rej(q.error);
        });
        const text = JSON.stringify(rows);
        bytes += text.length;
        parts.push(await hash(text));
      }
      opened.close();
      idb.push({ name: db.name, hash: await hash(parts.join(',')), bytes });
    }
    const cachesOut: { name: string; hash: string; bytes: number }[] = [];
    if ('caches' in globalThis) {
      for (const name of await caches.keys()) {
        const keys = await (await caches.open(name)).keys();
        const urls = keys.map((k) => k.url).join('\n');
        cachesOut.push({ name, hash: await hash(urls), bytes: urls.length });
      }
    }
    const workers: { name: string; hash: string; bytes: number }[] = [];
    if ('serviceWorker' in navigator) {
      for (const reg of await navigator.serviceWorker.getRegistrations()) {
        const name = reg.scope;
        workers.push({ name, hash: await hash(name), bytes: name.length });
      }
    }
    const estimate = (await navigator.storage?.estimate?.()) ?? {};
    return {
      local: await bag(localStorage),
      session: await bag(sessionStorage),
      idb,
      caches: cachesOut,
      workers,
      quota: { usage: estimate.usage, quota: estimate.quota },
    };
  });
}

export async function digestPage(
  page: Page,
  cookies: { name: string; value: string }[],
): Promise<StateDigest> {
  const inner = await pageDigest(page);
  return {
    ...inner,
    cookies: cookies.map((c) => ({ name: c.name, hash: hashText(c.value), bytes: c.value.length })),
  };
}

export const stateDigest = defineOp({
  name: 'state.digest',
  summary: 'Names, sizes and hashes of cookies, storage, IndexedDB, caches and service workers. No values',
  tags,
  host: 'session',
  params: { session: { type: 'string', desc: 'which session (default: current)' } },
  async run(i: { session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    if (!s.page || !s.context) throw new PbError('E_UNSUPPORTED', 'state.digest works on browser sessions');
    const url = s.page.url();
    const cookies = await s.context.cookies(url).catch(() => []);
    return digestPage(s.page, cookies);
  },
});

export const stateDiff = defineOp({
  name: 'state.diff',
  summary:
    'What storage changed. With no baseline, anything present is a leak against an empty page. Names only',
  tags,
  host: 'session',
  params: {
    session: { type: 'string' },
    baseline: { type: 'json', desc: 'a state.digest to compare with (default: empty)' },
  },
  async run(i: { session?: string; baseline?: StateDigest }, ctx) {
    const now = (await stateDigest.run({ session: i.session }, ctx)) as StateDigest;
    return diffDigest(i.baseline ?? EMPTY, now);
  },
});
