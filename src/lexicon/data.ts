// Data elements: Data Table (a list of maps), Data Row (one map, keyed by the headers), Data Cell
// (one value of a row, named by its header), and Data (each value a query finds, the query standing where
// a name does: `every '**.id' Data in {{orders}}`; with none, each item of a list). They live in the global
// profile beside the element types and answer the same query words: `the Data Row containing "Ada" in
// {{users}}`, `the "Price" Data Cell of the 2nd Data Row in {{orders}}`. The whole defines its split (a
// container type says how it divides into its parts; a project overrides it), and a data element turns into
// its value where text is expected.
//
// The core: plain values, no pages (principle 21). `withData` wraps any adapter so a query can mix
// data and elements; the evaluator finds data members inside a value named by `in` or `of`.
import { PbError } from '../registry/index.ts';
import { compare } from './compare.ts';
import type { Adapter } from './evaluate.ts';
import { Kept } from './kept.ts';
import { readsMember } from './members.ts';
import { memberOf } from './reading.ts';

const DATA_TYPES = ['Data Table', 'Data Row', 'Data Cell', 'Data'] as const;

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/** Keys and values, which a kept value (a date, an element) is not: it is one value. */
const isMap = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === 'object' && !(v instanceof Kept);

/** Is this type name one of the data element types? */
export function isDataType(type: string | undefined): boolean {
  return !!type && DATA_TYPES.some((t) => key(t) === key(type));
}

/** Is this `Data`, what a query finds? One and several of it are written alike: it names as many as there are. */
export const isQueried = (type: string | undefined): boolean => !!type && key(type) === 'data';

/**
 * Is this the type of anything at all (`Thing`)? In a stored value it is each item the value holds:
 * `every Thing in {{orders}}`.
 */
export const isAnyThing = (type: string | undefined): boolean => !!type && key(type) === 'thing';

/** One data element: its value, its header (a cell's name), the element it was split from. */
export class DataNode {
  readonly type: string;
  readonly value: unknown;
  readonly header?: string;
  readonly parent?: DataNode;
  readonly index: number;
  constructor(type: string, value: unknown, index: number, parent?: DataNode, header?: string) {
    this.type = type;
    this.value = value;
    this.index = index;
    if (parent) this.parent = parent;
    if (header !== undefined) this.header = header;
  }
}

/** How a container divides into its parts (the whole defines its split). */
type DataSplit = (value: unknown) => { value: unknown; header?: string }[];

const splits = new Map<string, DataSplit>();
const SHIPPED: Record<string, DataSplit> = {
  // A table is a list of maps (rows); a single map is a table of one row.
  'data table': (v) => (Array.isArray(v) ? v.map((value) => ({ value })) : isMap(v) ? [{ value: v }] : []),
  // A row is one map: each entry a cell named by its key; a list row gives cells by position.
  'data row': (v) =>
    Array.isArray(v)
      ? v.map((value, i) => ({ value, header: String(i + 1) }))
      : isMap(v)
        ? Object.entries(v).map(([header, value]) => ({ value, header }))
        : [],
};

/** Define how a data container splits into its parts (a project's or a profile's own; undefined resets). */
export function defineDataSplit(type: string, split: DataSplit | undefined): void {
  if (!isDataType(type))
    throw new PbError('E_INPUT', `"${type}" is not a data container (Data Table, Data Row)`);
  if (split) splits.set(key(type), split);
  else splits.delete(key(type));
}

function splitOf(type: string): DataSplit | undefined {
  return splits.get(key(type)) ?? SHIPPED[key(type)];
}

/** A data value as text (data turns into its value where text is expected). */
export function dataText(v: unknown): string {
  if (v instanceof DataNode) return dataText(v.value);
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.map(dataText).join('\n');
  if (isMap(v)) return Object.values(v).map(dataText).join(' ');
  return String(v);
}

/** The states that ask what a value counts as, each with the truth it asks for. */
const TRUTHS: Readonly<Record<string, boolean>> = { true: true, truthy: true, false: false, falsy: false };

