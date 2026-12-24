// The one kind of map: names, and under each its entries, one for each save, oldest first. The test, a
// flow or group with a key, a group, one line and the run each keep what is saved in one of these, and a
// value's history, when and where it was saved, and who wrote it are facts of its entry, never a list
// beside it. A map with a key is itself an entry of the map around it, under that key: `{{checkout.total}}`
// is the name `total` in the map `checkout`. The ledger is one too (`ledger.ts`), and outlives the run.
import { randomUUID } from 'node:crypto';
import { isLargeRef, keepLarge, openAll, openLarge } from './large.ts';
import { pathName } from './path.ts';
import type { Mark } from './save.ts';
import type { ScopeKind } from './scope.ts';
import { copyKept, readKept, writeKept } from './written.ts';

/** One save under a name: the value, and what is known of it. */
export interface Entry {
  /** The value as it was saved, or a reference to its file where it is large; a map with a key of its own. */
  value: unknown;
  /** When it was saved. */
  at: string;
  /** The step or flow it was saved from. */
  from: string;
  /** The test that saved it. */
  test?: string;
  /** What is said of it: masked in logs, masked in screenshots. */
  attrs: string[];
  /** It is a list that was saved as one value: what is inserted under its name goes into it. */
  list?: true;
  /** Who wrote it, or the key its save gave, where the name is kept per writer. */
  writer?: string;
  /** Its place, from 0, among those one save kept together (`save every Row as "rows"`); none where it was saved by itself. */
  nth?: number;
}

/** What a name was marked as, and the step that marked it. */
export interface MarkSet extends Mark {
  where: string;
}

/** A map as it is written: the run's file, and what another machine is sent. */
export interface WrittenMap {
  names?: Record<string, { id: string; entries: Entry[] }>;
  marks?: Record<string, MarkSet>;
  gone?: Record<string, string>;
}

/** What a run's record says of its times, worked out when it is read, from when it started and ended. */
const WORKED_OUT: Record<string, (started: number, ended: unknown) => number | null> = {
  $took: (started, ended) => (typeof ended === 'number' ? ended : Date.now()) - started,
  $since: (_, ended) => (typeof ended === 'number' ? Date.now() - ended : null),
};

/** The map with a key that a value read off one stands for. */
const KEYED = Symbol('keyed');

export class ValueMap {
  /** What it is a map of: the run, a worker, a test, or a step (a group, a line). */
  readonly kind: ScopeKind;
  /** The key it has, the map it sits in under it, and the title of the step that gave it. */
  readonly under?: { map: ValueMap; key: string; title: string };
  /**
   * The map this one is a copy of, as that one stood (`asItStands`): a name is read here, and changed or let go
   * in both.
   */
  readonly of?: ValueMap;
  /** What names (and paths under them) were marked as when they were saved. */
  readonly marks: Map<string, MarkSet>;
  /** When each name that was let go was saved last: a question about when it was saved has its answer still. */
  readonly gone: Map<string, string>;
  readonly #names = new Map<string, { id: string; entries: Entry[] }>();

  constructor(kind: ScopeKind, under?: ValueMap['under'], of?: ValueMap) {
    this.kind = kind;
    this.under = under;
    this.of = of;
    this.marks = of?.marks ?? new Map();
    this.gone = of?.gone ?? new Map();
  }

