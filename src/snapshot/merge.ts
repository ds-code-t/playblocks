// The merge engine. A capture's tree is the
// spine; every other source hands in records, and this merges them in one place:
//   1. match each record to a node: by native id (ref or native path), then by box overlap;
//   2. resolve each field through the policy table (policy.ts), keeping conflicts as alternatives;
//   3. write provenance on the node: which source won a field (data-pb-from), why it is suspect
//      (data-pb-suspect), how far the boxes disagree (data-pb-residual, 0 = same box, 1 = apart);
//   4. a record no node matches becomes a node of its own under the smallest node that contains
//      it, marked with its source (data-pb-src): structure owns the nodes, pixels and OCR only add
//      what the tree does not have, and never rebuild its hierarchy.
// Pure: no driver, no Playwright; the same input gives the same output.
import { heldRead, holdRead } from './held.ts';
import { ATTR, type Box, type SnapshotFile } from './model.ts';
import { type Candidate, type Field, resolve } from './policy.ts';
import { roleOf } from './roles.ts';
import { addClaim, parseBox, Snapshot } from './snapshot.ts';
import { baseSource, type SourceReport } from './sources.ts';

export interface SourceRecord {
  source: string;
  /** The source's own key for the element. */
  key: string;
  /** A ref or native path that names the same element in the tree, when the source knows it. */
  nativeId?: string;
  role?: string;
  name?: string;
  text?: string;
  value?: string;
  box?: Box;
}

interface MergeResult {
  file: SnapshotFile;
  matched: number;
  added: number;
  conflicts: number;
}

/** Box overlap: intersection over union, 0 when apart. */
export function iou(a: Box, b: Box): number {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  const i = x * y;
  const u = a.w * a.h + b.w * b.h - i;
  return u > 0 ? i / u : 0;
}

