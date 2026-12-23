// What the words-first locator, and what a control is called by the words near it, ask of a snapshot.
import { drawnAs } from './drawing.ts';
import type { SNode, SnapshotFile } from './model.ts';
import { roleOf } from './roles.ts';
import { wordsUnseen } from './stylewords.ts';
import type { WordsEnv } from './wordsfirst.ts';

/** A snapshot, as far as it is asked. */
interface Tree {
  doc: Document;
  file: SnapshotFile;
  byEl: Map<Element, SNode>;
}

/** The words-first locator's view of a snapshot: its boxes, levels and roles. */
export function snapshotWordsEnv(snap: Tree, typeSet?: Set<SNode>): WordsEnv {
  const box = (el: Element) => {
    const b = snap.byEl.get(el)?.box;
    return b
      ? { left: b.x, top: b.y, right: b.x + b.w, bottom: b.y + b.h, width: b.w, height: b.h }
      : undefined;
  };
  const shown = (el: Element) => {
    for (let e: Element | null = el; e; e = e.parentElement) {
      const n = snap.byEl.get(e);
      if (n) return n.level !== 'hidden';
    }
    return true;
  };
  // The words a person reads, and of a control those the capture says it shows (data-pb-shown).
  const inked = (t: Text) => {
    if (t.parentElement && wordsUnseen(t.parentElement)) return false;
    for (let e: Element | null = t.parentElement; e; e = e.parentElement) {
      const w = e.getAttribute('data-pb-shown');
      if (w !== null) return w.replace(/\s+/g, ' ').includes(t.data.replace(/\s+/g, ' ').trim());
    }
    return true;
  };
  return {
    roots: [snap.doc],
    box,
    shown,
    inked,
    roleOf: (el) => snap.byEl.get(el)?.role ?? roleOf(el),
    drawnAs,
    // A name it has from words beside it says no more than they do.
    ...(snap.file.kind === 'browser'
      ? {}
      : { called: (el: Element) => (snap.byEl.get(el)?.label?.near ? undefined : snap.byEl.get(el)?.name) }),
    ...(typeSet
      ? {
          isType: (el: Element) => {
            const n = snap.byEl.get(el);
            return !!n && typeSet.has(n);
          },
        }
      : {}),
  };
}
