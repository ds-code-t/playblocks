// Ways to find an element again, in order: stable attribute, native path,
// visual fingerprint, structural path. Replay stops at the first unique hit.
import { PbError } from '../registry/index.ts';
import { ATTR, type Box, type SNode } from './model.ts';
import type { Snapshot } from './snapshot.ts';

export type Strategy =
  | { kind: 'attr'; css: string }
  | { kind: 'role'; role: string; name: string; section?: string }
  | { kind: 'native'; path: string }
  | { kind: 'visual'; tag: string; text: string; box?: Box; hash?: string }
  | { kind: 'structure'; path: string };

export interface Identity {
  ref: string;
  strategies: Strategy[];
}

const cssEsc = (s: string) => s.replace(/(["\\])/g, '\\$1');

function structuralPath(n: SNode): string {
  const parts: string[] = [];
  for (let el: Element | null = n.el; el && el.tagName.toLowerCase() !== 'html'; el = el.parentElement) {
    const tag = el.tagName.toLowerCase();
    const sibs = el.parentElement
      ? [...el.parentElement.children].filter((c) => c.tagName === el!.tagName)
      : [el];
    parts.unshift(sibs.length > 1 ? `${tag}:nth-of-type(${sibs.indexOf(el) + 1})` : tag);
  }
  return `html > ${parts.join(' > ')}`;
}

export function identityOf(snap: Snapshot, ref: string): Identity {
  const n = snap.node(ref);
  const s: Strategy[] = [];
  const el = n.el;
  for (const a of ['data-testid', 'data-test', 'data-qa', 'id', 'automationid', 'name']) {
    const v = el.getAttribute(a);
    if (!v) continue;
    const css = a === 'id' ? `[id="${cssEsc(v)}"]` : `${a === 'name' ? n.tag : ''}[${a}="${cssEsc(v)}"]`;
    if (snap.doc.querySelectorAll(css).length === 1) {
      s.push({ kind: 'attr', css });
      break;
    }
  }
  if (n.name && n.role !== 'generic')
    s.push({ kind: 'role', role: n.role, name: n.name, section: n.section });
  const path = el.getAttribute(ATTR.path);
  if (path) s.push({ kind: 'native', path });
  s.push({
    kind: 'visual',
    tag: n.tag,
    text: n.text.slice(0, 80),
    box: n.box,
    hash: el.getAttribute(ATTR.hash) ?? undefined,
  });
  s.push({ kind: 'structure', path: structuralPath(n) });
  return { ref, strategies: s };
}

function find(snap: Snapshot, st: Strategy): SNode[] {
  switch (st.kind) {
    case 'attr':
      return [...snap.doc.querySelectorAll(st.css)].map((e) => snap.byEl.get(e)!).filter(Boolean);
    case 'role':
      return (snap.index.role.get(st.role) ?? []).filter(
        (n) => n.name === st.name && (st.section === undefined || n.section === st.section),
      );
    case 'native':
      return snap.nodes.filter((n) => n.el.getAttribute(ATTR.path) === st.path);
    case 'visual': {
      if (st.hash) {
        const byHash = snap.nodes.filter((n) => n.el.getAttribute(ATTR.hash) === st.hash);
        if (byHash.length) return byHash;
      }
      if (!st.text) return [];
      const same = snap.nodes.filter((n) => n.tag === st.tag && n.text.slice(0, 80) === st.text);
      if (!st.box || same.length <= 1) return same;
      const b = st.box;
      const near = same
        .filter((n) => n.box)
        .map((n) => ({ n, d: Math.hypot(n.box!.x - b.x, n.box!.y - b.y) }))
        .filter((x) => x.d < 40)
        .sort((x, y) => x.d - y.d);
      // The closest one wins when it is clearly closer than the next.
      return near.length && (near.length === 1 || near[0].d < near[1].d) ? [near[0].n] : [];
    }
    case 'structure':
      try {
        return [...snap.doc.querySelectorAll(st.path)].map((e) => snap.byEl.get(e)!).filter(Boolean);
      } catch {
        return [];
      }
  }
}

/** Find an element of an older snapshot in a newer one. Reports which strategy matched. */
export function replay(snap: Snapshot, id: Identity): { ref: string; strategy: Strategy['kind'] } {
  for (const st of id.strategies) {
    const hits = find(snap, st);
    if (hits.length === 1) return { ref: hits[0].ref, strategy: st.kind };
  }
  throw new PbError('E_STALE_REF', `element ${id.ref} is no longer on the page`, {
    fix: 'take a new snapshot and describe the element again',
  });
}