/** Share of `inner` inside `outer`. */
function inside(inner: Box, outer: Box): number {
  const x = Math.max(0, Math.min(inner.x + inner.w, outer.x + outer.w) - Math.max(inner.x, outer.x));
  const y = Math.max(0, Math.min(inner.y + inner.h, outer.y + outer.h) - Math.max(inner.y, outer.y));
  return inner.w * inner.h > 0 ? (x * y) / (inner.w * inner.h) : 0;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

function nameOfEl(el: Element): string {
  return (el.getAttribute('aria-label') ?? '').trim() || (el.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function mergeRecords(
  file: SnapshotFile,
  records: SourceRecord[],
  report?: SourceReport,
): MergeResult {
  // The snapshot's own parse: every element carries the ref the snapshot gives it, so records that
  // name a ref find it even in markup that had no refs written.
  const doc = new Snapshot(file).doc;
  const base = baseSource(file.kind, file.sources);
  const els = [...doc.querySelectorAll(`[${ATTR.box}]`)].map((el) => ({
    el,
    box: parseBox(el.getAttribute(ATTR.box))!,
  }));
  const byId = new Map<string, Element>();
  for (const el of doc.querySelectorAll(`[${ATTR.id}],[${ATTR.path}]`)) {
    const id = el.getAttribute(ATTR.id);
    const path = el.getAttribute(ATTR.path);
    if (id) byId.set(id, el);
    if (path && !byId.has(path)) byId.set(path, el);
  }
  let matched = 0;
  let added = 0;
  let conflicts = 0;
  for (const r of records) {
    let el = r.nativeId ? byId.get(r.nativeId) : undefined;
    if (!el && r.box) {
      let best: { el: Element; s: number; area: number } | undefined;
      for (const e of els) {
        if (e.el.tagName === 'HTML' || e.el.tagName === 'BODY') continue;
        const s = iou(e.box, r.box);
        const area = e.box.w * e.box.h;
        if (s >= 0.5 && (!best || s > best.s + 0.05 || (Math.abs(s - best.s) <= 0.05 && area < best.area)))
          best = { el: e.el, s, area };
      }
      el = best?.el;
    }
    if (!el) {
      if (r.box && (r.name || r.text)) {
        addNode(doc, els, r);
        added++;
      }
      continue;
    }
    matched++;
    const from = new Map<string, string>(
      (el.getAttribute('data-pb-from') ?? '')
        .split(';')
        .filter(Boolean)
        .map((p) => p.split('=') as [string, string]),
    );
    const suspect = new Set((el.getAttribute('data-pb-suspect') ?? '').split(' ').filter(Boolean));
    const alts: Record<string, Candidate[]> = JSON.parse(el.getAttribute('data-pb-alt') ?? '{}');
    const have: Partial<Record<Field, unknown>> = {
      role: el.getAttribute('role') ?? roleOf(el),
      name: nameOfEl(el),
      value: el.getAttribute(ATTR.value) ?? undefined,
      box: parseBox(el.getAttribute(ATTR.box)),
    };
    for (const f of ['role', 'name', 'value', 'box'] as const) {
      const theirs = r[f];
      if (theirs === undefined) continue;
      // Every source's word is kept: the tree's own value the first time, then this source's.
      const claims = JSON.parse(el.getAttribute(ATTR.claims) ?? '{}');
      if (!claims[f] && have[f] !== undefined && have[f] !== '')
        addClaim(el, f, from.get(f) ?? base, have[f]);
      addClaim(el, f, r.source, theirs);
      const res = resolve(f, [
        { source: from.get(f) ?? base, value: have[f] },
        { source: r.source, value: theirs },
      ]);
      if (f === 'box') {
        const b = have.box as Box | undefined;
        if (b && r.box) {
          const residual = r2(1 - iou(b, r.box));
          const was = Number(el.getAttribute('data-pb-residual') ?? 0);
          if (residual > was) el.setAttribute('data-pb-residual', String(residual));
          if (residual > 0.5) suspect.add('box');
        }
        continue; // the tree's box stays: structure owns geometry; the residual records the gap
      }
      if (res.conflict) {
        conflicts++;
        suspect.add(f);
        alts[f] = res.alternatives!;
      }
      if (res.from && res.from !== (from.get(f) ?? base) && !sameish(have[f], res.value)) {
        from.set(f, res.from);
        if (f === 'name') el.setAttribute('aria-label', String(res.value));
        if (f === 'role') el.setAttribute('role', String(res.value));
        if (f === 'value') {
          el.setAttribute(ATTR.value, String(res.value));
          el.removeAttribute(ATTR.valueLength);
          el.removeAttribute(ATTR.valueHash);
        }
      }
    }
    if (from.size) el.setAttribute('data-pb-from', [...from].map(([k, v]) => `${k}=${v}`).join(';'));
    if (suspect.size) el.setAttribute('data-pb-suspect', [...suspect].join(' '));
    if (Object.keys(alts).length) el.setAttribute('data-pb-alt', JSON.stringify(alts));
  }
  const out: SnapshotFile = {
    ...file,
    html: /<html[\s>]/i.test(file.html) ? doc.documentElement.outerHTML : doc.body.innerHTML,
    sources: [...(file.sources ?? []), ...(report ? [report] : [])],
  };
  return { file: holdRead(out, heldRead(file)), matched, added, conflicts };
}

function sameish(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function addNode(doc: Document, els: { el: Element; box: Box }[], r: SourceRecord): void {
  // The smallest node that holds the record's box is its parent.
  let parent: Element = doc.body ?? doc.documentElement;
  let area = Number.POSITIVE_INFINITY;
  for (const e of els) {
    const a = e.box.w * e.box.h;
    if (a < area && inside(r.box!, e.box) >= 0.9) {
      parent = e.el;
      area = a;
    }
  }
  const n = doc.createElement('pb-found');
  // A ref of its own, after every ref the snapshot has, so a driver can be told where it is.
  let max = 0;
  for (const e of doc.querySelectorAll(`[${ATTR.id}]`)) {
    const m = /^n(\d+)$/.exec(e.getAttribute(ATTR.id) ?? '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  n.setAttribute(ATTR.id, `n${max + 1}`);
  if (r.role) n.setAttribute('role', r.role);
  if (r.name) n.setAttribute('aria-label', r.name);
  n.setAttribute(ATTR.box, `${r.box!.x},${r.box!.y},${r.box!.w},${r.box!.h}`);
  n.setAttribute('data-pb-src', r.source);
  for (const f of ['role', 'name', 'text'] as const) if (r[f]) addClaim(n, f, r.source, r[f]);
  // Seen on screen by the source that found it: hit at every test point.
  n.setAttribute(ATTR.hit, '5');
  if (r.text ?? r.name) n.textContent = r.text ?? r.name ?? '';
  parent.appendChild(n);
  els.push({ el: n, box: r.box! });
}
