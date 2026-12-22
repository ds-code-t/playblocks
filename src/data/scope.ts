import { PbError } from '../registry/index.ts';
import type { ReadAs } from '../lexicon/index.ts';
import { type Entry, ValueMap } from './map.ts';
import { relieveHeap } from './valve.ts';
import { refuseRing } from './written.ts';

/** Set by lookup.ts (which reads scopes): what a path gives where a scope stands, and what is seen from it. */
let read: { get(path: string, from: Scope): unknown; has(path: string, from: Scope): boolean };
export function useLookUp(fns: typeof read): void {
  read = fns;
}

export type ScopeKind = 'run' | 'worker' | 'test' | 'step';

/** Set by context.ts: the step or flow a save is made from, and the current test's title. */
let savingFrom: () => { from: string; test?: string } = () => ({ from: '' });
// Where a value was saved from is a sentence, which may hold a secret typed into it, and so may a
// step's error: the template module hands in its masking, which data cannot import.
let maskWords: (s: string) => string = (s) => s;
export function useTextMask(fn: (s: string) => string): void {
  maskWords = fn;
}
export const masked = (s: string): string => maskWords(s);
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
export interface Saved {
  /** Where it went, as it is read from outside every key (`checkout.total`). */
  key: string;
  value: unknown;
  /** The map it went into, and the name and the entry in it. */
  map: ValueMap;
  name: string;
  entry?: Entry;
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

/** An entry for a value saved now, by the step or flow that saves it; what is said of the name's last one stays said. */
export function entryNow(map: ValueMap, name: string, value: unknown, writer?: string): Entry {
  const by = savingFrom();
  return {
    value,
    at: new Date().toISOString(),
    from: maskWords(by.from),
    ...(by.test ? { test: by.test } : {}),
    attrs: [...(map.latest(name)?.attrs ?? [])],
    ...(writer === undefined ? {} : { writer }),
  };
}

/**
 * The entries a value saved under a name joins. One name is one thing: a name that a step's own map has as
 * its key takes no value, but where nobody gave the step that name.
 */
export function entriesFor(map: ValueMap, name: string): Entry[] {
  const has = map.latest(name)?.value;
  if (!(has instanceof ValueMap)) return [...(map.entries(name) ?? [])];
  if (has.under?.implicit) return [];
  throw new PbError(
    'E_INPUT',
    `"${map.address(name)}" is the name of a step (${maskWords(has.under?.title ?? name)}), so no value is saved under it`,
    { possibleCause: 'this may be because the step and the value were given one name' },
  );
}

/** Refuse a save into a map around a scope that is read there and never changed. */
export function refuseReadonly(scope: Scope, map: ValueMap): void {
  for (let s: Scope | undefined = scope; s; s = s.parent)
    if (s.map === map && s.readonly)
      throw new PbError('E_STATE', `${s.kind} values are read-only here`, {
        possibleCause:
          s.kind === 'run' ? 'set run values in globalSetup, or use data.worker / data.test' : undefined,
      });
}

/** Seal what is saved: a masked span in it keeps only its key. */
export const sealed = (v: unknown, scope: Scope): unknown => sealSaved(v, !!scope.find('test'));

export class Scope {
  readonly kind: ScopeKind;
  readonly name: string;
  readonly parent?: Scope;
  /** What is saved here. */
  readonly map: ValueMap;
  /**
   * Where settings, hooks and triggers come from when that is not the parent:
   * a flow run with "bring my settings" (on by default) takes its caller's, while its values stay
   * sealed (its parent is the master block, not the caller).
   */
  settingsParent?: Scope;
  /**
   * Where a sealed flow runs: its values hang from the master block, not from its caller, yet a save
   * `to the test` made inside it reaches the test (`find('test')`), and its own map is an entry of its caller's.
   */
  runsIn?: Scope;
  /** Whether a plain save made inside it stays here: the run, a worker, a test, and a flow or a group with a key. */
  readonly root: boolean;
  #readonly = false;

  /** `values`: what it starts with, or the map it keeps what is saved in. */
  constructor(
    kind: ScopeKind,
    name: string,
    parent?: Scope,
    values?: Record<string, unknown> | ValueMap,
    root = kind !== 'step' || (values instanceof ValueMap && !!values.under),
  ) {
    this.kind = kind;
    this.name = name;
    this.parent = parent;
    this.root = root;
    this.map = values instanceof ValueMap ? values : new ValueMap(kind);
    if (values && !(values instanceof ValueMap))
      for (const [k, v] of Object.entries(values)) this.map.put(k, v);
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
    refuseReadonly(this, this.map);
    if (!key || /[.[\]]/.test(key)) throw new PbError('E_INPUT', `bad key "${key}": use a plain name`);
    refuseRing(key, value);
    const had = entriesFor(this.map, key);
    value = sealed(value, this);
    const entry = entryNow(this.map, key, value);
    this.map.keep(key, [...had, entry]);
    notifySave({ key: this.map.address(key), value, map: this.map, name: key, entry });
    // When memory runs low, the largest saved values move to disk (the heap safety valve).
    relieveHeap(this);
  }

  /** What a path gives here, as a reference reads it. Undefined when nothing has it. */
  get(path: string): unknown {
    return read.get(path, this);
  }

  has(path: string): boolean {
    return read.has(path, this);
  }

  /** Every visible key, innermost wins. */
  all(): Record<string, unknown> {
    const chain: Scope[] = [];
    for (let s: Scope | undefined = this; s; s = s.parent) chain.unshift(s);
    return Object.fromEntries(chain.flatMap((s) => s.map.names().map((k) => [k, read.get(k, this)])));
  }

  child(kind: ScopeKind, name: string, map?: ValueMap): Scope {
    return new Scope(kind, name, this, map);
  }

  /** The nearest scope of a kind around this one; inside a sealed flow, the test is the one it runs in. */
  find(kind: ScopeKind): Scope | undefined {
    for (let s: Scope | undefined = this; s; s = s.runsIn ?? s.parent) if (s.kind === kind) return s;
    return undefined;
  }
}
