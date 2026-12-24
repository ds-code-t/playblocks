// The doers of values: `save`, `insert` and `set` of a name keep a value, and `replace` the new one it
// makes; `get` reads one and keeps nothing; `log` and its levels write a line; `return` gives a value back;
// `forget` lets saved values go; `track` notes a business entity. Each is done the same way on a
// page and on a driver; where a value is kept, and how it is read, is the kit's.
import { standsFor, textOf } from '../lexicon/index.ts';
import type { Description } from '../element-types/index.ts';
import { NamedElement, thingKept } from '../data/index.ts';
import { recordEvent } from '../records/index.ts';
import { PbError } from '../registry/index.ts';
import { forUse, isKey, onlyReference, references, runQuery } from '../template/index.ts';
import { defineDoer, type DoKit } from './doers.ts';
import type { StepAction } from './grammar.ts';
import { foundBy, wordsFound } from './nameas.ts';
import { underName } from './named.ts';
import { nameAsked, nameFilled, refuseGap } from './slots.ts';
import { isMany, notSeveral } from './tally.ts';
import { track } from './tracked.ts';

/**
 * The element a phrase names, kept: its value now (what is in the field, else what it says it is, else
 * the text on it), its parts, and what it is found again by; or each one where it names several, in a
 * list. The log says which way the value was read. A plural is each one here, as a check reads it:
 * nothing is acted on, so none has to be the one meant.
 */
async function thingOf(a: StepAction, k: Pick<DoKit, 'surface'>): Promise<NamedElement | NamedElement[]> {
  const t = a.target!;
  const many = !('it' in t) && isMany(t);
  const kept: NamedElement[] = [];
  const hits: unknown[] = [];
  const words = wordsFound(foundBy(a), many);
  const type = 'it' in t ? undefined : (t as Description).category;
  await k.surface.each(a, many && t.quantity !== 'any' ? { ...t, every: true } : t, async (hit) => {
    const el = await k.surface.kept(hit, words(kept.length), type);
    const { by } = thingKept(el);
    if (by) recordEvent({ type: 'note', kind: 'value-read', message: `the value is ${by}` });
    kept.push(el);
    hits.push(hit);
  });
  // Of several, `them` is each one, as after a check.
  if (hits.length > 1) await k.surface.them(hits);
  if (many && t.plural && !t.every && kept.length < 2) throw notSeveral(t, kept.length);
  return many || kept.length > 1 ? kept : kept[0]!;
}

/** What a save or a get reads: what it collects, what the phrase before gave, an element, or a value. */
async function valueRead(a: StepAction, k: DoKit): Promise<unknown> {
  if (a.get) return collect(a, k);
  if (a.fromIt) return k.it();
  if (a.target) return thingOf(a, k);
  const v = k.value(a.value ?? '', a.whole);
  // What goes to the ledger leaves the test, which alone could fill a gap in it later.
  if (a.saveTo === 'ledger') refuseGap();
  return v;
}

/** Keep a value by the phrase's saving rules. A name that is over is none to keep: it gives nothing now, nor later. */
for (const w of ['save', 'insert', 'replace'])
  defineDoer(w, async (a, k) => {
    for (const r of references(a.value)) nameAsked(r.raw, true);
    const v = await valueRead(a, k);
    // A key is kept as the name it is; what the phrase gives stays a key, which `it` passes over.
    k.keep(nameFilled(a, k), isKey(v) ? v.name : v, a.value === undefined ? undefined : k.came?.(a.value));
    return v;
  });
// A get keeps nothing: what it read is what the phrase gives, and its `as` names that for the line.
defineDoer('get', valueRead);

/** What a query finds in data, as one flat list. It is given no way to keep anything. */
export async function collect(a: StepAction, k: Pick<DoKit, 'value' | 'it'>): Promise<unknown[]> {
  const { query, from } = a.get!;
  // `Data in {{names}}` is each of what a line saved as several things together.
  const all = query === '$' ? underName(onlyReference(from ?? ''))?.values : undefined;
  const r = runQuery(
    query,
    (all ?? (from === undefined ? k.it() : k.value(from))) as Record<string, unknown>,
  );
  return r === undefined ? [] : Array.isArray(r) ? r : [r];
}

// A line in the run log; at the error level it also fails the step with its message.
for (const w of ['log', 'trace', 'debug', 'warn', 'fail the step'])
  defineDoer(w, async (a, k) => {
    const msg = a.fromIt ? textOf(forUse(k.it())) : k.text(a.value);
    const level = a.level ?? 'info';
    k.say(level, msg);
    if (level === 'error') throw new PbError('E_ASSERT', msg);
  });

/** An element handed back is its value, as `return the "Total" Text` gives it. */
const plainly = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(plainly) : v instanceof NamedElement ? standsFor(v) : v;

// return "x": the value the sentence gives back; the sentence stops after it.
defineDoer('return', async (a, k) => {
  const r = a.fromIt ? plainly(k.it()) : k.value(a.value ?? '');
  return r === null ? undefined : r;
});

defineDoer('forget', async (a, k) => {
  for (const n of a.values ?? []) k.forget(k.text(n));
});

defineDoer('track', async (a, k) => {
  const v = a.fromIt ? k.it() : k.value(a.value ?? '');
  track(k.text(a.trackKind ?? ''), String(v), a.trackRole, k.test?.title());
});
