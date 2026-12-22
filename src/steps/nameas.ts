// `as "d"` at the end of a phrase: the thing the phrase found goes into the step's map under the
// name, the way a loop's `as` stores its member. It is the nearest thing before the name: the last
// thing a relation leads to (`click the Link in the Row as "r"`: the Row the Link is in), or the
// phrase's own thing when there is no relation or the thing was in parentheses. One way on a page
// and in an app: where the phrase ran says what it found and how an element is kept hold of.
import { writeNode } from '../backbone/index.ts';
import { data } from '../data/index.ts';
import type { Description } from '../element-types/index.ts';
import { DataNode, type Evaluator, type Thing } from '../lexicon/index.ts';
import { PbError } from '../registry/index.ts';
import type { SNode, Snapshot } from '../snapshot/index.ts';
import { namedThing } from './bind.ts';
import { stepEngine } from './core.ts';
import { listOf, said, type StepAction, targetLabel } from './grammar.ts';
import type { PageNode } from './lexrun.ts';

/** What naming needs of where the phrase ran. `H` is how an element is kept hold of there. */
interface NamePlace<H> {
  ev: Evaluator<PageNode | DataNode>;
  /** What the phrase found: the place a context named, the element acted on, or its thing found now. */
  own(a: StepAction): Promise<{ held: H; now(): Promise<PageNode | undefined> } | undefined>;
  /** Every element a thing names now. */
  every(t: Description): Promise<{ snap: Snapshot; nodes: SNode[] }>;
  hold(n: PageNode): Promise<H>;
  /** Keep the element under its name, with the words it is found again by. */
  store(name: string, held: H, what: string): Promise<void>;
}

/** Keep what a phrase found under the name it gives. */
export async function nameFound<H>(a: StepAction, p: NamePlace<H>): Promise<void> {
  const { name, whole } = a.nameAs!;
  const none = (what: string) =>
    new PbError(
      'E_NOT_FOUND',
      `as ${JSON.stringify(name)}: ${what} was not found, so there is nothing to name`,
    );
  if (a.lex) {
    const top = a.lex.check ? a.lex.check.subject : a.lex.query;
    if (top?.kind !== 'thing')
      throw new PbError('E_INPUT', `as ${JSON.stringify(name)} names a thing, and "${said(a)}" has none`);
    const plain = (t: Thing): Thing => ({ ...t, quant: undefined, count: undefined, test: undefined });
    let thing = top as Thing;
    let node = (await p.ev.nodes(plain(thing)))[0];
    if (!node) throw none(said(a));
    while (!whole) {
      // The last relation of the thing, when it leads to another thing: that one is nearer.
      const f = thing.filters[thing.filters.length - 1];
      if (f?.kind !== 'couple' || f.object.kind !== 'thing' || f.not) break;
      const inner = f.object;
      let hit: typeof node | undefined;
      for (const m of await p.ev.nodes(plain(inner)))
        if (await p.ev.couple(node, f.word, { kind: 'fixed', nodes: [m] }, undefined)) {
          hit = m;
          break;
        }
      if (!hit) throw none(namedWords(a));
      node = hit;
      thing = inner;
    }
    if (node instanceof DataNode) data.set(name, node.value);
    else await p.store(name, await p.hold(node as PageNode), namedWords(a));
    return;
  }
  const t = a.target;
  if (!t || 'it' in t || listOf(t))
    throw new PbError('E_INPUT', `as ${JSON.stringify(name)} names a thing, and "${said(a)}" has none`);
  const d = t as Description;
  const own = await p.own(a);
  if (!own) throw none(namedWords(a));
  const last = d.context[d.context.length - 1];
  if (whole || !last || a.word === 'in') return p.store(name, own.held, namedWords(a));
  if (last.rel !== 'in' && last.rel !== 'contains')
    throw new PbError(
      'E_UNSUPPORTED',
      `as ${JSON.stringify(name)} after "${last.rel} ..." cannot name what it finds`,
      {
        possibleCause: `this may be because the name goes to the nearest thing, the one after "${last.rel}"; parentheses round the first thing name that one (click (the Link ${last.rel} the Row) as "${name}"), and a line of its own names the other`,
      },
    );
  // The thing the description placed it by: the one that holds it (in), or that it holds (contains).
  const at = await own.now();
  const set = await p.every(last.target);
  const mine = at && set.snap.byRef.get(at.node.ref);
  const joined = set.nodes.find(
    (n) => !!mine && n !== mine && (last.rel === 'in' ? n.el.contains(mine.el) : mine.el.contains(n.el)),
  );
  if (!joined) throw none(namedWords(a));
  return p.store(name, await p.hold({ snap: set.snap, node: joined }), namedWords(a));
}

/**
 * The words of what `as "name"` names, written by the grammar from the step's reading: what the
 * named element's description is, read again by `.query`.
 */
function namedWords(a: StepAction): string {
  const node = namedThing(a, stepEngine());
  if (!node)
    throw new PbError(
      'E_INPUT',
      `as ${JSON.stringify(a.nameAs?.name)} names a thing, and "${said(a)}" has none`,
    );
  return writeNode(stepEngine(), node);
}

/**
 * The words of the element a step acted on, as the grammar writes the step's object (`the Logged
 * Button`); a thing the step names otherwise, by its label.
 */
export function actedOnWords(a: StepAction): string {
  const act = a.reading?.action as { obj?: unknown } | undefined;
  const obj = act && typeof act === 'object' ? act.obj : undefined;
  if (!obj || typeof obj !== 'object' || !('is' in obj)) return targetLabel(a.target);
  try {
    return writeNode(stepEngine(), obj as Parameters<typeof writeNode>[1]);
  } catch {
    // A piece the grammar has no wording for alone: the thing's label.
    return targetLabel(a.target);
  }
}
