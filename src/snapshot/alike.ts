// How alike two pages are: the one comparison of a page kept on purpose (a screen block's, a
// clip's, a Frozen Page check's) with the page now. Each side is a frame and, where one was kept, a
// picture of the window. A page's meaning is what a person sees of its controls and key text, in
// page order; its picture is compared by structural similarity at a small size. Both together weigh
// the meaning seven tenths and the picture three tenths; either alone stands for the whole.
// Whether one element is the same one as before is the other question, answered by `same.ts`.
import { decodePng, type Image, ssim } from '../select/index.ts';
import type { SnapshotFile } from './model.ts';
import { Snapshot } from './snapshot.ts';

/** One side of a comparison: the page's frame and a picture of its window, either may be missing. */
interface PageSide {
  frame?: SnapshotFile;
  /** A PNG, or one decoded already. */
  picture?: Uint8Array | Image;
}

/** How alike two pages are, in parts (each 0 to 1), with what the meaning lost and gained. */
interface Likeness {
  score: number;
  /** By meaning: the same controls and key text, in roughly the same order. */
  structure?: number;
  /** By picture. */
  picture?: number;
  /** Controls and key text of the first page the second lacks, as a person reads them. */
  missing: string[];
  /** Controls and key text the second page has and the first lacks. */
  added: string[];
}

/** The meaning's share of the score when both parts are known. */
const MEANING_WEIGHT = 0.7;

/** The roles that make up what a page means: its controls, headings, pictures and tables. */
const MEANING = new Set([
  'button',
  'link',
  'textbox',
  'searchbox',
  'combobox',
  'listbox',
  'checkbox',
  'radio',
  'switch',
  'slider',
  'spinbutton',
  'tab',
  'menuitem',
  'heading',
  'img',
  'table',
]);

interface Item {
  role: string;
  name: string;
}

/** What a frame means: what a person sees of its controls and key text, in page order. */
function meaningOf(frame: SnapshotFile): Item[] {
  return new Snapshot(frame).nodes
    .filter((n) => n.level === 'visible' && MEANING.has(n.role))
    .map((n) => ({ role: n.role, name: n.name.replace(/\s+/g, ' ').trim().slice(0, 80) }));
}

const keyOf = (i: Item) => `${i.role}|${i.name.toLowerCase()}`;

/** By meaning: twice the longest common run of items over both lengths. Class names, ids and other attributes play no part. */
function byMeaning(a: Item[], b: Item[]): { score: number; missing: string[]; added: string[] } {
  const x = a.map(keyOf);
  const y = b.map(keyOf);
  if (!x.length && !y.length) return { score: 1, missing: [], added: [] };
  const dp: number[][] = Array.from({ length: x.length + 1 }, () => new Array<number>(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      dp[i][j] = x[i] === y[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const ys = new Set(y);
  const xs = new Set(x);
  // Shown as written on the page, not as compared.
  const shownAs = new Map<string, string>();
  for (const i of [...a, ...b])
    if (!shownAs.has(keyOf(i))) shownAs.set(keyOf(i), i.name ? `${i.role} "${i.name}"` : i.role);
  const show = (k: string) => shownAs.get(k) ?? k;
  return {
    score: (2 * dp[0][0]) / (x.length + y.length),
    missing: [...new Set(x.filter((k) => !ys.has(k)))].map(show),
    added: [...new Set(y.filter((k) => !xs.has(k)))].map(show),
  };
}

const imageOf = (p: Uint8Array | Image): Image | undefined => {
  if ('width' in p) return p;
  try {
    return decodePng(p);
  } catch {
    return undefined;
  }
};

/** How alike page `b` is to page `a`: by meaning where both have a frame, by picture where both have one. */
export function howAlike(a: PageSide, b: PageSide): Likeness {
  const m = a.frame && b.frame ? byMeaning(meaningOf(a.frame), meaningOf(b.frame)) : undefined;
  const pa = a.picture && imageOf(a.picture);
  const pb = b.picture && imageOf(b.picture);
  const picture = pa && pb ? ssim(pa, pb) : undefined;
  const structure = m?.score;
  const score =
    structure !== undefined && picture !== undefined
      ? structure * MEANING_WEIGHT + picture * (1 - MEANING_WEIGHT)
      : (structure ?? picture ?? 0);
  return {
    score,
    ...(structure !== undefined ? { structure } : {}),
    ...(picture !== undefined ? { picture } : {}),
    missing: m?.missing ?? [],
    added: m?.added ?? [],
  };
}

/** A likeness as a person reads it: `the page is 72% alike to <what> (structure 80%, picture 53%)`. */
export function likenessLine(l: Likeness, what: string): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const parts = [
    l.structure !== undefined ? `structure ${pct(l.structure)}` : undefined,
    l.picture !== undefined ? `picture ${pct(l.picture)}` : undefined,
  ].filter(Boolean);
  return `the page is ${pct(l.score)} alike to ${what}${parts.length ? ` (${parts.join(', ')})` : ''}`;
}

/** What a failed likeness names: the controls and key text missing and new. */
export function likenessChanges(l: Likeness): string {
  return `${l.missing.length ? `; missing: ${l.missing.slice(0, 8).join(', ')}` : ''}${
    l.added.length ? `; new: ${l.added.slice(0, 8).join(', ')}` : ''
  }`;
}