/** Does this state ask what a value counts as (`is true`, `is falsy`)? */
export const asksTruth = (state: string): boolean => Object.hasOwn(TRUTHS, state);

/** Whether a value counts as the state says, by the data side's rule of what is true. */
export const countsAs = (v: unknown, state: string, truth: (v: unknown) => boolean): boolean =>
  truth(v) === TRUTHS[state];

/** Every data element of a type inside a value (the value itself as a Data Table when asked). */
function dataFind(type: string, root: unknown, within?: DataNode): DataNode[] {
  const t = key(type);
  const tableOf = (v: unknown, parent?: DataNode) => new DataNode('Data Table', v, 0, parent);
  // What a query found is looked in as the value it is.
  const top = !within ? tableOf(root) : isQueried(within.type) ? tableOf(within.value, within) : within;
  const rowsOf = (n: DataNode): DataNode[] =>
    key(n.type) === 'data table'
      ? (splitOf('data table')?.(n.value) ?? []).map(
          (p, i) => new DataNode('Data Row', p.value, i, n, p.header),
        )
      : [];
  const cellsOf = (n: DataNode): DataNode[] =>
    key(n.type) === 'data row'
      ? (splitOf('data row')?.(n.value) ?? []).map(
          (p, i) => new DataNode('Data Cell', p.value, i, n, p.header),
        )
      : [];
  if (t === 'data table') return within ? (key(within.type) === 'data table' ? [within] : []) : [top];
  if (t === 'thing') return key(top.type) === 'data table' ? rowsOf(top) : cellsOf(top);
  if (t === 'data row') return key(top.type) === 'data table' ? rowsOf(top) : [];
  if (t === 'data cell')
    return key(top.type) === 'data row' ? cellsOf(top) : rowsOf(top).flatMap((r) => cellsOf(r));
  return [];
}

const inside = (n: DataNode, o: DataNode): boolean => {
  for (let p = n.parent; p; p = p.parent)
    if (p === o || (p.value === o.value && p.type === o.type)) return true;
  return false;
};

/** Every hook of an adapter named, given or not: one that wraps another cannot leave one out unseen. */
type EveryHook<A> = { [K in keyof Required<A>]: A[K] };

/**
 * An adapter that also answers data elements: a DataNode is read, compared and related here; every
 * other node goes to the inner adapter. `find` for a data type needs a root (`within`), which the
 * evaluator takes from an `in` or `of` value.
 */
