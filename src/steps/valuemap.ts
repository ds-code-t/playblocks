// The value map (Dan, voice, 2026-12-04 14:52 to 15:06, locked): one map for the run and one for the
// current test. Each entry has its fixed id, its value, when it was saved, where it was saved from,
// for the run map which test saved it last, and its attributes. Masked values stay masked here.
import {
  currentScope,
  getTestScope,
  readRunStore,
  type Scope,
  useFromMask,
  type ValueMeta,
} from '../data/index.ts';
import { maskDeep, maskText } from '../template/index.ts';

// A sentence a value was saved from shows with its secrets masked, as logs do (R12-7).
useFromMask(maskText);

export interface ValueEntry extends ValueMeta {
  key: string;
  value: unknown;
  /** Set when any part of the value was masked: shown masked, never edited back in. */
  masked?: boolean;
}

const shown = (v: unknown): { value: unknown; masked?: boolean } => {
  const m = maskDeep(v);
  return JSON.stringify(m) === JSON.stringify(v) ? { value: m } : { value: m, masked: true };
};

const withMaskedFrom = (m: ValueMeta): ValueMeta => ({ ...m, from: maskText(m.from) });

const entriesOf = (s: Scope | undefined): ValueEntry[] =>
  s
    ? [...s.values.keys()].map((key) => ({
        key,
        ...withMaskedFrom(s.meta.get(key) ?? { id: '', at: '', from: '', attrs: [] }),
        ...shown(s.values.get(key)),
      }))
    : [];

/** The value maps: the current test's (its own saves and its master block's) and the run's. */
export function valueMap(from: Scope = currentScope()): { test: ValueEntry[]; run: ValueEntry[] } {
  const t = getTestScope() ?? from;
  const master = t.parent && t.parent.kind === 'step' ? t.parent : undefined;
  const d = readRunStore();
  const run: ValueEntry[] = Object.entries(d.values).map(([key, v]) => ({
    key,
    ...withMaskedFrom(d.meta?.[key] ?? { id: '', at: '', from: '', attrs: [] }),
    ...shown(v),
  }));
  return { test: [...entriesOf(master), ...entriesOf(t)], run };
}
