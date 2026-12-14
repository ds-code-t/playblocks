// The search core, decoupled (Dan, voice, 2026-12-06 14:46): these functions know nothing about
// snapshots, logs or screens. They take four generic inputs, each item carrying its own pointer:
//   text     lines of text;
//   tree     nodes with text, attributes and children;
//   sequence timestamped entries (timelines and ranges);
//   image    pixels, with optional regions.
// Thin adapters (adapters.ts) turn each source into these inputs; thin wrappers (ops.ts and the
// log tools) expose source-specific tools on top. Tested with plain inputs (generic.test.ts).

/** The flat view of a text: lower case, diacritics, punctuation and whitespace folded. */
export function flat(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

/**
 * The matcher for a query: "double quotes keep case", 'single quotes ignore case', /regex/ on the
 * raw text; plain words match the flat view as a substring ("error" inside "TimeoutError", "cafe"
 * in "Café"). Returns what matched, or undefined.
 */
export function matcherOf(q: string): (raw: string) => string | undefined {
  const t = q.trim();
  const rx = /^\/(.+)\/([a-z]*)$/s.exec(t);
  if (rx) {
    const re = new RegExp(rx[1], rx[2].replace('g', ''));
    return (s) => re.exec(s)?.[0];
  }
  if (t.length > 1 && t.startsWith('"') && t.endsWith('"')) {
    const w = t.slice(1, -1);
    return (s) => (s.includes(w) ? w : undefined);
  }
  if (t.length > 1 && t.startsWith("'") && t.endsWith("'")) {
    const w = t.slice(1, -1).toLowerCase();
    return (s) => {
      const k = s.toLowerCase().indexOf(w);
      return k < 0 ? undefined : s.slice(k, k + w.length);
    };
  }
  const want = flat(t);
  return (raw) => {
    const f = flat(raw);
    const k = f.indexOf(want);
    return k < 0 ? undefined : f.slice(k, k + want.length);
  };
}

/** A line of text with its pointer. */
export interface TextItem {
  ptr: string;
  text: string;
  /** Free label for grouping hits (where the line came from). */
  kind?: string;
}

/** A hit: the pointer, what kind it is, a few words of context, and how many times in a row. */
export interface Hit {
  ptr: string;
  kind: string;
  ctx: string;
  n?: number;
}

/** A few words either side of a match, from the flat view. */
export function context(text: string, got: string, words = 4): string {
  const f = flat(text);
  const g = flat(got);
  const k = Math.max(0, f.indexOf(g));
  const before = k ? f.slice(0, k).trim().split(' ').length : 0;
  const all = f.split(' ');
  return all
    .slice(Math.max(0, before - words), before + g.split(' ').length + words)
    .join(' ')
    .slice(0, 120);
}

/** Tier 1 and 2 over text: coarse hits, the same context in a row folded. */
export function searchText(
  items: TextItem[],
  q: string,
): { hits: Hit[]; scanned: number; kinds: Record<string, number> } {
  const m = matcherOf(q);
  const hits: Hit[] = [];
  const kinds: Record<string, number> = {};
  for (const it of items) {
    const got = m(it.text);
    if (!got) continue;
    const kind = it.kind ?? 'text';
    kinds[kind] = (kinds[kind] ?? 0) + 1;
    const ctx = context(it.text, got);
    const prev = hits.at(-1);
    if (prev && prev.ctx === ctx && prev.kind === kind) {
      prev.n = (prev.n ?? 1) + 1;
      continue;
    }
    hits.push({ ptr: it.ptr, kind, ctx });
  }
  return { hits, scanned: items.length, kinds };
}

/** A tree node: its pointer, its own text, attributes, children. */
export interface TreeNode {
  ptr: string;
  text?: string;
  attrs?: Record<string, string>;
  children?: TreeNode[];
}

/** The tree as text items (each node's text and attributes), optionally only under one node. */
export function treeItems(root: TreeNode, under?: string, kind = 'tree'): TextItem[] {
  const out: TextItem[] = [];
  const walk = (n: TreeNode, inside: boolean) => {
    const here = inside || !under || n.ptr === under;
    if (here) {
      const text = [n.text ?? '', ...Object.values(n.attrs ?? {})].filter(Boolean).join(' | ');
      if (text) out.push({ ptr: n.ptr, text, kind });
    }
    for (const c of n.children ?? []) walk(c, here);
  };
  walk(root, false);
  return out;
}

/** A tree search (tier 1 over the whole tree, tier 2 under one node). */
export function searchTree(root: TreeNode, q: string, under?: string): ReturnType<typeof searchText> {
  return searchText(treeItems(root, under), q);
}

/** A timestamped entry. */
export interface SeqItem {
  ptr: string;
  t: number;
  text: string;
  kind?: string;
  /** For ranges by id. */
  id?: number;
}

/** Entries within a time range or an id range. */
export function range(items: SeqItem[], r: { from?: number; to?: number; by?: 't' | 'id' }): SeqItem[] {
  const by = r.by ?? 't';
  return items.filter((x) => {
    const v = by === 't' ? x.t : (x.id ?? Number.NaN);
    return (r.from === undefined || v >= r.from) && (r.to === undefined || v <= r.to);
  });
}

/** A sequence search: within a range, then as text; hits stay in time order. */
export function searchSequence(
  items: SeqItem[],
  q: string,
  r: { from?: number; to?: number; by?: 't' | 'id' } = {},
): ReturnType<typeof searchText> {
  return searchText(
    range(items, r)
      .sort((a, b) => a.t - b.t)
      .map((x) => ({ ptr: x.ptr, text: x.text, ...(x.kind ? { kind: x.kind } : {}) })),
    q,
  );
}

/** An image: RGBA pixels, with optional regions to look in. */
export interface Img {
  width: number;
  height: number;
  data: Uint8Array;
}
export type Box = [number, number, number, number];

export function cropImg(p: Img, b: Box): Img {
  const x0 = Math.max(0, Math.floor(b[0]));
  const y0 = Math.max(0, Math.floor(b[1]));
  const w = Math.max(1, Math.min(p.width - x0, Math.ceil(b[2])));
  const h = Math.max(1, Math.min(p.height - y0, Math.ceil(b[3])));
  const data = new Uint8Array(w * h * 4);
  for (let r = 0; r < h; r++)
    data.set(p.data.subarray(((y0 + r) * p.width + x0) * 4, ((y0 + r) * p.width + x0 + w) * 4), r * w * 4);
  return { width: w, height: h, data };
}

function grey(p: Img): Float64Array {
  const out = new Float64Array(p.width * p.height);
  for (let i = 0; i < out.length; i++)
    out[i] = 0.299 * p.data[i * 4] + 0.587 * p.data[i * 4 + 1] + 0.114 * p.data[i * 4 + 2];
  return out;
}

/**
 * Tier 3 over an image: a template found by normalised correlation, only inside the given regions
 * (never a whole screen unless asked: with no regions, the whole image). Box in the image's pixels.
 */
function overlap(a: Box, b: Box): number {
  const x = Math.max(a[0], b[0]);
  const y = Math.max(a[1], b[1]);
  const r = Math.min(a[0] + a[2], b[0] + b[2]);
  const bo = Math.min(a[1] + a[3], b[1] + b[3]);
  const inter = Math.max(0, r - x) * Math.max(0, bo - y);
  const union = a[2] * a[3] + b[2] * b[3] - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Every place the template matches, best score first. Overlapping hits keep the stronger one.
 * Boxes and scores only.
 */
export function matchesInImage(
  img: Img,
  template: Img,
  regions?: Box[],
  likeness = 0.8,
): { box: Box; score: number }[] {
  const t = grey(template);
  let tm = 0;
  for (const v of t) tm += v;
  tm /= t.length;
  let tv = 0;
  for (let i = 0; i < t.length; i++) {
    t[i] -= tm;
    tv += t[i] * t[i];
  }
  if (!tv) return [];
  const found: { box: Box; score: number }[] = [];
  for (const r of regions ?? [[0, 0, img.width, img.height] as Box]) {
    const part = cropImg(img, r);
    if (part.width < template.width || part.height < template.height) continue;
    const g = grey(part);
    const step = Math.max(1, Math.floor(Math.min(template.width, template.height) / 4));
    for (let y = 0; y + template.height <= part.height; y += step)
      for (let x = 0; x + template.width <= part.width; x += step) {
        let m = 0;
        for (let j = 0; j < template.height; j++)
          for (let i = 0; i < template.width; i++) m += g[(y + j) * part.width + x + i];
        m /= t.length;
        let num = 0;
        let pv = 0;
        for (let j = 0; j < template.height; j++)
          for (let i = 0; i < template.width; i++) {
            const d = g[(y + j) * part.width + x + i] - m;
            num += d * t[j * template.width + i];
            pv += d * d;
          }
        const sc = pv ? num / Math.sqrt(pv * tv) : 0;
        if (sc >= likeness)
          found.push({
            box: [x + Math.max(0, r[0]), y + Math.max(0, r[1]), template.width, template.height],
            score: sc,
          });
      }
  }
  found.sort((a, b) => b.score - a.score);
  const kept: { box: Box; score: number }[] = [];
  for (const hit of found) if (!kept.some((k) => overlap(k.box, hit.box) > 0.5)) kept.push(hit);
  return kept;
}

/**
 * Tier 3 over an image: a template found by normalised correlation, only inside the given regions
 * (never a whole screen unless asked: with no regions, the whole image). Box in the image's pixels.
 */
export function findInImage(
  img: Img,
  template: Img,
  regions?: Box[],
  likeness = 0.8,
): { box: Box; score: number } | undefined {
  return matchesInImage(img, template, regions, likeness)[0];
}

/** Hits as reply lines: a count, then one line per hit with its pointer and context. */
export function hitLines(
  r: { hits: Hit[]; scanned: number; kinds: Record<string, number> },
  q: string,
): string[] {
  const total = r.hits.reduce((a, h) => a + (h.n ?? 1), 0);
  const by = Object.entries(r.kinds)
    .map(([k, v]) => `${k} ${v}`)
    .join(', ');
  return [
    total
      ? `${total} hit${total > 1 ? 's' : ''} for ${q} in ${r.scanned} lines (${by})`
      : `no hit for ${q} in ${r.scanned} lines`,
    ...r.hits.map((h) => `${h.ptr} ${h.kind}${h.n ? ` ×${h.n}` : ''}: …${h.ctx}…`),
  ];
}
