// Names and hashes of what a page shows and what it stored. Values stay in the page; the reply
// has neither. Human mode holds only what a person can see: the page's address, title and text,
// and each field's shown value, from the same human view as snap. Full mode adds what the page
// stored (cookies, storage, IndexedDB, caches, service workers).
import type { Page } from '@playwright/test';
import { defineOp, type OpContext, PbError } from '../registry/index.ts';
import { listed, outline, type Snapshot, tickedPartly, wordsOn } from '../snapshot/index.ts';
import {
  diffDigest,
  EMPTY_DIGEST as EMPTY,
  hashText,
  type NamedHash,
  STORED_KINDS,
  type StateDigest,
} from '../watch/index.ts';
import { sessionCdp } from './cdpsession.ts';
import type { SessionManager } from './sessions.ts';

export { diffDigest, type StateDigest };

function sessionsOf(ctx: OpContext): SessionManager {
  const m = ctx.services.sessions as SessionManager | undefined;
  if (!m) throw new PbError('E_STATE', 'this surface has no session host');
  return m;
}

const tags = {
  input: ['human', 'control'],
  view: ['human', 'full'],
  on: ['cli', 'mcp', 'gui'],
  effect: 'read',
} as const;

const storedOnly = (d: StateDigest): StateDigest =>
  Object.fromEntries(STORED_KINDS.filter((k) => d[k]).map((k) => [k, d[k]]));

const named = (name: string, text: string): NamedHash => ({ name, hash: hashText(text), bytes: text.length });

/**
 * What a person sees, from a snapshot's human view (visible and reachable, as snap shows it):
 * `page` holds the address, the title and the text (the human outline without refs and
 * fingerprints, which shift when something a person cannot see comes or goes), and `fields` each
 * field's shown value or checked state, named by its role and name. A secret field's value is
 * never captured, so its hash is of the mask a person sees.
 */
export function shownDigest(sn: Snapshot): Pick<StateDigest, 'page' | 'fields'> {
  const meta = sn.file.meta;
  const text = outline(sn, { mode: 'human', fp: false, max: Number.MAX_SAFE_INTEGER })
    .split('\n')
    .map((line) =>
      line
        .split(' ')
        .filter((word) => !sn.byRef.has(word.replace(/,$/, '')))
        .join(' '),
    )
    .join('\n');
  // A line says how a long text begins, and a name is how the words in a thing do; the hash is of all of them.
  const words = listed(sn).map((n) => `${n.name}\n${n.text}\n${wordsOn(n.el)}`);
  const page = [
    ...(meta?.url ? [named('url', meta.url)] : []),
    named('title', meta?.title ?? ''),
    named('text', [text, ...words].join('\n')),
  ];
  const fields: NamedHash[] = [];
  const seen = new Map<string, number>();
  for (const n of sn.inView('human')) {
    const checks: string[] = tickedPartly(n.el)
      ? ['partly checked']
      : n.states.filter((x) => x === 'checked' || x === 'unchecked');
    if (n.value === undefined && !checks.length) continue;
    const base = `${n.role} ${JSON.stringify(n.name)}`;
    const k = (seen.get(base) ?? 0) + 1;
    seen.set(base, k);
    const value = (n.secret ? n.value : sn.heldValue(n)) ?? '';
    fields.push(named(k > 1 ? `${base} #${k}` : base, [value, ...checks].join('|')));
  }
  return { page, fields };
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

async function digestPage(page: Page, cookies: { name: string; value: string }[]): Promise<StateDigest> {
  const inner = await pageDigest(page);
  return {
    ...inner,
    cookies: cookies.map((c) => ({ name: c.name, hash: hashText(c.value), bytes: c.value.length })),
  };
}

export const stateDigest = defineOp({
  name: 'state.digest',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 7, next: '`step` the sentence that should clear it, then `state_diff`' },
  summary:
    "Names, sizes and hashes, no values. Human mode: what a person sees (the page's address, title and text, each field's value). Full mode adds cookies, storage, IndexedDB, caches and service workers",
  tags,
  host: 'session',
  params: { session: { type: 'string', desc: 'which session (default: current)' } },
  async run(i: { session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    // The snapshot fails at once on a page held by a dialog, before anything reads the page.
    const shown = shownDigest(await m.look(s));
    if (ctx.mode === 'human') return shown;
    if (!s.page || !s.context) return shown;
    const cookies = await s.context.cookies(s.page.url()).catch(() => []);
    return { ...shown, ...(await digestPage(s.page, cookies)) };
  },
});

export const stateDiff = defineOp({
  name: 'state.diff',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 8, next: '`step` the sentence that should have cleared what it names' },
  summary:
    'What changed since a state.digest, in the kinds both hold. With no baseline, against an empty page: anything present is new. Names only',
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

/**
 * Clear what the session's page stored (principle 15, on a live session): cookies, then every
 * storage type of the page's origin through DevTools (local and session storage, IndexedDB, caches,
 * service workers). The reply names what was there before, by name only.
 */
export const stateClear = defineOp({
  name: 'state.clear',
  group: 'devtools',
  guide: { layer: 'devtools', rank: 9, next: '`state_digest` to see it is empty' },
  summary:
    "Clear the session's cookies and the page origin's storage (local, session, IndexedDB, caches, service workers); names what was removed",
  tags: { input: ['control'], view: ['full'], on: tags.on, effect: 'write' },
  host: 'session',
  params: { session: { type: 'string', desc: 'which session (default: current)' } },
  async run(i: { session?: string }, ctx) {
    const m = sessionsOf(ctx);
    const s = m.get(i.session);
    if (!s.page || !s.context) throw new PbError('E_UNSUPPORTED', 'state.clear works on browser sessions');
    const before = (await stateDigest.run({ session: i.session }, ctx)) as StateDigest;
    const origin = new URL(s.page.url()).origin;
    await s.context.clearCookies();
    if (origin && origin !== 'null')
      await (await sessionCdp(s)).send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
    const after = (await stateDigest.run({ session: i.session }, ctx)) as StateDigest;
    // What was stored, not what the page shows (clearing storage may change the page's text).
    const d = diffDigest(storedOnly(before), storedOnly(after));
    return { origin, removed: d.removed, left: [...d.added, ...d.changed] };
  },
});
