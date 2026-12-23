// What a line said to find an element: the words it named it by, and the boxes it looked for it in, each with
// its own. An element that nothing else tells from the next one of its kind is told by them
// (`src/snapshot/same.ts`), so they go with it from the frame it was found in to each frame after.
import { type Description, getCategory } from '../element-types/index.ts';
import {
  type Identity,
  phraseIn,
  placesFor,
  query,
  type SaidOf,
  type Snapshot,
  type SNode,
  saidStill,
  thingQuery,
} from '../snapshot/index.ts';
import { within } from './lookin.ts';

type Led = () => SaidOf | Identity;

/** By the element of the frame it was found in; worked out when something asks which element it is. */
const led = new WeakMap<SNode, Led>();

/** An element was found: what the line said of it, or the identity it was found again by. */
export const ledTo = (n: SNode, by: Led): void => void led.set(n, by);

/** What led to an element of a frame, for its identity; nothing where nobody said. */
export const ledOf = (n: SNode): Led | undefined => led.get(n);

/**
 * The words a line said of an element it found, as they stand in it: none where it said its place or its state
 * alone, undefined where it said no more than its type or nobody can tell which words it meant.
 */
function wordsSaid(snap: Snapshot, n: SNode, d: Description): string[] | undefined {
  // What a text says is what it shows now, never its name.
  if (byTypeAlone(d) || getCategory(d.category ?? '')?.textOnly) return undefined;
  const said = [d, ...d.context.filter((c) => c.rel === 'contains').map((c) => c.target)].filter(
    (t) => t.text !== undefined,
  );
  const phrases = said.map((t) => phraseIn(snap, n, t.text!) ?? phraseLike(snap, n, t));
  const all = phrases.filter((p) => p !== undefined);
  // A definition of the project's, and what the evaluator asks of each, may be words too.
  const other = !!d.selector || !!d.so || !!d.item || !!d.context.some((c) => c.rel === 'contains');
  return all.length || !(said.length || other) ? all : undefined;
}

/** The words a part of a name, a pattern or a loose comparison stands for: those of the innermost Text there it finds. */
function phraseLike(
  snap: Snapshot,
  n: SNode,
  { text, exact, match, adverb }: Description,
): string | undefined {
  const words: Description = {
    category: 'Text',
    text: text!,
    exact,
    states: [],
    context: [],
    every: true,
    ...(match ? { match } : {}),
    ...(adverb ? { adverb } : {}),
  };
  const hit = query(snap, within(`ref=${n.ref}`, thingQuery(words)), { mode: 'full' })[0];
  return hit && phraseIn(snap, n, snap.node(hit.ref).text);
}

/** Whether a place is said by its type alone (`in the Dialog`): the next one there is that place too. */
export const byTypeAlone = (d: Description): boolean =>
  !d.held &&
  !d.selector &&
  !d.so &&
  !d.states.length &&
  !d.context.length &&
  (d.text ?? d.ordinal ?? d.group) === undefined;

/** The boxes a description looks for a thing in, each round it, with what was said of each. */
function boxesSaid(snap: Snapshot, n: SNode, d: Description): SaidOf {
  return d.context.flatMap(({ rel, target }): SaidOf => {
    if ((rel !== 'in' && rel !== 'of') || byTypeAlone(target)) return [];
    const box = placesFor(snap, target)
      .filter((p) => p !== n && p.el.contains(n.el))
      .at(-1);
    if (!box) return [];
    return target.held
      ? saidHere(snap, box)
      : [{ el: box.el, words: wordsSaid(snap, box, target) }, ...boxesSaid(snap, box, target)];
  });
}

/** What was said of an element of this frame, and of the boxes it was looked for in. */
function saidHere(snap: Snapshot, n: SNode): SaidOf {
  const by = ledOf(n)?.();
  return Array.isArray(by) ? by : by ? saidStill(snap, n, by) : [{ el: n.el }];
}

/** What a line said to find an element in a frame: its description, and the places it was looked for in there. */
export const saidBy = (snap: Snapshot, n: SNode, d: Description, places: readonly SNode[]): SaidOf => [
  { el: n.el, words: wordsSaid(snap, n, d) },
  ...boxesSaid(snap, n, d),
  ...places.filter((p) => p !== n && p.el.contains(n.el)).flatMap((p) => saidHere(snap, p)),
];
