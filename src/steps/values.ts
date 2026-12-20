// The doers of values: `save`, `insert` and `set` of a name keep a value; `get` collects matches,
// properties or query results; `log` and its levels write a line; `return` gives a value back;
// `forget` lets saved values go; `track` notes a business entity. Each is done the same way on a
// page and on a driver; where a value is kept, and how it is read, is the kit's.
import { PbError } from '../registry/index.ts';
import { nameForQuery, resolve, runQuery } from '../template/index.ts';
import { defineDoer, type DoKit } from './doers.ts';
import type { StepAction } from './grammar.ts';
import { track } from './tracked.ts';

/** What a person reads of the element a phrase names (a field's value, else its text). */
async function readOf(a: StepAction, k: DoKit): Promise<string> {
  let v = '';
  await k.surface.each(a, a.target!, async (hit) => {
    v = (await k.surface.look(hit)).text ?? '';
  });
  return v;
}

/** Keep a value by the phrase's saving rules: what the phrase before gave, a count, an element's text, or a value. */
async function keepValue(a: StepAction, k: DoKit): Promise<unknown> {
  // save … matching / save the "x" of …: what it collects is kept, as `get` keeps it.
  if (a.get) return getValues(a, k);
  let v: unknown;
  if (a.fromIt) {
    // save as "x": the full result of the phrase just before.
    v = k.it();
    if (v === undefined)
      throw new PbError('E_INPUT', 'the phrase before returned nothing to save', {
        possibleCause:
          'this may be because the phrase before returned nothing to save (a value or an element can be saved: save "{{x}}" as "y", save the "Total" Text as "y")',
      });
  } else if (a.target && a.expect === 'count') v = await k.surface.count(a, a.target);
  else if (a.target) v = await readOf(a, k);
  else v = k.value(a.value ?? '');
  k.keep(a, v);
  return v;
}
for (const w of ['save', 'insert']) defineDoer(w, keepValue);

/** Every text leaf in a value, wherever it is nested (a value that is not text becomes text). */
function leaves(v: unknown, out: string[] = []): string[] {
  if (v === null || v === undefined) return out;
  if (Array.isArray(v)) for (const x of v) leaves(x, out);
  else if (typeof v === 'object') for (const x of Object.values(v)) leaves(x, out);
  else out.push(String(v));
  return out;
}

/** Every value of a property, wherever it is nested. */
function propertyValues(v: unknown, name: string, out: unknown[] = []): unknown[] {
  if (Array.isArray(v)) for (const x of v) propertyValues(x, name, out);
  else if (v && typeof v === 'object') {
    for (const [key, x] of Object.entries(v)) {
      if (key === name) out.push(x);
      else propertyValues(x, name, out);
    }
  }
  return out;
}

/**
 * get: collect matches, properties or query results from text, data or elements. Results come back
 * as one flat list; each item's list is kept under its own name (the match's name, the property's
 * name) unless the step names a key. With `keep` false nothing is kept (a loop over what it gets).
 */
export async function getValues(a: StepAction, k: DoKit, keep = true): Promise<unknown[]> {
  const g = a.get!;
  let source: unknown;
  if (g.from?.target) {
    if (!k.copies)
      throw new PbError('E_UNSUPPORTED', `"${a.word}" from elements needs a browser page`, {
        possibleCause: "this may be because the step runs in an app, whose elements have no page's copies",
      });
    source = await k.copies(g.from.target);
    if (!g.items.length) {
      if (a.saveAs === undefined)
        throw new PbError('E_INPUT', 'say where to save the elements: get ... as "name"', {
          possibleCause:
            'this may be because the phrase gives no name to save them as (get the Rows as "rows")',
        });
      if (keep) k.keep(a, source);
      return source as unknown[];
    }
  } else if (g.from?.value !== undefined) {
    source = k.value(g.from.value);
  } else {
    source = k.it();
    if (source === undefined)
      throw new PbError('E_INPUT', 'say where to get it from: get ... from "{{value}}"', {
        possibleCause: 'this may be because the phrase before returned nothing, so there is no "it" to read',
      });
  }
  const all: unknown[] = [];
  const named: [string, unknown[]][] = [];
  for (const item of g.items) {
    let found: unknown[];
    let name: string | undefined;
    if ('match' in item) {
      name = item.match;
      const pattern = item.pattern ?? resolve(`{{data:patterns.${nameForQuery(item.match)}}}`);
      if (typeof pattern !== 'string' || !pattern)
        throw new PbError('E_NOT_FOUND', `no pattern named "${item.match}" in the pattern library`, {
          possibleCause: `this may be because data/patterns has no ${item.match} (a pattern written in place, "${item.match}" matching "...", needs none)`,
        });
      const re = new RegExp(pattern, 'g');
      // One capturing group gives that group; otherwise the whole match.
      found = leaves(source).flatMap((t) => [...t.matchAll(re)].map((m) => (m.length === 2 ? m[1] : m[0])));
    } else if ('property' in item) {
      name = item.property;
      found = propertyValues(source, item.property);
    } else {
      const r = runQuery(item.query, source as Record<string, unknown>);
      found = r === undefined ? [] : Array.isArray(r) ? r : [r];
    }
    all.push(...found);
    // A named item is kept under its name. A query with no name is the phrase's result, so
    // `get …, then save it as "name"` can keep it (the following save holds the key).
    if (a.saveAs === undefined && name !== undefined) named.push([name, found]);
  }
  if (!keep) return all;
  if (a.saveAs !== undefined) k.keep(a, all);
  else for (const [name, found] of named) k.keep({ ...a, saveAs: name }, found);
  return all;
}
defineDoer('get', (a, k) => getValues(a, k));

// A line in the run log; at the error level it also fails the step with its message.
for (const w of ['log', 'trace', 'debug', 'warn', 'fail the step'])
  defineDoer(w, async (a, k) => {
    const msg = k.text(a.value);
    const level = a.level ?? 'info';
    k.say(level, msg);
    if (level === 'error') throw new PbError('E_ASSERT', msg);
  });

// return "x": the value the sentence gives back; the sentence stops after it.
defineDoer('return', async (a, k) => {
  const r = k.value(a.value ?? '');
  return r === null ? undefined : r;
});

defineDoer('forget', async (a, k) => {
  for (const n of a.values ?? []) k.forget(k.text(n));
});

defineDoer('track', async (a, k) => {
  const v = a.fromIt ? k.it() : k.value(a.value ?? '');
  track(k.text(a.trackKind ?? ''), String(v), a.trackRole, k.test?.title());
});
