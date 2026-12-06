// Finding an element again scores, never takes the first fit (Dan, voice, 2026-12-06 12:24,
// locked; open item 2). Wherever PlayBlocks finds an element again (a redraw during "every", a
// re-render between finding and acting), every candidate is scored on the signature clues and one
// is taken only when it clearly beats the runner-up. A single exact match wins outright. With no
// clear winner the step stops and says so.
//
// Pure functions: the browser side collects signatures in the page (steps/run.ts), the snapshot
// side has its own fingerprint scoring (snapshot/identity.ts) built on the same rule.

/** What is known of one element when it was first found. */
export interface Signature {
  /** The nearest id from the element up to the set's container (IDs inside the item). */
  id: string;
  text: string;
  tag: string;
  name: string;
  /** aria-label. */
  label: string;
  href: string;
  role?: string;
  testid?: string;
  placeholder?: string;
  type?: string;
  /** The text of the row, list item or card around it, less its own text. */
  context?: string;
  /** Its place among the set's matches when the signature was taken. */
  index?: number;
}

export interface Choice {
  /** Index into the candidates, when one was taken. */
  pick?: number;
  /** exact: the only exact match; scored: clear winner; count: lookalikes, the count settles it; gone; ambiguous. */
  how: 'exact' | 'scored' | 'count' | 'gone' | 'ambiguous';
  why: string;
  score?: number;
  margin?: number;
}

/** Lowest score that counts as the element, and the lead the best needs over the runner-up. */
export const REFIND_MIN = 3;
export const REFIND_MARGIN = 1.5;

const FIELDS: (keyof Signature)[] = [
  'id',
  'text',
  'tag',
  'name',
  'label',
  'href',
  'role',
  'testid',
  'placeholder',
  'type',
  'context',
];

/** Same on every clue (the place among the matches aside). */
export function sameSignature(a: Signature, b: Signature): boolean {
  return FIELDS.every((f) => (a[f] ?? '') === (b[f] ?? ''));
}

/** Word overlap of two texts, 0 to 1: the share of the shorter one's words found in the other. */
export function similarText(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const wa = new Set(a.toLowerCase().split(/\W+/).filter(Boolean));
  const wb = new Set(b.toLowerCase().split(/\W+/).filter(Boolean));
  if (!wa.size || !wb.size) return 0;
  let both = 0;
  for (const w of wa) if (wb.has(w)) both++;
  return both / Math.min(wa.size, wb.size);
}

/**
 * How likely a candidate is the element a signature describes. Ids count only when they say
 * something: an id held by several candidates (duplicate ids) or by none of them (generated ids
 * that changed with the redraw) is no clue either way.
 */
export function scoreSignature(want: Signature, c: Signature, now: Signature[]): number {
  let s = 0;
  if (want.id) {
    const holders = now.filter((x) => x.id === want.id).length;
    if (c.id === want.id && holders === 1) s += 5;
    else if (c.id && c.id !== want.id && holders > 0) s -= 2;
  }
  if (want.testid) {
    if (c.testid === want.testid) s += now.filter((x) => x.testid === want.testid).length === 1 ? 4 : 0.5;
    else if (c.testid) s -= 2;
  }
  s += want.text === c.text ? (want.text ? 3 : 0.5) : 2 * similarText(want.text, c.text);
  if (c.tag === want.tag) s += 1;
  else s -= 2;
  if (want.name && c.name === want.name) s += 2;
  if (want.label && c.label === want.label) s += 2;
  if (want.href && c.href === want.href) s += 2;
  if (want.role && c.role === want.role) s += 1;
  if (want.placeholder && c.placeholder === want.placeholder) s += 1;
  if (want.type && c.type === want.type) s += 0.5;
  if (want.context) s += c.context === want.context ? 3 : 2 * similarText(want.context, c.context ?? '');
  if (want.index !== undefined && c.index !== undefined) {
    const d = Math.abs(want.index - c.index);
    s += d === 0 ? 1 : d === 1 ? 0.5 : 0;
  }
  return s;
}

const short = (s: Signature) =>
  `${s.tag.toLowerCase()}${s.id ? `#${s.id}` : ''} "${(s.text || s.label || s.name).slice(0, 40)}"`;

/**
 * Choose which of the elements matching now is the one a signature describes.
 * `todo`: how many of the set are still to do (the count clue: when every candidate is alike and as
 * many are left as are still to do, the done ones went away and page order is right).
 */
export function chooseAgain(want: Signature, now: Signature[], opts: { todo?: number } = {}): Choice {
  if (!now.length) return { how: 'gone', why: 'nothing matches any more' };
  const exact = now.flatMap((c, k) => (sameSignature(want, c) ? [k] : []));
  if (exact.length === 1) return { pick: exact[0], how: 'exact', why: 'the only exact match' };
  // Lookalikes no clue tells apart: only the count can.
  const allAlike = now.every((c) => sameSignature(now[0], c));
  if (allAlike && exact.length === now.length) {
    if (opts.todo !== undefined && now.length === opts.todo)
      return {
        pick: 0,
        how: 'count',
        why: `${now.length} identical elements left and ${opts.todo} still to do: the done ones went away`,
      };
    return {
      how: 'ambiguous',
      why: `${now.length} identical elements match and nothing tells them apart`,
    };
  }
  const ranked = now.map((c, k) => ({ k, s: scoreSignature(want, c, now) })).sort((a, b) => b.s - a.s);
  const [best, next] = ranked;
  const margin = best.s - (next?.s ?? 0);
  const round = (x: number) => Math.round(x * 100) / 100;
  if (best.s < REFIND_MIN)
    return { how: 'gone', why: `no element scores as it (best ${round(best.s)})`, score: round(best.s) };
  if (!next || margin >= REFIND_MARGIN)
    return {
      pick: best.k,
      how: 'scored',
      why: next
        ? `scores ${round(best.s)}, ${round(margin)} ahead of ${short(now[next.k])}`
        : `the only candidate, scores ${round(best.s)}`,
      score: round(best.s),
      margin: round(margin),
    };
  return {
    how: 'ambiguous',
    why: `could be ${short(now[best.k])} (${round(best.s)}) or ${short(now[next.k])} (${round(next.s)})`,
    score: round(best.s),
    margin: round(margin),
  };
}
