// What a frame's document showed counts as seen only while the frame itself was on show: a payment's
// or a chat's frame that waits out of sight holds texts no person has read. The frame's document
// cannot tell (one from another site knows nothing of the page around it), so the page's observer
// notes when each frame's element came on show and went, and the two are put together here.
import type { KeptEntry, TurnRow } from './observer.ts';

export type Turn = Pick<TurnRow, 't' | 'on'>;

/** Stretches of time, in order. */
export type Spans = [from: number, to: number][];

/** The page's own document, and a frame of which nothing is known: never taken for out of sight. */
export const ALWAYS: Spans = [[-Infinity, Infinity]];

/** When a document was on show: its frame's turns, within the time the document around it was. */
export function spansOf(turns: Turn[], around: Spans = ALWAYS): Spans {
  if (!turns.length) return around;
  const own: Spans = [];
  turns.forEach(({ t, on }, i) => {
    if (on) own.push([i ? t : -Infinity, turns[i + 1]?.t ?? Infinity]);
  });
  return own.flatMap(([from, to]) =>
    around.flatMap(([a, b]): Spans => {
      const both: [number, number] = [Math.max(from, a), Math.min(to, b)];
      return both[0] < both[1] ? [both] : [];
    }),
  );
}

/**
 * What a person could see of what a document noted: an entry counts while its element stood so and the
 * document was on show, and what stood there as the frame came on show appeared at that moment.
 */
export function seenIn(entries: KeptEntry[], spans: Spans): KeptEntry[] {
  if (spans === ALWAYS) return entries;
  // Each entry holds until the next of its element, or until the element was taken out.
  const next = new Map<number, number>();
  const until = entries
    .toReversed()
    .map((e) => {
      const end = next.get(e.el) ?? e.gone ?? Infinity;
      next.set(e.el, e.t);
      return end;
    })
    .reverse();
  return entries.flatMap((e, i) =>
    e.kind === 'hide'
      ? spans.some(([from, to]) => from < e.t && e.t <= to)
        ? [e]
        : []
      : spans
          .filter(([from, to]) => from < until[i] && e.t < to)
          .map(([from]) => (from > e.t ? { ...e, t: from, kind: 'appear' } : e)),
  );
}
