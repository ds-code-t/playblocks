import { keepLarge, openAll, openLarge } from './large.ts';
import { relieveHeap } from './valve.ts';
import { PbError } from '../registry/index.ts';
import { filesValue, finishedStep, overrideValue } from './layers.ts';
import { isMissing, parsePath, walk } from './path.ts';
import type { ReadAs } from '../lexicon/index.ts';
import { copyKept, refuseRing } from './written.ts';

/** Set by runstore.ts (which imports this file): a top-level name from the run store. */
let runStoreValue: (k: string) => unknown = () => undefined;
export function useRunStore(fn: (k: string) => unknown): void {
  runStoreValue = fn;
}

export type ScopeKind = 'run' | 'worker' | 'test' | 'step';

/**
 * A value map entry: beside each saved value, its
 * fixed id, when it was saved, where it was saved from (the step or flow), for the run map the test
 * that saved it last, and its attributes (masked in logs, masked in screenshots, masked in any case,
 * and more as they come).
 */
export interface ValueMeta {
  id: string;
  at: string;
  from: string;
  test?: string;
  attrs: string[];
  /**
   * Templates the saved text still holds unfilled (unfilled templates):
   * the text is resolved again when read, so a template filled since then fills in.
   */
  holes?: string[];
}

let metaSeq = 0;
/** A fresh fixed id for a value map entry. */
function nextValueId(): string {
  return `v${++metaSeq}`;
}

/** Set by context.ts: the step or flow a save is made from, and the current test's title. */
let savingFrom: () => { from: string; test?: string } = () => ({ from: '' });
// Where a value was saved from is a sentence, which may hold a secret typed into it, and so may a
// step's error: the template module hands in its masking, which data cannot import.
let maskWords: (s: string) => string = (s) => s;
export function useTextMask(fn: (s: string) => string): void {
  maskWords = fn;
}
/** An error a step throws, with no secret in its words: Playwright's own reports show it as it is thrown. */
export function maskError(e: unknown): void {
  if (!(e instanceof Error)) return;
  const words = e as unknown as Record<string, unknown>;
  for (const k of ['message', 'stack', 'possibleCause']) {
    const said = words[k];
    if (typeof said === 'string' && maskWords(said) !== said) words[k] = maskWords(said);
  }
}
// A saved value's masked spans keep only their key: the template module hands in
// its sealing, which data cannot import.
let sealSaved: (v: unknown, inTest: boolean) => unknown = (v) => v;
/** `inTest`: the value is saved inside a test; false means it is saved for the worker or the run. */
export function useSaveSeal(fn: (v: unknown, inTest: boolean) => unknown): void {
  sealSaved = fn;
}
export function useSavingFrom(fn: () => { from: string; test?: string }): void {
  savingFrom = fn;
}

/** A save, as it is told. */
interface Saved {
  key: string;
  value: unknown;
  scope: ScopeKind;
  name: string;
  /** What a value that does not say so itself was read as (`"1,234.50" number`): its type and how it came. */
  read?: Pick<ReadAs, 'type' | 'original'>;
}
const saveListeners: ((e: Saved) => void)[] = [];

/** Be told about every saved value (run records keep each save with its step). */
export function onSave(fn: (e: Saved) => void): void {
  saveListeners.push(fn);
}

/** Tell the save listeners about a save (the saving rules in save.ts use this too). */
export function notifySave(e: Saved): void {
  for (const fn of saveListeners) fn(e);
}

export class Scope {
  readonly kind: ScopeKind;
  readonly name: string;
  readonly parent?: Scope;
  readonly values = new Map<string, unknown>();
  /** The value map's entries: one per name, beside its value. */
  readonly meta = new Map<string, ValueMeta>();
  /**
   * Where settings, hooks and triggers come from when that is not the parent:
   * a flow run with "bring my settings" (on by default) takes its caller's, while its values stay
   * sealed (its parent is the master block, not the caller).
   */
  settingsParent?: Scope;
  /**
   * The test a sealed flow runs in: the flow's values hang from the master block, not from the
   * test, yet a save `to the test` made inside it reaches the test (`find('test')`).
   */
  runsIn?: Scope;
  /**
   * Every value saved to each top-level name, oldest first: a call or a loop that saves several
   * times loses nothing. A plain read gives the latest.
   */
  readonly history = new Map<string, unknown[]>();
  /**
   * The keys of an ordered linked map's entries, one per entry of the
   * name's history, in the same order: who wrote each (or the key the save gave).
   */
  readonly linked = new Map<string, string[]>();
  #readonly = false;

  constructor(kind: ScopeKind, name: string, parent?: Scope, values?: Record<string, unknown>) {
    this.kind = kind;
    this.name = name;
    this.parent = parent;
    if (values) for (const [k, v] of Object.entries(values)) this.values.set(k, v);
  }

  get readonly(): boolean {
    return this.#readonly;
  }

  freeze(): this {
    this.#readonly = true;
    return this;
  }

