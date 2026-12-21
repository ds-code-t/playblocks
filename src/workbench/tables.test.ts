// The Workbench's own tables: each a kind of the registry, served to the page, and the colour roles
// each with exactly one colour in the role sheet.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { main } from '../cli/index.ts';
import { kinds } from '../registry/index.ts';
import { STRUCTURES } from './structures.ts';
import {
  BLOCKS,
  COMMANDS,
  pageTables,
  ROLES,
  styleDictionary,
  tutorials,
  WINDOW_CHOICES,
  windowValues,
} from './tables.ts';

const SITE = join(import.meta.dirname, 'site');

test('the role sheet holds one colour for each role the program names, and nothing else', () => {
  const css = readFileSync(join(SITE, 'roles.css'), 'utf8');
  const named = new Set(ROLES.map((r) => r.id));
  assert.equal(named.size, ROLES.length, 'role ids are unique');
  // The dark board and every other role in :root; the light theme may give a role another colour.
  const [root, ...themed] = css.split(/:root\[data-theme="light"\]/);
  const own = [...root.matchAll(/--role-([a-z-]+):/g)].map((m) => m[1]);
  assert.deepEqual([...own].sort(), [...named].sort());
  for (const t of themed)
    for (const [, id] of t.matchAll(/--role-([a-z-]+):/g))
      assert.ok(named.has(id), `the light theme's ${id}`);
});

test('every role a block or a page script names is a role of the program', () => {
  const named = new Set(ROLES.map((r) => r.id));
  for (const b of BLOCKS) assert.ok(named.has(b.role), `${b.type}: ${b.role}`);
  // The roles a page script names as they are written: role('x'), pbRole('x').
  for (const f of readdirSync(SITE).filter((n) => n.endsWith('.js'))) {
    const js = readFileSync(join(SITE, f), 'utf8');
    for (const [, id] of js.matchAll(/\b(?:role|pbRole)\('([a-z-]+)'\)/g))
      assert.ok(named.has(id), `${f}: ${id}`);
    for (const [, id] of js.matchAll(/\broleOf\('([a-z_]+)'\)/g))
      assert.ok(BLOCKS.find((b) => b.type === id)?.role, `${f}: ${id} is a block of the catalog with a role`);
  }
});

test('every role is drawn by something: a block, a page script or a style sheet', () => {
  const files = readdirSync(SITE).filter((n) => /\.(js|css)$/.test(n) && n !== 'roles.css');
  const text = files.map((n) => readFileSync(join(SITE, n), 'utf8')).join('\n');
  const drawn = new Set(BLOCKS.map((b) => b.role));
  for (const [, id] of text.matchAll(/var\(--role-([a-z-]+)\)/g)) drawn.add(id);
  // A script asks for a role by its id, in the call; an id of two words is no other text's, so it
  // counts wherever it is quoted (a role handed on: `group('AND', 'query-all')`).
  for (const [call] of text.matchAll(/\b(?:role|pbRole)\([^\n]*/g))
    for (const [, id] of call.matchAll(/'([a-z-]+)'/g)) drawn.add(id);
  for (const [, id] of text.matchAll(/'([a-z]+-[a-z-]+)'/g)) drawn.add(id);
  // A region is drawn by its name in the look: a key of the region names, or the one outside them all.
  const look = readFileSync(join(SITE, 'look.js'), 'utf8');
  assert.match(look, /pbRole\(`region-\$\{r\}`\)/);
  for (const [, key, outside] of look.matchAll(/^ {4}(\w+): '|s\.region \|\| '(\w+)'/gm))
    drawn.add(`region-${key ?? outside}`);
  assert.deepEqual(
    ROLES.map((r) => r.id).filter((id) => !drawn.has(id)),
    [],
  );
});

test("each word kind's colour role is one a block of a step is drawn in", () => {
  const drawn = new Set(BLOCKS.filter((b) => b.draws).map((b) => b.role));
  for (const k of kinds()) if (k.colour) assert.ok(drawn.has(k.colour), `${k.id}: ${k.colour}`);
});

test('the page is served the same tables as the program holds', () => {
  const box: { window: Record<string, unknown> } = { window: {} };
  runInNewContext(pageTables(), box);
  // Plain copies: values made in the sandbox carry its own prototypes.
  const w = JSON.parse(JSON.stringify(box.window)) as Record<string, unknown>;
  assert.deepEqual(Object.keys(w), [
    'pbBlockCatalog',
    'pbStructures',
    'pbStyleDictionary',
    'pbCommands',
    'pbTutorialList',
    'pbWindowChoices',
  ]);
  assert.deepEqual((w.pbBlockCatalog as { blocks: unknown[] }).blocks, BLOCKS);
  assert.deepEqual(w.pbStructures, JSON.parse(JSON.stringify(STRUCTURES)));
  assert.deepEqual(w.pbStyleDictionary, styleDictionary());
  assert.deepEqual(w.pbCommands, COMMANDS);
  assert.deepEqual(w.pbTutorialList, tutorials());
  assert.deepEqual(w.pbWindowChoices, JSON.parse(JSON.stringify(WINDOW_CHOICES)));
});

test('blocks, styles and commands are kinds of the registry: grammar.words lists each, explained', async () => {
  const words = async (kind: string) => {
    const e = await main(['grammar.words', '--kind', kind], { out: () => {}, cwd: process.cwd(), env: {} });
    assert.ok(e.ok, JSON.stringify(e));
    return (
      e.items as { entries: { key: string; about: string; example: string; where: { file?: string }[] }[] }[]
    )[0].entries;
  };
  const blocks = await words('block');
  assert.deepEqual(blocks.map((e) => e.key).sort(), BLOCKS.map((b) => b.type).sort());
  const styles = await words('style');
  for (const id of ['full-mode', 'secret', '--role-test'])
    assert.ok(
      styles.some((e) => e.key === id),
      id,
    );
  const commands = await words('command');
  assert.deepEqual(commands.map((e) => e.key).sort(), COMMANDS.map((c) => c.id).sort());
  for (const e of [...blocks, ...styles, ...commands]) {
    assert.ok(e.about && e.example, e.key);
    assert.equal(e.where[0].file, 'src/workbench/tables.ts');
  }
});

test("the window's script lists none of the choices its arrangement is made from: it asks for each", () => {
  const js = readFileSync(join(SITE, 'shell.js'), 'utf8');
  for (const of of Object.keys(WINDOW_CHOICES) as (keyof typeof WINDOW_CHOICES)[]) {
    const values = windowValues(of);
    assert.ok(values.includes(WINDOW_CHOICES[of].default), of);
    // Two of them in one list, or compared one after the other, is a copy.
    const one = `['"](?:${values.join('|')})['"]`;
    assert.doesNotMatch(js, new RegExp(`\\[[^\\]]*${one}\\s*,\\s*${one}`), `${of}: a list`);
    assert.doesNotMatch(js, new RegExp(`=== ${one}\\s*\\|\\|[^;\\n]*=== ${one}`), `${of}: a comparison`);
  }
});
