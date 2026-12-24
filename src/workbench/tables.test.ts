// The Workbench's own tables: each a kind of the registry, served to the page, and the colour roles
// each with exactly one colour in the role sheet.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { kinds } from '../registry/index.ts';
import { SAID_BY_READER } from './spec.ts';
import { STRUCTURES } from './structures.ts';
import {
  blockCatalog,
  BLOCKS,
  COMMANDS,
  pageTables,
  ROLES,
  styleDictionary,
  tutorials,
  windowKey,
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
    'pbSaidByReader',
  ]);
  assert.deepEqual((w.pbBlockCatalog as { blocks: unknown[] }).blocks, BLOCKS);
  assert.deepEqual(w.pbStructures, JSON.parse(JSON.stringify(STRUCTURES)));
  assert.deepEqual(w.pbStyleDictionary, styleDictionary());
  assert.deepEqual(w.pbCommands, COMMANDS);
  assert.deepEqual(w.pbTutorialList, tutorials());
  assert.deepEqual(w.pbWindowChoices, JSON.parse(JSON.stringify(WINDOW_CHOICES)));
  assert.deepEqual(w.pbSaidByReader, SAID_BY_READER);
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

test("the window has them as the project's profile says: other words, one switched off, a command more", (t) => {
  const dir = tempDir(t, 'pb-tables-');
  defineIn(dir, 'block', 'pb_log', { above: true, name: 'message', group: 'more', role: 'check' });
  defineIn(dir, 'block', 'pb_table', 'off');
  defineIn(dir, 'style', 'external', { above: true, label: 'From a file', glyph: '→' });
  defineIn(dir, 'style', 'live', 'off');
  defineIn(dir, 'style', '--role-action', { label: 'Doing', help: 'What a step does.' });
  defineIn(dir, 'command', 'view.map', 'off');
  defineIn(dir, 'command', 'focus.chat', { above: true, title: 'Ask', shortcut: 'Ctrl+J' });
  const mine = { title: 'Theme at night', do: 'theme:dark' };
  defineIn(dir, 'command', 'mine.night', { ...mine, menu: 'view', shortcut: 'shift+ctrl+y', about: 'Dark.' });
  defineIn(dir, 'command', 'mine.chat', { title: 'To the Chat', menu: 'focus', click: '#certs' });
  const box: { window: Record<string, unknown> } = { window: {} };
  runInNewContext(pageTables(dir), box);
  const w = JSON.parse(JSON.stringify(box.window)) as {
    pbBlockCatalog: { blocks: (typeof BLOCKS)[number][] };
    pbStyleDictionary: ReturnType<typeof styleDictionary>;
    pbCommands: (typeof COMMANDS)[number][];
    pbTutorialList: { id: string; title: string }[];
  };
  const { blocks } = w.pbBlockCatalog;
  const log = blocks.find((b) => b.type === 'pb_log')!;
  assert.deepEqual([log.name, log.group, log.role], ['message', 'more', 'check']);
  assert.equal(log.help, BLOCKS.find((b) => b.type === 'pb_log')!.help);
  // One switched off is still drawn where a file holds one, so the page has it, marked.
  assert.equal(blocks.length, BLOCKS.length);
  assert.deepEqual(
    blocks.filter((b) => b.off).map((b) => b.type),
    ['pb_table'],
  );
  assert.equal(
    w.pbTutorialList.some((x) => x.id === 'block:pb_table'),
    false,
  );
  assert.ok(w.pbTutorialList.some((x) => x.title === 'How the "message" block works'));
  const { pills, roles } = w.pbStyleDictionary;
  assert.deepEqual(
    [pills.external.label, pills.external.glyph, pills.external.dash],
    ['From a file', '→', '6 3'],
  );
  assert.equal('live' in pills, false);
  assert.equal(roles.action.label, 'Doing');
  const command = (id: string) => w.pbCommands.find((c) => c.id === id);
  assert.equal(command('view.map')?.off, true);
  assert.deepEqual([command('focus.chat')?.title, command('focus.chat')?.shortcut], ['Ask', 'Ctrl+J']);
  // Its menu and its key are written as the window's own, and the operation is the one of what it does.
  const said = { menu: 'View', shortcut: 'Ctrl+Shift+Y', op: 'wb.layout', own: 'new' };
  assert.deepEqual(command('mine.night'), { id: 'mine.night', ...mine, ...said });
  assert.deepEqual([command('mine.chat')?.menu, command('mine.chat')?.palette], ['Focus', true]);
  // Without a project they are PlayBlocks' own.
  assert.equal(blockCatalog().blocks.find((b) => b.type === 'pb_log')!.name, 'log block');
});

