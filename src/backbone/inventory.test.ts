// The backbone against the word inventory (src/inventory): every decided word and form is carried
// in the backbone, written another way, or left out with its reason; and every backbone word that
// is not in the inventory says where it comes from. Nothing here is stale: each line is checked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CATEGORIES, DROPPED, ENTRIES, UNCOVERED } from '../inventory/index.ts';
import { DEFINITIONS, engineFor, read } from './index.ts';
import {
  ADDED,
  CARRIED,
  CATEGORY_HOW,
  CATEGORY_KINDS,
  DROPPED_BUT_SPELT,
  LEFT_OUT,
  OLDER,
  REWORDED,
} from './inventory-map.ts';

const engine = engineFor();
const reads = (line: string): boolean => read(engine, line, { hints: false }).ok;
/** The backbone words that have a form with this spelling. */
const wordsOf = new Map<string, { key: string; kind: string }[]>();
for (const f of engine.compiled.forms)
  (wordsOf.get(f.text) ?? wordsOf.set(f.text, []).get(f.text))?.push({ key: f.key, kind: f.kind });
const explicit = new Map<string, string>([
  ...CARRIED.map((c) => [c.form, 'carried'] as [string, string]),
  ...REWORDED.map((c) => [c.form, 'reworded'] as [string, string]),
  ...LEFT_OUT.map((c) => [c.form, 'left out'] as [string, string]),
]);
const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** The form as a pattern: `…` is anything, a lone `N` a number. */
const holds = (line: string, form: string): boolean =>
  new RegExp(
    form
      .split('…')
      .map((part) => part.split(/\bN\b/).map(esc).join('\\d+'))
      .join('.+?'),
  ).test(line);

test('every category of the inventory has its place in the backbone: kinds of word, or the templates', () => {
  const kinds = new Set(DEFINITIONS.kinds.map((k) => k.id));
  for (const c of CATEGORIES) {
    const asKinds = CATEGORY_KINDS[c.key];
    const how = CATEGORY_HOW[c.key];
    assert.ok(asKinds || how, `the category ${c.key} has no place`);
    assert.ok(!(asKinds && how), `the category ${c.key} has two places`);
    for (const k of asKinds ?? []) assert.ok(kinds.has(k), `${c.key}: ${k} is not a kind`);
  }
  for (const key of [...Object.keys(CATEGORY_KINDS), ...Object.keys(CATEGORY_HOW)])
    assert.ok(
      CATEGORIES.some((c) => c.key === key),
      `${key} is not a category of the inventory`,
    );
  // Each layer keeps its side. A vocabulary category never maps to a structure kind; a structure
  // category maps to a vocabulary kind only for words the backbone marks fixed (the two contexts
  // are types by their place in a sentence, and fixed like the rest of the structure).
  const layerOf = new Map(DEFINITIONS.kinds.map((k) => [k.id, k.layer]));
  const fixed = new Set(DEFINITIONS.words.filter((w) => w.fixed).map((w) => w.key));
  for (const c of CATEGORIES)
    for (const k of CATEGORY_KINDS[c.key] ?? []) {
      const layer = layerOf.get(k);
      if (c.layer === 'vocabulary') assert.notEqual(layer, 'structure', `${c.key} → ${k}`);
      if (c.layer === 'structure' && layer === 'vocabulary')
        for (const e of ENTRIES.filter((x) => x.category === c.key))
          assert.ok(
            fixed.has(e.key),
            `${e.key} (${c.key}) is of the structure, so the backbone marks it fixed`,
          );
    }
});

test('every word and form of the inventory is carried, written another way, or left out with its reason', () => {
  const missing: string[] = [];
  const wrongKind: string[] = [];
  for (const e of ENTRIES) {
    const kinds = CATEGORY_KINDS[e.category];
    for (const text of new Set([...e.forms.map((f) => f.text)].filter(Boolean))) {
      const words = wordsOf.get(text);
      if (words) {
        // A form of a backbone word: its kind is one the category maps to.
        if (!kinds || !words.some((w) => kinds.includes(w.kind)))
          wrongKind.push(
            `${e.category}: "${text}" is a ${words.map((w) => w.kind).join('/')} in the backbone`,
          );
      } else if (!explicit.has(text)) missing.push(`${e.category}: "${text}" (${e.key})`);
    }
  }
  assert.deepEqual(missing, [], 'forms of the inventory with no place in the backbone');
  assert.deepEqual(wrongKind, [], 'forms carried by a word of a kind their category does not map to');
});

