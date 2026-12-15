// The registry of definitions: every shipped entry explains itself (part of `npm run check`).
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import {
  DURATION_UNITS,
  ORDER_WORDS,
  shippedMeanings,
  TEXT_WORDS,
  valueTypeNames,
} from '../lexicon/index.ts';
import { type DefEntry, unexplained } from '../registry/index.ts';
import { stepEngine } from './core.ts';

const ROOT = join(import.meta.dirname, '..', '..');

const shipped = async (): Promise<DefEntry[]> => {
  const e = await main(['grammar.words', '--from', 'PlayBlocks'], { out: () => {}, cwd: ROOT, env: {} });
  assert.ok(e.ok, JSON.stringify(e));
  return ((e.items as Record<string, unknown>[])[0] as { entries: DefEntry[] }).entries;
};

test('every shipped definition has its explanation and an example', async () => {
  const entries = await shipped();
  for (const kind of ['verb', 'type', 'valuetype', 'state', 'template', 'setting', 'signal', 'operation'])
    assert.ok(
      entries.some((e) => e.kind === kind),
      kind,
    );
  assert.deepEqual(unexplained(entries), []);
});

test('every shipped definition names the file it is defined in', async () => {
  const missing = (await shipped()).flatMap((e) =>
    e.where
      .filter((w) => w.file && !existsSync(join(ROOT, w.file)))
      .map((w) => `${e.kind} ${e.key}: ${w.file}`),
  );
  assert.deepEqual(missing, []);
});

test("every example of a word is a line the grammar reads (templates' examples may be a part of a line)", async () => {
  const engine = stepEngine(ROOT);
  const lines = (await shipped()).filter(
    (e) =>
      e.kind !== 'template' &&
      e.where.some((w) => w.file === 'src/backbone/definitions.ts' || w.file === 'src/describe/catalog.ts'),
  );
  assert.ok(lines.length > 300);
  const refused = lines
    .filter((e) => !read(engine, e.example).ok)
    .map((e) => `${e.kind} ${e.key}: ${e.example}`);
  assert.deepEqual(refused, []);
});

test('every behaviour is looked up by the key of a word in the registry', () => {
  const keys = new Set(stepEngine(ROOT).defs.words.map((w) => w.key));
  const behaviours: [string, string][] = [
    ...Object.keys(TEXT_WORDS).map((k): [string, string] => ['comparison word', k]),
    ...Object.keys(ORDER_WORDS).map((k): [string, string] => ['order word', k]),
    ...Object.keys(DURATION_UNITS).map((k): [string, string] => ['unit', k]),
    ...valueTypeNames().map((k): [string, string] => ['value type', k]),
    // A comparison modifier is named by its adverb in a step (docs/open-items.md).
    ...shippedMeanings()
      .filter((m) => m.kind !== 'modifier')
      .map((m): [string, string] => [m.kind, m.word]),
  ];
  assert.ok(behaviours.length > 25);
  assert.deepEqual(
    behaviours.filter(([, key]) => !keys.has(key)).map(([what, key]) => `${what} ${key}`),
    [],
  );
});