test('what the window cannot have is refused, saying why, and never written', async (t) => {
  const dir = tempDir(t, 'pb-tables-');
  const run = async (...a: string[]) =>
    (await main(a, { out: () => {}, cwd: dir, env: {} })).err?.msg ?? 'ok';
  const add = (kind: string, key: string, value: object) =>
    run('defs.add', 'project', '--kind', kind, '--key', key, '--value', JSON.stringify(value));
  const off = (at: string) => run('defs.change', `project/${at}`, '--action', 'off');
  assert.match(
    await add('block', 'pb_mine', { name: 'x', help: 'x', group: 'more', role: 'log' }),
    /draws no block "pb_mine"/,
  );
  assert.match(await add('block', 'pb_log', { above: true, group: 'file' }), /is not for "pb_log"/);
  assert.match(
    await add('block', 'pb_log', { above: true, group: 'mine' }),
    /there is no group "mine" \(step, /,
  );
  assert.match(await add('block', 'pb_log', { above: true, role: 'mine' }), /there is no colour role "mine"/);
  assert.match(await add('style', 'mine', { label: 'x', help: 'x' }), /nothing shows a style "mine"/);
  assert.match(await add('style', 'anchor', { above: true, glyph: 'x' }), /of a block has no glyph/);
  assert.match(await off('style/--role-action'), /never switched off: .*no colour/);
  assert.match(await off('style/full-mode'), /never switched off: it says a fact about its block/);
  const command = (more: object, key = 'mine') =>
    add('command', key, { title: 'Mine', menu: 'View', do: 'reset', ...more });
  assert.match(await add('command', 'mine', { title: 'x', menu: 'View' }), /does one thing/);
  assert.match(await command({ click: '#save' }), /does one thing/);
  assert.match(await add('command', 'file.save', { above: true, do: 'reset' }), /does one thing/);
  assert.match(
    await command({ do: 'nothing:here' }),
    /the window does no "nothing:here" \(it does dashboard, /,
  );
  assert.match(
    await command({ do: undefined, click: '##bad' }),
    /no control of the window is found by "##bad"/,
  );
  assert.match(await command({ menu: ' ' }), /its menu has no name \(File, View, /);
  assert.match(await command({ op: 'wb.layout' }), /"op" is no part of a command/);
  assert.match(await command({ shortcut: 'Ctrl+Foo' }), /unknown key "Foo"/);
  assert.match(await command({ shortcut: 'Ctrl+W' }), /the key "Ctrl\+W" never comes: the browser keeps it/);
  assert.match(await command({ shortcut: 'ctrl+s' }), /the key Ctrl\+S is that of "Save" \(file\.save\)/);
  assert.equal(existsSync(join(dir, 'profiles/default/commands')), false);
  // Once Save has another key, its own is free; a second command of the project's with it is refused.
  assert.equal(await add('command', 'file.save', { above: true, shortcut: 'Ctrl+Shift+S' }), 'ok');
  assert.equal(await command({ shortcut: 'Ctrl+S' }), 'ok');
  assert.match(await command({ shortcut: 'Ctrl+S' }, 'more'), /Ctrl\+S is that of "Mine" \(mine\)/);
  assert.equal(existsSync(join(dir, 'profiles/default/blocks')), false);
  assert.equal(await off('style/live'), 'ok');
  assert.equal(await off('command/view.map'), 'ok');
  const styles = await main(['wb.styles'], { out: () => {}, cwd: dir, env: {} });
  assert.equal(
    (styles.items as { id: string }[]).some((s) => s.id === 'live'),
    false,
  );
});

test('a key is one key however it is written, and one that never comes is told', () => {
  for (const c of COMMANDS) if (c.shortcut) assert.equal(windowKey(c.shortcut), c.shortcut, c.id);
  const as = (...keys: string[]) => keys.map(windowKey);
  assert.deepEqual(as('Shift+Ctrl+Y', 'alt+y', 'cmd+j', 'Control+Shift+Alt+f5', 'ctrl+up', 'Alt+space'), [
    'Ctrl+Shift+Y',
    'Alt+Y',
    'Ctrl+J',
    'Ctrl+Alt+Shift+F5',
    'Ctrl+ArrowUp',
    'Alt+Space',
  ]);
  for (const [key, why] of [
    ['Ctrl', /names what is held/],
    ['Shift+?', /with no Shift/],
    ['Escape', /closes a menu/],
    ['Ctrl+Shift+T', /the browser keeps it/],
    ['Ctrl+KeyA', /written as itself/],
    ['Enter+A', /Enter is held by none/],
    ['', /unknown key/],
  ] as const)
    assert.throws(() => windowKey(key), why, key);
});

test('every tutorial an agent is told of can be started, under the name the project gives its block', async (t) => {
  const dir = tempDir(t, 'pb-tables-');
  defineIn(dir, 'block', 'pb_log', { above: true, name: 'message' });
  defineIn(dir, 'block', 'pb_table', 'off');
  const e = await main(['tutorial.list', '--limit', '500'], { out: () => {}, cwd: dir, env: {} });
  const told = e.items as { id: string; title: string }[];
  assert.equal(told.find((x) => x.id === 'block:pb_log')?.title, 'How the "message" block works');
  assert.equal(
    told.some((x) => x.id === 'block:pb_table'),
    false,
  );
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

test('no style hangs on the role of what holds an element', () => {
  // Blockly writes the role of each block as it draws it, and a step stands inside the one before it: with
  // such a rule the browser goes through every later step at each of them.
  for (const f of readdirSync(SITE).filter((n) => n.endsWith('.css'))) {
    const css = readFileSync(join(SITE, f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].flatMap(([, s]) => s.split(','));
    for (const s of selectors)
      assert.doesNotMatch(s.trim(), /\[role[^\]]*\][^\s>+~]*[\s>+~]+\S/, `${f}: ${s.trim()}`);
  }
});