test('each line of the map holds: carried forms read, reworded and left-out forms stay refused', () => {
  const inventoryForms = new Set(ENTRIES.flatMap((e) => e.forms.map((f) => f.text)));
  const seen = new Set<string>();
  for (const row of [...CARRIED, ...REWORDED, ...LEFT_OUT]) {
    assert.ok(
      inventoryForms.has(row.form),
      `"${row.form}" is not a form of the inventory: the line is stale`,
    );
    assert.ok(!seen.has(row.form), `"${row.form}" is listed twice`);
    seen.add(row.form);
  }
  for (const c of CARRIED) {
    assert.ok(reads(c.line), `${c.line} should read (it carries "${c.form}")`);
    assert.ok(holds(c.line, c.form), `${c.line} does not hold "${c.form}"`);
  }
  for (const r of REWORDED) {
    assert.ok(!reads(r.was), `${r.was} should stay refused`);
    assert.ok(reads(r.now), `${r.now} should read`);
    assert.ok(r.why.length > 20);
  }
  for (const l of LEFT_OUT) {
    assert.ok(!reads(l.line), `${l.line} reads: "${l.form}" is carried now, so the line is stale`);
    assert.ok(holds(l.line, l.form));
    assert.ok(l.why.length > 20);
  }
});

test('every backbone word that the inventory does not hold says where it comes from; types are an open set', () => {
  const inInventory = new Set(ENTRIES.flatMap((e) => [e.key, ...e.forms.map((f) => f.text)]));
  const extra = DEFINITIONS.words
    .filter((w) => w.kind !== 'type' && !inInventory.has(w.key))
    .map((w) => w.key);
  assert.deepEqual(extra.sort(), Object.keys(ADDED).sort());
  // The types and contexts the inventory names are types of the backbone.
  const types = new Set(DEFINITIONS.words.filter((w) => w.kind === 'type').map((w) => w.key));
  for (const e of ENTRIES.filter((x) => x.category === 'element-type' || x.category === 'context'))
    assert.ok(types.has(e.key), `${e.key} is a type`);
});

test('a dropped word stays dropped: none is a word of the backbone, but for the one form that says why', () => {
  const spelt = DROPPED.filter((d) => wordsOf.has(d.text)).map((d) => d.text);
  assert.deepEqual(spelt.sort(), Object.keys(DROPPED_BUT_SPELT).sort());
  for (const [word, row] of Object.entries(DROPPED_BUT_SPELT)) {
    assert.ok(!reads(row.refused), `${row.refused} should stay refused ("${word}" is dropped)`);
    assert.ok(row.why.length > 20);
  }
  // A few dropped wordings, each with what is written instead.
  for (const [was, now] of [
    ['click on the Row', 'click the Row'],
    ['type "a" into the "Name" Textbox', 'enter "a" into the "Name" Textbox'],
    ['click the Row inside the Table', 'click the Row in the Table'],
    ['click the Row which is checked', 'click the Row that is checked'],
    ['go to "https://example.com"', 'navigate to "https://example.com"'],
    ['ensure the Row is shown', 'ensure the Row is visible'],
    ['click the second Row', 'click the 2nd Row'],
    [
      'if the Row is checked then click it, otherwise click the Cell',
      'if the Row is checked then click it, else click the Cell',
    ],
  ]) {
    assert.ok(!reads(was), `${was} should stay refused`);
    assert.ok(reads(now), `${now} should read`);
  }
});

test('every older form the inventory lists is sorted or left out, each line checked', () => {
  assert.deepEqual(
    OLDER.map((o) => o.text),
    UNCOVERED.map((u) => u.text),
    'one row for each older form, in the order of the inventory',
  );
  for (const o of OLDER) {
    assert.ok(o.call.length > 10, o.text);
    for (const line of o.now ?? []) assert.ok(reads(line), `${line} should read (${o.text})`);
    for (const line of o.out ?? []) assert.ok(!reads(line), `${line} should stay refused (${o.text})`);
  }
});