  /** A copy of what a group or a line holds, for a run that goes on when it holds something else. */
  asItStands(): ValueMap {
    const now = new ValueMap(this.kind, this.under, this);
    for (const [name, { id, entries }] of this.#names)
      now.#names.set(name, { id, entries: entries.map((e) => ({ ...e, value: copyKept(e.value) })) });
    return now;
  }

  /** Every name in it, what a run's record works out of its times among them. */
  names(): string[] {
    const worked = this.#names.has('$startedAt') ? Object.keys(WORKED_OUT) : [];
    return [...this.#names.keys(), ...worked];
  }

  has(name: string): boolean {
    return this.#names.has(name) || (Object.hasOwn(WORKED_OUT, name) && this.#names.has('$startedAt'));
  }

  /** The entries of a name, oldest first; undefined for a name it does not hold. */
  entries(name: string): readonly Entry[] | undefined {
    return this.#names.get(name)?.entries;
  }

  /** What a name was saved as last. */
  latest(name: string): Entry | undefined {
    return this.#names.get(name)?.entries.at(-1);
  }

  /** A name's fixed id. */
  id(name: string): string {
    return this.#names.get(name)?.id ?? '';
  }

  /** The value of a name: the latest saved, read back from its file where it is kept in one. */
  read(name: string): unknown {
    const worked = Object.hasOwn(WORKED_OUT, name) ? this.latest('$startedAt') : undefined;
    if (worked) return WORKED_OUT[name](worked.value as number, this.latest('$endedAt')?.value);
    return openLarge(this.latest(name)?.value);
  }

  /** The latest value of a name, held here from now on where it was kept in a file: what is changed in it is changed. */
  held(name: string): unknown {
    const e = this.latest(name);
    if (e) e.value = openLarge(e.value);
    return e?.value;
  }

  /** The latest value of every name but those that are a step's. */
  values(): Record<string, unknown> {
    const names = [...this.#names.keys()].filter((k) => !(this.latest(k)?.value instanceof ValueMap));
    return Object.fromEntries(names.map((k) => [k, this.read(k)]));
  }

  /** Every value saved under a name, oldest first. */
  all(name: string): unknown[] {
    const saved = this.entries(name);
    return saved ? openAll(saved.map((e) => e.value)) : this.has(name) ? [this.read(name)] : [];
  }

  /** The place of the first entry the last save of a name kept, where it kept several together; undefined where it kept one by itself. */
  together(name: string): number | undefined {
    const saved = this.entries(name);
    const nth = saved?.at(-1)?.nth;
    return nth === undefined ? undefined : Math.max(0, saved!.length - 1 - nth);
  }

  /** Who wrote each entry of a name that is kept per writer; undefined for any other. */
  writers(name: string): string[] | undefined {
    const saved = this.entries(name);
    return saved?.some((e) => e.writer !== undefined)
      ? saved.map((e, i) => e.writer ?? String(i + 1))
      : undefined;
  }

  /** What it keeps of the values of one save, each as it was given; a map that keeps no more than words says so here. */
  takes(values: unknown[]): unknown[] {
    return values;
  }

  /**
   * Give a name its entries. A bound on what its history holds in memory: every entry but the last that
   * is binary or larger than the limit is kept as a reference to its file.
   */
  keep(name: string, entries: Entry[]): void {
    for (const e of entries.slice(0, -1)) e.value = keepLarge(e.value);
    this.#names.set(name, { id: this.id(name) || `v${randomUUID().slice(0, 8)}`, entries });
  }

  /** A name with one value and no history: what it starts with, and what is told of a run. */
  put(name: string, value: unknown): void {
    this.keep(name, [{ value, at: new Date().toISOString(), from: '', attrs: [] }]);
  }

  /** Let a name go, with its history; true when it was here. */
  forget(name: string): boolean {
    this.marks.delete(name);
    return this.#names.delete(name);
  }

  /** Where a name is, as it is read from outside every key: `total` in the map `checkout` is `checkout.total`. */
  address(name: string): string {
    return this.under ? `${this.under.map.address(this.under.key)}.${pathName(name)}` : pathName(name);
  }

  /**
   * The map as it is written, without the maps of steps in it; `whole` writes large values as they are,
   * for another machine.
   */
  written(whole = false): WrittenMap {
    const value = whole ? (v: unknown) => writeKept(openLarge(v)) : (v: unknown) => keepLarge(writeKept(v));
    const names = [...this.#names].filter(([k]) => !(this.latest(k)?.value instanceof ValueMap));
    return {
      names: Object.fromEntries(
        names.map(([k, n]) => [
          k,
          { id: n.id, entries: n.entries.map((e) => ({ ...e, value: value(e.value) })) },
        ]),
      ),
      ...(this.marks.size ? { marks: Object.fromEntries(this.marks) } : {}),
      ...(this.gone.size ? { gone: Object.fromEntries(this.gone) } : {}),
    };
  }

  /** The map that was written so. Large values stay references until they are read. */
  static from(kind: ScopeKind, w: WrittenMap): ValueMap {
    const map = new ValueMap(kind);
    for (const [k, n] of Object.entries(w.names ?? {}))
      map.#names.set(k, {
        id: n.id,
        entries: n.entries.map((e) => ({ ...e, value: isLargeRef(e.value) ? e.value : readKept(e.value) })),
      });
    for (const [p, m] of Object.entries(w.marks ?? {})) map.marks.set(p, m);
    for (const [k, at] of Object.entries(w.gone ?? {})) map.gone.set(k, at);
    return map;
  }
}

/** How a map with a key is read as a value. */
interface RecordRead {
  /** What fills each value as it is read (a template in it). */
  fill?: (value: unknown, where: string) => unknown;
  /** The paths under it that an index follows, which gives an entry where a name was saved more than once. */
  indexed?: readonly string[][];
}

/** What a map with a key holds, as one object: each name its value, worked out when it is read. */
export function recordOf(
  map: ValueMap,
  { fill = (v) => v, indexed = [] }: RecordRead = {},
): Record<string, unknown> {
  const out = Object.defineProperty({}, KEYED, { value: map }) as Record<string, unknown>;
  for (const name of map.names()) {
    const under = indexed.filter((p) => p[0] === name);
    const get = (): unknown => {
      const saved = under.some((p) => p.length === 1) ? map.all(name) : [];
      const v = saved.length > 1 ? saved : map.read(name);
      return v instanceof ValueMap
        ? recordOf(v, {
            fill: (x, at) => fill(x, `${name}.${at}`),
            indexed: under.map((p) => p.slice(1)).filter((p) => p.length),
          })
        : fill(copyKept(v), name);
    };
    Object.defineProperty(out, name, { enumerable: true, configurable: true, get });
  }
  return out;
}

/** The map with a key that a value is the record of; undefined for any other value. */
export const keyedOf = (v: unknown): ValueMap | undefined =>
  v !== null && typeof v === 'object' ? (v as { [KEYED]?: ValueMap })[KEYED] : undefined;

/** What a map with a key is on its own: what its run gave back, else everything in it. */
export function returned(map: ValueMap, fill?: RecordRead['fill']): unknown {
  const asIs = (r: Record<string, unknown>): Record<string, unknown> =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [k, keyedOf(v) ? asIs(v as Record<string, unknown>) : v]),
    );
  const r = recordOf(map, { fill });
  return map.has('$RETURN') ? r.$RETURN : asIs(r);
}