  /** Set a value in this scope. */
  set(key: string, value: unknown): void {
    // Keys are trimmed when saved.
    key = key.trim();
    if (this.#readonly) {
      throw new PbError('E_STATE', `${this.kind} values are read-only here`, {
        possibleCause:
          this.kind === 'run' ? 'set run values in globalSetup, or use data.worker / data.test' : undefined,
      });
    }
    if (!key || /[.[\]]/.test(key)) throw new PbError('E_INPUT', `bad key "${key}": use a plain name`);
    refuseRing(key, value);
    value = sealSaved(value, !!this.find('test'));
    this.values.set(key, value);
    this.noteSaved(key);
    const h = this.history.get(key);
    if (h) h.push(value);
    else this.history.set(key, [value]);
    for (const fn of saveListeners) fn({ key, value, scope: this.kind, name: this.name });
    // When memory runs low, the largest saved values move to disk (the heap safety valve).
    relieveHeap(this);
  }

  /**
   * The latest value of a name in this scope, as it was saved: a value the heap safety valve moved
   * to disk is read back from its file.
   */
  read(key: string): unknown {
    return openLarge(this.values.get(key));
  }

  /** Every value saved to a top-level name in the scope that holds it, oldest first. */
  entries(key: string): unknown[] {
    const o = this.owner(key);
    return o ? (openAll(o.history.get(key)) ?? [o.read(key)]) : [];
  }

  /**
   * A bound on what a name's save history holds in memory: every earlier entry that is binary or
   * larger than the limit is kept as a reference to its file. The latest value stays as it is.
   * Nothing is lost: entries() opens them.
   */
  settle(key: string): void {
    const h = this.history.get(key);
    if (!h?.length) return;
    const now = this.values.get(key);
    for (let i = 0; i < h.length; i++) if (h[i] !== now) h[i] = keepLarge(h[i]);
  }

  /** The scope that holds `key`, searching innermost first. */
  owner(key: string): Scope | undefined {
    for (let s: Scope | undefined = this; s; s = s.parent) if (s.values.has(key)) return s;
    return undefined;
  }

  /** Look up a dotted path, innermost scope first. Returns undefined when absent. */
  get(path: string): unknown {
    const v = this.lookup(path);
    return isMissing(v) ? undefined : v;
  }

  has(path: string): boolean {
    return !isMissing(this.lookup(path));
  }

  /**
   * Look a path up through the layers: override, this scope and its parents (step, test,
   * worker, run), finished named steps, then the files layer (the key catalog).
   */
  lookup(path: string): unknown {
    const [head, ...rest] = parsePath(path);
    const k = String(head);
    const o = overrideValue(k);
    if (o.found) return walk(o.value, rest);
    const owner = this.owner(k);
    if (owner) return walk(owner.read(k), rest);
    // Copies, so changing what a lookup returned never changes the shared layer.
    const store = runStoreValue(k);
    if (store !== undefined) return copyKept(walk(store, rest));
    const fin = finishedStep(k);
    if (fin) return copyKept(walk(fin, rest));
    const file = filesValue(k);
    if (file !== undefined) return copyKept(walk(file, rest));
    return walk(undefined, [head]);
  }

  /** Every visible key, innermost wins. */
  all(): Record<string, unknown> {
    const chain: Scope[] = [];
    for (let s: Scope | undefined = this; s; s = s.parent) chain.unshift(s);
    const out: Record<string, unknown> = {};
    for (const s of chain) for (const k of s.values.keys()) out[k] = s.read(k);
    return out;
  }

  /** The value map entry for a name just saved here: its fixed id stays, the rest is updated. */
  noteSaved(key: string): void {
    this.settle(key);
    const had = this.meta.get(key);
    const by = savingFrom();
    this.meta.set(key, {
      id: had?.id ?? nextValueId(),
      at: new Date().toISOString(),
      from: maskWords(by.from),
      ...(by.test ? { test: by.test } : {}),
      attrs: had?.attrs ?? [],
    });
  }

  /** Note the templates a saved text still holds unfilled (a new save replaces the list). */
  markHoles(key: string, holes: string[]): void {
    const m = this.meta.get(key);
    if (m) m.holes = holes.length ? [...new Set(holes)] : undefined;
  }

  /** The unfilled templates of the text saved under a name here, if any. */
  holesOf(key: string): string[] | undefined {
    return this.meta.get(key)?.holes;
  }

  /** Add an attribute to a name's value map entry here (masked …). */
  mark(key: string, ...attrs: string[]): void {
    const m = this.meta.get(key);
    if (m) for (const a of attrs) if (!m.attrs.includes(a)) m.attrs.push(a);
  }

  /** Forget a name here, with its history; true when it was here. */
  forget(key: string): boolean {
    if (this.#readonly) return false;
    this.meta.delete(key);
    const had = this.values.delete(key);
    this.history.delete(key);
    return had;
  }

  child(kind: ScopeKind, name: string): Scope {
    return new Scope(kind, name, this);
  }

  /** The nearest scope of a kind around this one; inside a sealed flow, the test is the one it runs in. */
  find(kind: ScopeKind): Scope | undefined {
    for (let s: Scope | undefined = this; s; s = s.parent) {
      if (s.kind === kind) return s;
      if (kind === 'test' && s.runsIn) return s.runsIn;
    }
    return undefined;
  }
}