export function withData<N>(inner: Adapter<N>): EveryHook<Adapter<N | DataNode>> {
  const isData = (n: unknown): n is DataNode => n instanceof DataNode;
  return {
    async find(type, opts) {
      if (isDataType(type) || (isAnyThing(type) && isData(opts.within))) {
        const root = opts.within;
        if (!isData(root)) return [];
        const queried = isQueried(type);
        const asked = opts.name && String(inner.value?.(opts.name) ?? opts.name.text);
        let got = queried
          ? (inner.query?.(asked ?? '$', root.value) ?? []).map((v, i) => new DataNode('Data', v, i, root))
          : dataFind(type!, undefined, root);
        if (opts.name && !queried) {
          const { quote, text, flags, modifier } = opts.name;
          const pattern = quote === 'regex' ? new RegExp(text, flags) : undefined;
          const want = pattern ?? String(inner.value?.(opts.name) ?? text);
          // In front of the type it is the name, or a pattern that a part of the name fits.
          const word = opts.how ?? (pattern ? 'contains' : 'equals');
          const by = opts.how ? { adverb: modifier } : { shipped: true as const };
          got = got.filter((n) => compare(word, n.header ?? dataText(n), want, by));
        }
        const so = opts.so && (await Promise.all(got.map(opts.so)));
        return so ? got.filter((_, i) => so[i]) : got;
      }
      return (await inner.find(type, {
        ...opts,
        within: isData(opts.within) ? undefined : opts.within,
      })) as N[];
    },
    async state(n, s, type) {
      if (!isData(n)) return inner.state(n, s, type);
      if (inner.truth && asksTruth(s)) return countsAs(n.value, s, inner.truth);
      const t = dataText(n);
      if (s === 'empty') return t === '';
      if (s === 'blank') return t.trim() === '';
      return false;
    },
    async relate(n, word, o, sides) {
      if (isData(n) || isData(o)) {
        if (!isData(n) || !isData(o)) return false;
        if (word === 'in' && sides?.several && this.same(n, o)) return true;
        if (word === 'in' || word === 'of') return inside(n, o);
        if (word === 'before') return n.parent === o.parent && n.index < o.index;
        if (word === 'after') return n.parent === o.parent && n.index > o.index;
        return false;
      }
      return inner.relate(n, word, o, sides);
    },
    async standing(set, word, others, sides) {
      if (!inner.standing || set.some(isData) || others.some(isData)) return undefined;
      return inner.standing(set as N[], word, others as N[], sides);
    },
    async text(n) {
      return isData(n) ? dataText(n) : inner.text(n);
    },
    async holds(n, word, type) {
      if (isData(n)) return dataText(n);
      return inner.holds ? inner.holds(n, word, type) : inner.text(n);
    },
    says: inner.says && ((n, word, type) => (isData(n) ? [dataText(n)] : inner.says!(n, word, type))),
    nests: (type) => !isDataType(type) && !!inner.nests?.(type),
    words: inner.words && ((n, type, now) => (isData(n) ? [dataText(n)] : inner.words!(n, type, now))),
    saying(type, opts) {
      if (isDataType(type) || isData(opts.within)) return undefined;
      const find = inner.saying?.(type, opts as { within?: N; first?: (n: N) => Promise<boolean> });
      return (
        find &&
        (async (...asked) => {
          const said = await find(...asked);
          return said && { ...said, each: said.each.map((has) => (n) => !isData(n) && has(n)) };
        })
      );
    },
    called: inner.called && ((n, type) => (isData(n) ? [dataText(n)] : inner.called!(n, type))),
    async read(n, vtype, type) {
      if (isData(n)) {
        const m = readsMember(vtype)?.member;
        // What a data element is called is its column's name; any other member is its value's.
        if (m === 'name' || m === 'label') return n.header ?? '';
        return m ? memberOf(n.value, m) : n.value;
      }
      return inner.read ? inner.read(n, vtype, type) : inner.text(n);
    },
    same(a, b) {
      if (isData(a) || isData(b))
        return (
          isData(a) &&
          isData(b) &&
          a.type === b.type &&
          a.index === b.index &&
          a.parent?.value === b.parent?.value &&
          a.value === b.value
        );
      return inner.same(a, b);
    },
    async isType(n, type) {
      if (isData(n)) return isAnyThing(type) || key(n.type) === key(type);
      return inner.isType ? inner.isType(n, type) : false;
    },
    // has a value: the page's own rule; a data element's
    // value is unset, null or empty text when it has none.
    async hasValue(n, type) {
      if (isData(n)) return !(n.value === undefined || n.value === null || n.value === '');
      return inner.hasValue ? inner.hasValue(n, type) : (await inner.text(n)) !== '';
    },
    value: inner.value?.bind(inner),
    holdsReference: inner.holdsReference?.bind(inner),
    nothing: inner.nothing?.bind(inner),
    query: inner.query?.bind(inner),
    saved: inner.saved?.bind(inner),
    saves: inner.saves?.bind(inner),
    truth: inner.truth?.bind(inner),
    named: inner.named?.bind(inner),
    allNamed: inner.allNamed?.bind(inner),
    together: inner.together?.bind(inner),
    things: inner.things?.bind(inner),
    it: inner.it?.bind(inner),
    gone: inner.gone?.bind(inner),
    member: inner.member?.bind(inner),
    whole: inner.whole?.bind(inner),
    inRow: inner.inRow?.bind(inner),
    saidLast: inner.saidLast?.bind(inner),
    outside: inner.outside?.bind(inner),
    // The place gone to has data beside its elements, as this one has.
    elsewhere: inner.elsewhere?.bind(inner) as Adapter<N | DataNode>['elsewhere'],
  };
}
