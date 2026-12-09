// Named and saved elements (batch 21, G170; Dan, voice, 2026-12-08 21:27 to 22:06, locked 22:06).
//
// Saving or naming an element (`for every Row as "order":`, a save of an element) stores three things
// together: the description it was found by, its trusted key (identity, batch 14), and a snapshot of
// that element's values (only that element). `{{order}}` gives the element type's default value, set
// in each type's definition like a toString (a Textbox its typed value, a toggle on or off, a Label
// its text); value types convert outside the braces (`{{order}} number`). `{{order.live}}` is the
// same element by identity, wherever it moved; `{{order.query}}` re-runs the original description.
// If one cannot be found it falls back to the other with a warning (configurable), never silently.
// The names `.live` and `.query` go in as they are; Dan revisits them after this build (23:04).
import { PbError } from '../registry/index.ts';
import { currentScope } from './context.ts';
import type { Scope } from './scope.ts';

/** What was read off an element when it was named (only that element). */
export type ElementSnapshot = Record<string, unknown> & {
  text?: string;
  value?: unknown;
  checked?: boolean;
};

/** A reference to a named element through one of its live properties (for a step's target). */
export interface NamedRef {
  $named: string;
  via: 'live' | 'query';
}

export const isNamedRef = (v: unknown): v is NamedRef =>
  !!v && typeof v === 'object' && typeof (v as NamedRef).$named === 'string' && 'via' in v;

/** How a type gives its default value: the snapshot part, or a function of the snapshot. */
export type DefaultValueRule = string | ((snap: ElementSnapshot) => unknown);

const defaults = new Map<string, DefaultValueRule>();
const typeKey = (t: string) => t.trim().toLowerCase().replace(/\s+/g, ' ');

/** Set (or override) a type's default value (`registerDefaultValue('Price Cell', 'text')`). */
export function registerDefaultValue(type: string, rule: DefaultValueRule): void {
  defaults.set(typeKey(type), rule);
}

let typeRule: (type: string) => DefaultValueRule | undefined = () => undefined;
/** Set by the steps module: a type definition's own `defaultValue` (and its parents'). */
export function useTypeDefaultValue(fn: (type: string) => DefaultValueRule | undefined): void {
  typeRule = fn;
}

// PlayBlocks' built-in types (G170): the type definitions carry `defaultValue` too (describe's
// catalog); these back them up where the describe module is not loaded.
for (const t of ['textbox', 'text box', 'dropdown', 'select', 'combobox', 'slider'])
  registerDefaultValue(t, 'value');
for (const t of ['checkbox', 'switch', 'toggle', 'radio', 'radio button', 'toggle button'])
  registerDefaultValue(t, 'checked');
registerDefaultValue('label', 'text');

/** The value a type gives for a snapshot. */
export function defaultValueFor(type: string, snap: ElementSnapshot): unknown {
  const rule = defaults.get(typeKey(type)) ?? typeRule(type) ?? defaults.get(typeKey(type.replace(/s$/, '')));
  if (typeof rule === 'function') return rule(snap);
  if (rule === 'checked') return snap.checked === undefined ? undefined : snap.checked ? 'on' : 'off';
  if (rule) return snap[rule];
  // Unset: a field's value, else what it shows.
  const v = snap.value;
  return v !== undefined && v !== null && v !== '' ? v : (snap.text ?? '');
}

/** A named or saved element: its description, its trusted key, a snapshot of its values. */
export class NamedElement {
  readonly name: string;
  readonly type: string;
  readonly description: string;
  /** The trusted key (batch 14 identity): opaque here, given and used by the steps module. */
  readonly key: unknown;
  readonly snapshot: ElementSnapshot;

  constructor(o: {
    name: string;
    type: string;
    description: string;
    key: unknown;
    snapshot: ElementSnapshot;
  }) {
    this.name = o.name;
    this.type = o.type;
    this.description = o.description;
    this.key = o.key;
    this.snapshot = Object.freeze({ ...o.snapshot });
  }

