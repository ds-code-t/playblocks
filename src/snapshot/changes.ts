// A frame kept as changes: the one writer (`changesOf`) and the one reader (`withChanges`) of what
// differs between two frames of a page, element by element. An element is its ref, which a capture
// from outside makes from the live element (DevTools' backend node id), so the same element has the
// same ref while it lives. Each element is kept as: its parent, the element before it among its
// parent's elements, its start tag (its box written relative to the nearest boxed element around
// it, so a row added above or a scroll moves few of them), the text just before it, the text after
// its last child, and whether it closes. Two frames differ by the elements whose record differs, the
// elements added and the refs gone, and by the frame's other facts (the window, the address, the
// drawing), kept whole.
//
// Changes are written only when reading them back gives the very same frame, byte for byte;
// anything else (markup the tokenizer does not take apart, an element without a ref, a box written
// with more than one decimal) has no changes, and the frame is kept whole.
import type { SnapshotFile } from './model.ts';

/** One element of a frame. */
interface Rec {
  /** Its parent's ref ('' for the root). */
  p: string;
  /** The element before it among its parent's elements ('' for the first). */
  a: string;
  /** Its start tag, its box relative to the nearest boxed element around it. */
  o: string;
  /** The text just before it, after its previous sibling or its parent's start tag. */
  l?: string;
  /** The text after its last child element (or all its text, when it has no child element). */
  z?: string;
  /** It has no end tag (a void element). */
  v?: 1;
}

/** What differs between a frame and the one before it. */
export interface FrameChanges {
  /** Elements added or changed, by ref. */
  set: Record<string, Rec>;
  /** Refs gone. */
  gone: string[];
  /** The frame without its markup (the window, the address, the drawing …), whole. */
  top: Omit<SnapshotFile, 'html'>;
  /** Text before the root element. */
  lead?: string;
}

const REF_ATTR = / data-pb-id="([^"]+)"/;
const BOX_ATTR = / data-pb-box="([^"]*)"/;

/** The markup's tags and texts, in order. */
function tokens(html: string): { tag?: string; text?: string }[] | undefined {
  const out: { tag?: string; text?: string }[] = [];
  let i = 0;
  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt < 0) {
      out.push({ text: html.slice(i) });
      break;
    }
    if (lt > i) out.push({ text: html.slice(i, lt) });
    if (!/[a-zA-Z/]/.test(html[lt + 1] ?? '')) return undefined;
    // A tag ends at the first `>` outside double quotes.
    let j = lt + 1;
    let quoted = false;
    for (; j < html.length; j++) {
      const c = html[j];
      if (c === '"') quoted = !quoted;
      else if (c === '>' && !quoted) break;
    }
    if (j >= html.length) return undefined;
    out.push({ tag: html.slice(lt, j + 1) });
    i = j + 1;
  }
  return out;
}

const VOID = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const tagName = (t: string) => /^<\/?([a-zA-Z][\w:-]*)/.exec(t)?.[1].toLowerCase() ?? '';
const r1 = (x: number) => Math.round(x * 10) / 10;

type Box = [number, number, number, number];
const boxOf = (open: string): Box | undefined => {
  const m = BOX_ATTR.exec(open);
  if (!m) return undefined;
  const v = m[1].split(',').map(Number);
  return v.length === 4 && v.every((n) => Number.isFinite(n)) ? (v as Box) : undefined;
};

/** A frame's markup as its elements by ref, in document order; undefined when it cannot be taken apart. */
function recordsOf(html: string): { recs: Map<string, Rec>; lead: string } | undefined {
  const toks = tokens(html);
  if (!toks) return undefined;
  const recs = new Map<string, Rec>();
  // The open elements: ref, tag, its absolute box (or the nearest one around it), its last child.
  const stack: { ref: string; tag: string; box?: Box; last: string; rec: Rec }[] = [];
  let lead = '';
  let pending = '';
  for (const t of toks) {
    if (t.text !== undefined) {
      pending += t.text;
      continue;
    }
    const tag = t.tag as string;
    if (tag.startsWith('</')) {
      const top = stack.pop();
      if (!top || top.tag !== tagName(tag)) return undefined;
      if (pending) top.rec.z = pending;
      pending = '';
      continue;
    }
    const ref = REF_ATTR.exec(tag)?.[1];
    if (!ref || recs.has(ref)) return undefined;
    const parent = stack.at(-1);
    if (!parent && recs.size) return undefined;
    const box = boxOf(tag);
    const around = parent?.box;
    let o = tag;
    if (box && around) {
      const rel = [r1(box[0] - around[0]), r1(box[1] - around[1]), box[2], box[3]];
      o = tag.replace(BOX_ATTR, ` data-pb-box="${rel.join(',')}"`);
    }
    const rec: Rec = { p: parent?.ref ?? '', a: parent?.last ?? '', o };
    if (pending) {
      if (parent) rec.l = pending;
      else lead = pending;
    }
    pending = '';
    recs.set(ref, rec);
    if (parent) parent.last = ref;
    const name = tagName(tag);
    if (VOID.has(name) || tag.endsWith('/>')) {
      rec.v = 1;
      continue;
    }
    stack.push({ ref, tag: name, box: box ?? around, last: '', rec });
  }
  if (stack.length || pending) return undefined;
  return { recs, lead };
}

