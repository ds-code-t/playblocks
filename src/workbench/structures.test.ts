// The table of structures: each row is read as what it says, its choices that are words of the
// grammar are named by their set, and the page is served the same words the reader takes.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { loadRegistry } from '../cli/index.ts';
import { emitSpec, parseSpec } from './spec.ts';
import { GROUPS, packageNames, STRUCTURES, WORD_SETS } from './structures.ts';
import { ROLES } from './tables.ts';

const site = (f: string) => readFileSync(join(import.meta.dirname, 'site', f), 'utf8');

test("each structure's example is read as its kind and written back byte for byte", () => {
  for (const s of STRUCTURES) {
    const src = `${s.example}\n`;
    const { blocks, trailer } = parseSpec(src, { flows: ['checkout'] });
    assert.equal(blocks.length, 1, s.name);
    assert.equal(blocks[0].kind, s.kind, `${s.name}: ${s.example}`);
    assert.equal(emitSpec({ blocks, trailer }), src, s.name);
  }
});

test("each name of the package a structure's example uses is one an edited file imports", () => {
  const names = new Set(readFileSync(join(import.meta.dirname, '..', 'index.ts'), 'utf8').match(/\w+/g));
  const imported = packageNames();
  for (const s of STRUCTURES)
    for (const [, name] of s.example.matchAll(/(?<![.\w$'"])(\w+)(?=[(\x60.])/g))
      if (names.has(name)) assert.ok(imported.includes(name), `${s.name}: ${name}`);
  for (const name of ['pb', 'step', 'test', 'flow', 'yaml']) assert.ok(imported.includes(name), name);
});

test('every kind of the spec model has a structure, and each names a group, a role and a block that exist', () => {
  const kinds = new Set(STRUCTURES.map((s) => s.kind));
  for (const k of ['step', 'group', 'log', 'table', 'test', 'describe', 'parked', 'flow', 'loop', 'lock'])
    assert.ok(kinds.has(k as never), k);
  for (const k of ['screen', 'repeat', 'if', 'data', 'call', 'code']) assert.ok(kinds.has(k as never), k);
  const roles = new Set(ROLES.map((r) => r.id));
  const js = ['blocks.js', 'flowblocks.js', 'sentence.js'].map(site).join('\n');
  for (const s of STRUCTURES) {
    assert.ok(
      GROUPS.some((g) => g.id === s.group),
      s.name,
    );
    // A block names its role; a structure with no block of its own names none.
    assert.equal(!!s.role, !!s.block, s.name);
    if (!s.block) continue;
    assert.ok(roles.has(s.role!), `${s.name}: ${s.role}`);
    assert.match(
      js,
      new RegExp(`(B\\.Blocks\\.${s.block} =|type: '${s.block}'|Blocks\\[?'?${s.block})`),
      s.block,
    );
    // Every field a part names is a field the block draws.
    for (const p of s.parts) if (p.field) assert.ok(js.includes(`'${p.field}'`), `${s.block}: ${p.field}`);
  }
});

test('the structures whose steps run again each pass are the loops: the repeat, the loop in code and the whenever block', () => {
  assert.deepEqual(
    STRUCTURES.filter((s) => s.runsAgain)
      .map((s) => s.block)
      .sort(),
    ['pb_loop', 'pb_repeat', 'pb_whenever'],
  );
});

test("a value in a step is the sentence's value block: no page script defines a block of its own for a value, or folds steps into one", () => {
  for (const f of readdirSync(join(import.meta.dirname, 'site')).filter((x) => x.endsWith('.js'))) {
    const text = site(f);
    assert.doesNotMatch(text, /setOutput\(true, 'Pill'\)/, `${f} defines a value block of its own`);
    assert.doesNotMatch(text, /pb-folded|\{\{step: \$\{/, `${f} folds steps into a value`);
  }
});

test("a part's choices that are words of the grammar name their set: no row lists one, and the page is served the same words", async () => {
  const sets = Object.entries(WORD_SETS).map(([name, set]) => ({ name, words: new Set(set.words()) }));
  for (const s of STRUCTURES)
    for (const p of s.parts)
      if (p.kind === 'choice')
        for (const c of p.choices)
          for (const set of sets)
            assert.ok(
              !set.words.has(c.value) && !set.words.has(c.label),
              `${s.name}: the choice "${c.value}" of ${p.key} is a word of ${set.name}: name the set (words: '${set.name}')`,
            );
  // The menus are filled from the grammar the page is served, under the set's name.
  const reg = await loadRegistry();
  const schema = (await reg
    .get('phrases.schema')
    .run({} as never, { cwd: process.cwd() } as never)) as Record<string, unknown>;
  for (const s of STRUCTURES)
    for (const p of s.parts) {
      if (p.kind === 'words')
        assert.deepEqual(schema[p.words], WORD_SETS[p.words].words(), `${s.name}: ${p.key}`);
      if (p.kind === 'form') assert.ok(Array.isArray(schema[p.forms]), `${s.name}: ${p.key} (${p.forms})`);
    }
});
