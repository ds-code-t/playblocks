// Compare two runs by their step keys. Pure: no files, no browser. The key is file, line and
// sentence hash, so an added step does not shift every later step.
import { createHash } from 'node:crypto';

export interface DiffStep {
  /** file:line:hash, or the step's own id. */
  key: string;
  title: string;
  ok: boolean;
  ms: number;
  err?: string;
  hash?: string;
  def?: string;
}

/** 12 hex characters of the ordered step keys, sentence hashes and definition hashes. */
export function scriptVersion(steps: Pick<DiffStep, 'key' | 'hash' | 'def'>[]): string {
  const body = steps.map((s) => `${s.key}|${s.hash ?? ''}|${s.def ?? ''}`).join('\n');
  return createHash('sha256').update(body).digest('hex').slice(0, 12);
}

/** file and line of a `file:line:hash` key. A key with no line stays whole. */
export function stepPlace(key: string): { file: string; line: string } {
  const parts = key.split(':');
  if (parts.length >= 3 && /^\d+$/.test(parts[parts.length - 2] ?? ''))
    return { file: parts.slice(0, -2).join(':'), line: parts[parts.length - 2] ?? '' };
  return { file: key, line: '' };
}

export interface Aligned {
  /** Indexes into the two lists, in order. */
  matched: { a: number; b: number }[];
  onlyA: number[];
  onlyB: number[];
}

/** Longest common subsequence on the step key. */
export function align(a: { key: string }[], b: { key: string }[]): Aligned {
  const n = a.length;
  const m = b.length;
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      L[i][j] = a[i].key === b[j].key ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j] ?? 0, L[i][j + 1] ?? 0);
  const matched: { a: number; b: number }[] = [];
  const onlyA: number[] = [];
  const onlyB: number[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i].key === b[j].key) {
      matched.push({ a: i, b: j });
      i++;
      j++;
    } else if ((L[i + 1]?.[j] ?? 0) >= (L[i]?.[j + 1] ?? 0)) onlyA.push(i++);
    else onlyB.push(j++);
  }
  while (i < n) onlyA.push(i++);
  while (j < m) onlyB.push(j++);
  return { matched, onlyA, onlyB };
}

/**
 * A duration differs when the gap is more than `margin` milliseconds and more than half the
 * shorter one. A short step's noise stays quiet; a long step's real slowdown still shows.
 */
export function durationApart(a: number, b: number, margin = 50): boolean {
  const gap = Math.abs(a - b);
  return gap > margin && gap > 0.5 * Math.min(a, b);
}

export interface Divergence {
  versionA: string;
  versionB: string;
  otherDefinition: boolean;
  /** Titles whose file and line are only in A. */
  added: string[];
  /** Titles whose file and line are only in B. */
  removed: string[];
  /** Same file and line, different key: the sentence changed. */
  changed: string[];
  /** First matched step whose status, error or duration differs. Index is 1-based in A. */
  diverge?: { step: number; title: string; why: 'status' | 'error' | 'duration' };
}

export function diverge(a: DiffStep[], b: DiffStep[], margin = 50): Divergence {
  const versionA = scriptVersion(a);
  const versionB = scriptVersion(b);
  const place = (s: DiffStep) => {
    const p = stepPlace(s.key);
    return p.line ? `${p.file}:${p.line}` : s.key;
  };
  const placesB = new Map<string, DiffStep>();
  for (const s of b) if (!placesB.has(place(s))) placesB.set(place(s), s);
  const placesA = new Set<string>();
  const added: string[] = [];
  const changed: string[] = [];
  for (const s of a) {
    const p = place(s);
    placesA.add(p);
    const other = placesB.get(p);
    if (!other) added.push(s.title);
    else if (other.key !== s.key) changed.push(s.title);
  }
  const removed = b.filter((s) => !placesA.has(place(s))).map((s) => s.title);
  const { matched } = align(a, b);
  let found: Divergence['diverge'];
  for (const pair of matched) {
    const x = a[pair.a];
    const y = b[pair.b];
    const why =
      x.ok !== y.ok
        ? 'status'
        : (x.err ?? '') !== (y.err ?? '')
          ? 'error'
          : durationApart(x.ms, y.ms, margin)
            ? 'duration'
            : undefined;
    if (why) {
      found = { step: pair.a + 1, title: x.title, why };
      break;
    }
  }
  // A side with no hash or definition (a history row) is not another script on that alone.
  // The keys themselves, or hashes both sides recorded, are what make the definitions differ.
  const keysDiffer = a.map((s) => s.key).join('\n') !== b.map((s) => s.key).join('\n');
  const bothRecorded = a.some((s) => s.hash || s.def) && b.some((s) => s.hash || s.def);
  return {
    versionA,
    versionB,
    otherDefinition: keysDiffer || (bothRecorded && versionA !== versionB),
    added,
    removed,
    changed,
    ...(found ? { diverge: found } : {}),
  };
}