/** The markup of elements by ref. */
function markupOf(recs: Map<string, Rec>, lead: string): string | undefined {
  const kids = new Map<string, Map<string, string>>();
  for (const [ref, r] of recs) {
    let m = kids.get(r.p);
    if (!m) kids.set(r.p, (m = new Map()));
    if (m.has(r.a)) return undefined;
    m.set(r.a, ref);
  }
  const out: string[] = [lead];
  const root = kids.get('')?.get('');
  if (!root) return undefined;
  // Depth first, iteratively: a deep page does not overflow the stack.
  const work: (string | { ref: string; around?: Box })[] = [{ ref: root }];
  let n = 0;
  while (work.length) {
    const w = work.pop() as string | { ref: string; around?: Box };
    if (typeof w === 'string') {
      out.push(w);
      continue;
    }
    const r = recs.get(w.ref) as Rec;
    n++;
    if (r.l) out.push(r.l);
    let o = r.o;
    let box = w.around;
    const rel = boxOf(o);
    if (rel) {
      const abs: Box = w.around ? [r1(w.around[0] + rel[0]), r1(w.around[1] + rel[1]), rel[2], rel[3]] : rel;
      if (w.around) o = o.replace(BOX_ATTR, ` data-pb-box="${abs.join(',')}"`);
      box = abs;
    }
    out.push(o);
    if (r.v) continue;
    const after: (string | { ref: string; around?: Box })[] = [];
    const m = kids.get(w.ref);
    for (let k = m?.get(''); k; k = m?.get(k)) after.push({ ref: k, around: box });
    after.push(`${r.z ?? ''}</${tagName(r.o)}>`);
    for (let i = after.length - 1; i >= 0; i--) work.push(after[i]);
  }
  return n === recs.size ? out.join('') : undefined;
}

const same = (a: Rec, b: Rec) =>
  a.p === b.p && a.a === b.a && a.o === b.o && a.l === b.l && a.z === b.z && a.v === b.v;

/** Elements by ref of a frame's markup, kept for the next comparison (taking markup apart is the cost). */
const taken = new WeakMap<SnapshotFile, { recs: Map<string, Rec>; lead: string } | null>();
function recordsOfFrame(f: SnapshotFile): { recs: Map<string, Rec>; lead: string } | undefined {
  let r = taken.get(f);
  if (r === undefined) {
    const got = recordsOf(f.html);
    // Only markup that reads back the same is taken apart.
    r = got && markupOf(got.recs, got.lead) === f.html ? got : null;
    taken.set(f, r);
  }
  return r ?? undefined;
}

/** What differs from `before` to `after`, or undefined when either cannot be kept as changes. */
export function changesOf(before: SnapshotFile, after: SnapshotFile): FrameChanges | undefined {
  const a = recordsOfFrame(before);
  const b = recordsOfFrame(after);
  if (!a || !b) return undefined;
  const set: Record<string, Rec> = {};
  for (const [ref, r] of b.recs) {
    const was = a.recs.get(ref);
    if (!was || !same(was, r)) set[ref] = r;
  }
  const gone = [...a.recs.keys()].filter((ref) => !b.recs.has(ref));
  const { html: _html, ...top } = after;
  return { set, gone, top, ...(b.lead ? { lead: b.lead } : {}) };
}

/** The frame `changes` make of `before`; undefined when they do not fit it. */
export function withChanges(before: SnapshotFile, changes: FrameChanges): SnapshotFile | undefined {
  const a = recordsOfFrame(before);
  if (!a) return undefined;
  const recs = new Map(a.recs);
  for (const ref of changes.gone) recs.delete(ref);
  for (const [ref, r] of Object.entries(changes.set)) recs.set(ref, r);
  const html = markupOf(recs, changes.lead ?? '');
  if (html === undefined) return undefined;
  // The markup goes where a frame keeps it, after the window, so the frame reads back byte for byte.
  const out = {} as Record<string, unknown>;
  for (const [k, v] of Object.entries(changes.top)) {
    out[k] = v;
    if (k === 'viewport') out.html = html;
  }
  if (!('html' in out)) out.html = html;
  taken.set(out as unknown as SnapshotFile, { recs, lead: changes.lead ?? '' });
  return out as unknown as SnapshotFile;
}

/** The refs a frame's changes add, change and remove, against the frame before. */
export function changedRefs(
  before: SnapshotFile,
  after: SnapshotFile,
): { added: string[]; changed: string[]; gone: string[]; moved: string[] } | undefined {
  const c = changesOf(before, after);
  const a = recordsOfFrame(before);
  if (!c || !a) return undefined;
  const added: string[] = [];
  const changed: string[] = [];
  const moved: string[] = [];
  for (const [ref, r] of Object.entries(c.set)) {
    const was = a.recs.get(ref);
    if (!was) added.push(ref);
    else if (was.p !== r.p) moved.push(ref);
    else if (was.o !== r.o || was.z !== r.z || was.l !== r.l) changed.push(ref);
  }
  return { added, changed, gone: c.gone, moved };
}
