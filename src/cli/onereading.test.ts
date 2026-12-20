// One reading of a thing. A description in words is read by the grammar's one reader of a thing,
// wherever it comes in: a step's slot, an agent's find and a query over a snapshot, the query
// language, the dashboard's search and the Workbench's menus. For every thing in the grammar's own
// examples, each way in gives the same reading, and a text the grammar does not read is refused by
// each with the same reason.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import {
  DEFINITIONS,
  EXAMPLES,
  endAt,
  type Reading,
  type ReadingNode,
  read,
  readThing,
  TEMPLATES,
} from '../backbone/index.ts';
import { type Description, thingReader, useThingReader } from '../element-types/index.ts';
import { select } from '../select/index.ts';
import { query, Snapshot, snapshotBackend } from '../snapshot/index.ts';
import { describeText, parseSentence, stepEngine } from '../steps/index.ts';
import { main } from './index.ts';

const isNode = (r: unknown): r is ReadingNode => typeof r === 'object' && r !== null && 'is' in r;

/** Where a node ends with all that hangs from it. */
function fullEnd(n: ReadingNode): number {
  let end = endAt(n) ?? n.at;
  for (const [k, v] of Object.entries(n))
    if (k !== 'is' && k !== 'at')
      for (const x of Array.isArray(v) ? v : [v]) if (isNode(x)) end = Math.max(end, fullEnd(x));
  return end;
}

/** Every thing named in the grammar's own examples, as written there. */
function examplesThings(): string[] {
  const engine = stepEngine();
  const lines = [
    ...EXAMPLES.map((e) => e.text),
    ...DEFINITIONS.words.flatMap((w) => (w.example ? [w.example] : [])),
    ...TEMPLATES.flatMap((t) => (t.example ? [t.example] : [])),
  ];
  const out = new Set<string>();
  for (const line of lines) {
    const r = read(engine, line, { hints: false });
    if (!r.ok) continue;
    const walk = (x: Reading | Reading[] | unknown): void => {
      if (Array.isArray(x)) {
        x.forEach(walk);
        return;
      }
      if (!isNode(x)) return;
      if (x.is.split('/')[0] === 'noun.thing') out.add(line.slice(x.at, fullEnd(x)).trim());
      for (const [k, v] of Object.entries(x)) if (k !== 'is' && k !== 'at') walk(v);
    };
    walk(r.reading);
  }
  return [...out].filter(Boolean);
}

/** A way in's outcome: its reading, or its refusal. */
const outcome = (f: () => unknown): { ok: true; d: unknown } | { ok: false; message: string } => {
  try {
    return { ok: true, d: f() };
  } catch (e) {
    return { ok: false, message: (e as Error).message };
  }
};

const SNAP = new Snapshot({
  url: 'about:blank',
  title: 't',
  viewport: { width: 800, height: 600 },
  html: '<main data-pb-box="0,0,800,600"><button data-pb-box="10,10,80,20">Save</button></main>',
} as never);

test('every way in reads a thing through the one reader and gives its one reading', async (t) => {
  const things = examplesThings();
  assert.ok(things.length > 50, `the examples name things (${things.length})`);
  const engine = stepEngine();
  const given = thingReader();
  const seen: string[] = [];
  useThingReader((text) => {
    seen.push(text.trim());
    return given(text);
  });
  t.after(() => useThingReader(given));
  const cwd = tempDir(t, 'pb-onereading-');
  writeFileSync(join(cwd, 'package.json'), '{ "name": "x", "type": "module" }\n');
  const cli = (...a: string[]) => main(a, { out: () => {}, cwd, env: {} });
  let bound = 0;
  for (const text of things) {
    // The grammar reads every thing its examples name.
    assert.ok(readThing(engine, text).ok, text);
    const want = outcome(() => describeText(text, engine));
    // A step's slot: what `click <thing>` acts on is the same description.
    if (want.ok) {
      const plan = outcome(() => parseSentence(`click ${text}`));
      const target = plan.ok
        ? (plan.d as { actions: { target?: Description }[] }).actions[0]?.target
        : undefined;
      if (target && !('it' in target) && !('list' in target)) {
        assert.deepEqual(target, want.d, `click ${text}`);
        bound++;
      }
    }
    // An agent's find and a query over a snapshot, and the query language's description.
    for (const way of [
      () => query(SNAP, text, { mode: 'full' }),
      () => select(snapshotBackend(SNAP, { mode: 'full' }), text),
    ]) {
      seen.length = 0;
      const got = outcome(way);
      assert.deepEqual(seen, [text], `${text}: read once, by the one reader`);
      if (!want.ok) assert.deepEqual(got, want, text);
    }
  }
  assert.ok(bound > 20, `steps bind the same description (${bound})`);
  // The dashboard's search reads an element by the same reader.
  seen.length = 0;
  await cli('xref', 'the "Pay" Button');
  assert.deepEqual(seen, ['the "Pay" Button']);
  // The Workbench's menus ask what a thing takes of the same reading.
  const fits = await cli('sentence.fits', '--thing', 'the "Name" Textbox');
  assert.equal(fits.ok, true);
});

test("a description the grammar does not read is refused by every way in with the reader's reason", () => {
  const engine = stepEngine();
  for (const text of ['the the Button', 'the "Save" Button the']) {
    const r = readThing(engine, text);
    assert.equal(r.ok, false, text);
    const said = `cannot read "${text}": ${r.ok ? '' : r.message}`;
    assert.deepEqual(
      outcome(() => describeText(text, engine)),
      { ok: false, message: said },
    );
    assert.deepEqual(
      outcome(() => query(SNAP, text)),
      { ok: false, message: said },
    );
    assert.deepEqual(
      outcome(() => select(snapshotBackend(SNAP), text)),
      { ok: false, message: said },
    );
  }
});
