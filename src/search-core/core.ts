// The search core, decoupled: these functions know nothing about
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
  /** What to know of the words before they are read (`hidden`): said beside the kind. */
  note?: string;
}

/** A hit: the pointer, what kind it is, a few words of context, and how many times in a row. */
interface Hit {
  ptr: string;
  kind: string;
  note?: string;
  ctx: string;
  n?: number;
}

/** A few words either side of a match, from the flat view. */
function context(text: string, got: string, words = 4): string {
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
    if (prev && prev.ctx === ctx && prev.kind === kind && prev.note === it.note) {
      prev.n = (prev.n ?? 1) + 1;
      continue;
    }
    hits.push({ ptr: it.ptr, kind, ...(it.note ? { note: it.note } : {}), ctx });
  }
  return { hits, scanned: items.length, kinds };
}

/** A tree node: its pointer, its own text, attributes, children. */
export interface TreeNode {
  ptr: string;
  text?: string;
  attrs?: Record<string, string>;
  /** What to know of its words before they are read (`hidden`). */
  note?: string;
  children?: TreeNode[];
}

/** The tree as text items (each node's text and attributes), optionally only under one node. */
export function treeItems(root: TreeNode, under?: string, kind = 'tree'): TextItem[] {
  const out: TextItem[] = [];
  const walk = (n: TreeNode, inside: boolean) => {
    const here = inside || !under || n.ptr === under;
    if (here) {
      const text = [n.text ?? '', ...Object.values(n.attrs ?? {})].filter(Boolean).join(' | ');
      if (text) out.push({ ptr: n.ptr, text, kind, ...(n.note ? { note: n.note } : {}) });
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
  note?: string;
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
      .map(({ ptr, text, kind, note }) => ({
        ptr,
        text,
        ...(kind ? { kind } : {}),
        ...(note ? { note } : {}),
      })),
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

/** One value a dot: its grey level, or one colour of it. */
interface Plane {
  width: number;
  height: number;
  v: Float64Array;
}

function grey(p: Img): Plane {
  const v = new Float64Array(p.width * p.height);
  for (let i = 0; i < v.length; i++)
    v[i] = 0.299 * p.data[i * 4] + 0.587 * p.data[i * 4 + 1] + 0.114 * p.data[i * 4 + 2];
  return { width: p.width, height: p.height, v };
}

/** A plane k times smaller each way, each dot the mean of those it stands for. */
function shrunk(p: Plane, k: number): Plane {
  if (k === 1) return p;
  const width = Math.floor(p.width / k);
  const height = Math.floor(p.height / k);
  const v = new Float64Array(width * height);
  for (let y = 0; y < height * k; y++)
    for (let x = 0; x < width * k; x++)
      v[Math.floor(y / k) * width + Math.floor(x / k)] += p.v[y * p.width + x] / (k * k);
  return { width, height, v };
}

/** The sums over every box from the top left corner, of the values and of their squares. */
function sumsOf(p: Plane): { at: (y: number, x: number, h: number, w: number) => [number, number] } {
  const row = p.width + 1;
  const one = new Float64Array(row * (p.height + 1));
  const two = new Float64Array(one.length);
  for (let y = 0; y < p.height; y++) {
    let a = 0;
    let b = 0;
    for (let x = 0; x < p.width; x++) {
      const d = p.v[y * p.width + x];
      a += d;
      b += d * d;
      one[(y + 1) * row + x + 1] = one[y * row + x + 1] + a;
      two[(y + 1) * row + x + 1] = two[y * row + x + 1] + b;
    }
  }
  const box = (s: Float64Array, y: number, x: number, h: number, w: number) =>
    s[(y + h) * row + x + w] - s[y * row + x + w] - s[(y + h) * row + x] + s[y * row + x];
  return { at: (y, x, h, w) => [box(one, y, x, h, w), box(two, y, x, h, w)] };
}

/** How alike a template and a place of a plane are, by normalised correlation; a place all of one shade is not. */
function likenessIn(p: Plane, t: Plane): (x: number, y: number) => number {
  const n = t.v.length;
  let mean = 0;
  for (const d of t.v) mean += d / n;
  const own = t.v.map((d) => d - mean);
  let tv = 0;
  for (const d of own) tv += d * d;
  const sums = sumsOf(p);
  return (x, y) => {
    const [one, two] = sums.at(y, x, t.height, t.width);
    const pv = two - (one * one) / n;
    // Under one shade of 256 from its mean, a place shows nothing (and is most of a page).
    if (pv <= n || !tv) return 0;
    let num = 0;
    for (let j = 0; j < t.height; j++) {
      const o = (y + j) * p.width + x;
      const r = j * t.width;
      for (let i = 0; i < t.width; i++) num += p.v[o + i] * own[r + i];
    }
    return num / Math.sqrt(pv * tv);
  };
}

/**
 * How alike a template's colours are to a place's, whatever their shade: a red sign is not its grey twin.
 * A template with no colour asks for none.
 */
function colourLikeness(img: Img, t: Img, x: number, y: number): number {
  let own = 0;
  let there = 0;
  let both = 0;
  for (let j = 0; j < t.height; j++)
    for (let i = 0; i < t.width; i++) {
      const a = ((y + j) * img.width + x + i) * 4;
      const b = (j * t.width + i) * 4;
      // What red and blue have over green: nothing of a grey.
      for (const c of [0, 2]) {
        const p = img.data[a + c] - img.data[a + 1];
        const q = t.data[b + c] - t.data[b + 1];
        there += p * p;
        own += q * q;
        both += p * q;
      }
    }
  const n = t.width * t.height;
  if (own <= n) return 1;
  return there <= own / 100 ? 0 : both / Math.sqrt(own * there);
}

/** The share of two boxes that both cover. */
function overlap(a: Box, b: Box): number {
  const x = Math.max(a[0], b[0]);
  const y = Math.max(a[1], b[1]);
  const r = Math.min(a[0] + a[2], b[0] + b[2]);
  const bo = Math.min(a[1] + a[3], b[1] + b[3]);
  const inter = Math.max(0, r - x) * Math.max(0, bo - y);
  const union = a[2] * a[3] + b[2] * b[3] - inter;
  return union > 0 ? inter / union : 0;
}

/** Hits best first; of those that lie over each other, the best alone. */
function apart<T extends { box: Box; score: number }>(hits: T[]): T[] {
  const kept: T[] = [];
  for (const hit of hits.sort((a, b) => b.score - a.score))
    if (!kept.some((k) => overlap(k.box, hit.box) > 0.5)) kept.push(hit);
  return kept;
}

/** What is looked for first: the template and the picture shrunk so that its short side is 8, by 4 at most. */
const COARSE = { side: 8, by: 4 };

/**
 * Every place the template matches, best score first: by its shades and by its colours, the lower of the
 * two. Every dot is a place it may start at: it is looked for in a shrunk picture first, then beside
 * each place that may be it. Overlapping hits keep the stronger one. Boxes and scores only.
 */
export function matchesInImage(
  img: Img,
  template: Img,
  regions?: Box[],
  likeness = 0.8,
): { box: Box; score: number }[] {
  const { width, height } = template;
  const t = grey(template);
  const k = Math.max(1, Math.min(COARSE.by, Math.floor(Math.min(width, height) / COARSE.side)));
  const found: { box: Box; score: number }[] = [];
  for (const r of regions ?? [[0, 0, img.width, img.height] as Box]) {
    const part = cropImg(img, r);
    if (part.width < width || part.height < height) continue;
    const g = grey(part);
    const alike = likenessIn(g, t);
    const take = (x: number, y: number) => {
      const shade = alike(x, y);
      if (shade < likeness) return;
      const score = Math.min(shade, colourLikeness(part, template, x, y));
      if (score >= likeness)
        found.push({ box: [x + Math.max(0, r[0]), y + Math.max(0, r[1]), width, height], score });
    };
    const small = shrunk(g, k);
    const sign = shrunk(t, k);
    const near = likenessIn(small, sign);
    const maybe: { box: Box; score: number }[] = [];
    for (let y = 0; y + sign.height <= small.height; y++)
      for (let x = 0; x + sign.width <= small.width; x++)
        if (k === 1) take(x, y);
        else {
          // Half a dot of the shrunk picture off, the same thing is somewhat less like itself.
          const score = near(x, y);
          if (score >= likeness - 0.3) maybe.push({ box: [x * k, y * k, width, height], score });
        }
    for (const { box } of apart(maybe))
      for (let y = Math.max(0, box[1] - k); y <= Math.min(part.height - height, box[1] + k); y++)
        for (let x = Math.max(0, box[0] - k); x <= Math.min(part.width - width, box[0] + k); x++) take(x, y);
  }
  return apart(found);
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
    ...r.hits.map(
      (h) => `${h.ptr} ${h.kind}${h.note ? `, ${h.note}` : ''}${h.n ? ` ×${h.n}` : ''}: …${h.ctx}…`,
    ),
  ];
}