  /** The type's default value (what `{{order}}` gives). */
  get value(): unknown {
    return defaultValueFor(this.type, this.snapshot);
  }
  /** Its parts by name, from the snapshot ({{order.content}}, {{order.text}}). */
  get content(): unknown {
    return this.snapshot.text;
  }
  get text(): unknown {
    return this.snapshot.text;
  }
  get checked(): unknown {
    return this.snapshot.checked;
  }
  /** The same element by identity, wherever it moved (a step finds it). */
  get live(): NamedRef {
    return { $named: this.name, via: 'live' };
  }
  /** The original description run again: whatever is in its place now. */
  get query(): NamedRef {
    return { $named: this.name, via: 'query' };
  }
  toJSON(): unknown {
    return this.value;
  }
  toString(): string {
    const v = this.value;
    return v === undefined || v === null ? '' : String(v);
  }
}

/** Name an element in a scope (the current step by default), as `as "order"` and saves do. */
export function nameElement(
  name: string,
  el: { type: string; description: string; key: unknown; snapshot: ElementSnapshot },
  scope: Scope = currentScope(),
): NamedElement {
  const n = name.trim();
  if (!n) throw new PbError('E_INPUT', 'a name is empty');
  const named = new NamedElement({ name: n, ...el });
  scope.set(n, named);
  return named;
}

/** The named element a name reads from here, if it holds one. */
export function namedElement(name: string, from: Scope = currentScope()): NamedElement | undefined {
  const v = from.get(name);
  return v instanceof NamedElement ? v : undefined;
}

/** What happens when `.live` or `.query` falls back to the other: a warning (default), an error, or quietly. */
export type FallbackMode = 'warn' | 'error' | 'silent';
let fallbackMode: () => FallbackMode = () => 'warn';
/** Set by the steps module from the block settings (`namedFallback`). */
export function useNamedFallback(fn: () => FallbackMode): void {
  fallbackMode = fn;
}

/** How each live property finds an element (the steps module gives the page's ways). */
export interface NamedFinders<T> {
  byKey(el: NamedElement): Promise<T | undefined>;
  byDescription(el: NamedElement): Promise<T | undefined>;
}

/** What finding a named element gave: the thing found, the way that found it, and any fallback warning. */
export interface NamedFound<T> {
  found: T;
  via: 'live' | 'query';
  warning?: string;
}

const warnListeners: ((w: string) => void)[] = [];
/** Be told about fallbacks (the step is flagged, the run log noted). */
export function onNamedFallback(fn: (w: string) => void): void {
  warnListeners.push(fn);
}

/**
 * Find a named element again through `.live` (identity) or `.query` (its description). One that
 * cannot be found falls back to the other with a warning, by the fallback setting; never silently
 * unless the setting says so. Neither found: an error naming both.
 */
export async function findNamed<T>(
  el: NamedElement,
  via: 'live' | 'query',
  finders: NamedFinders<T>,
): Promise<NamedFound<T>> {
  const first = via === 'live' ? finders.byKey : finders.byDescription;
  const other = via === 'live' ? finders.byDescription : finders.byKey;
  const hit = await first(el);
  if (hit !== undefined) return { found: hit, via };
  const mode = fallbackMode();
  const otherVia = via === 'live' ? 'query' : 'live';
  const why =
    via === 'live'
      ? `{{${el.name}.live}} is not on the page by its identity; {{${el.name}.query}} (its description, ${el.description}) is used instead`
      : `{{${el.name}.query}} (${el.description}) finds nothing now; {{${el.name}.live}} (the same element by identity) is used instead`;
  if (mode === 'error')
    throw new PbError(
      'E_STATE',
      why.replace(/ is used instead$/, ' would be used, but the fallback setting is error'),
      {
        possibleCause: 'this may be because the element moved or changed since it was named',
      },
    );
  const back = await other(el);
  if (back === undefined)
    throw new PbError(
      'E_STATE',
      `{{${el.name}}} is found neither by its identity nor by its description (${el.description})`,
      {
        possibleCause: 'this may be because the element is gone from the page since it was named',
      },
    );
  if (mode === 'warn') for (const fn of warnListeners) fn(why);
  return { found: back, via: otherVia, ...(mode === 'warn' ? { warning: why } : {}) };
}
