// The profile editor's operations, as an agent calls them: an entry switched off in a profile and
// brought back (one rule for words, element types and value types: the profile's grammar), the step
// lines that use an entry, a copy that becomes a profile's own, a setting's value with the layer that
// gives it, and taking back what a profile gives.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';
import { readDefinitionFile } from '../data/index.ts';

const SPEC = `import { pb, test } from 'playblocks';

test('one', async () => {
  await pb('ensure the "Code" Textbox is disabled');
  await pb('click the "Save" Button');
});
`;

async function agentIn(dir: string) {
  const registry = await loadRegistry();
  return async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} } as never, registry);
    if (!e.ok) throw Object.assign(new Error(e.err?.msg), { code: e.err?.code });
    return e.items?.[0] as Record<string, unknown>;
  };
}
type Node = { name: string; mark: string; from?: string; value?: unknown; runWide?: boolean };
const entries = async (agent: Awaited<ReturnType<typeof agentIn>>, at: string) =>
  ((await agent('defs.tree', at, '--inherited')).nodes as Node[]).filter((n) => n.name);

test('switch off and bring back: words and element types alike, with the lines that use them', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/a.spec.ts': SPEC });
  const agent = await agentIn(dir);
  await agent('profile.new', 'Pega');
  // The lines that use a state, read by the grammar (a quoted name never counts).
  const u = await agent('defs.usage', 'project/Pega/state/disabled', '--uses');
  assert.deepEqual(u.uses, [
    { file: 'tests/a.spec.ts', line: 4, text: 'ensure the "Code" Textbox is disabled' },
  ]);
  // Off in Pega: folded as switched off there, and the same rule for an element type.
  await agent('defs.change', 'project/Pega/state/disabled', '--action', 'off');
  await agent('defs.change', 'project/Pega/type/Button', '--action', 'off');
  const states = await entries(agent, 'project/Pega/state');
  assert.equal(states.find((n) => n.name === 'disabled')?.mark, 'removed');
  const types = await entries(agent, 'project/Pega/type');
  assert.equal(types.find((n) => n.name === 'Button')?.mark, 'removed');
  for (const f of ['states/disabled.ts', 'element-types/button.ts'])
    assert.equal(readDefinitionFile(join(dir, 'profiles/Pega', f))?.off, true, f);
  // The project itself is untouched.
  assert.equal((await entries(agent, 'project/state')).find((n) => n.name === 'disabled')?.mark, 'locked');
  // Inherit brings it back.
  await agent('defs.change', 'project/Pega/state/disabled', '--action', 'inherit');
  assert.equal(
    (await entries(agent, 'project/Pega/state')).find((n) => n.name === 'disabled')?.mark,
    'locked',
  );
  // What rests on a word goes with it: click's variants.
  await agent('defs.change', 'project/Pega/verb/click', '--action', 'off');
  const verbs = await entries(agent, 'project/Pega/verb');
  assert.equal(verbs.find((n) => n.name === 'middle-click')?.mark, 'removed');
  await agent('defs.change', 'project/Pega/verb/click', '--action', 'inherit');
  // A kind kept in a map of the block is written off there; one in a list gets an entry replacing it.
  await agent('defs.change', 'project/Pega/shortcut/Copy', '--action', 'off');
  await agent('defs.change', 'project/Pega/cause/unfilled-template', '--action', 'off');
  assert.equal(
    (await entries(agent, 'project/Pega/shortcut')).find((n) => n.name === 'Copy')?.mark,
    'removed',
  );
  assert.equal(
    (await entries(agent, 'project/Pega/cause')).find((n) => n.name === 'unfilled-template')?.mark,
    'removed',
  );
  await agent('defs.change', 'project/Pega/shortcut/Copy', '--action', 'inherit');
  await agent('defs.change', 'project/Pega/cause/unfilled-template', '--action', 'inherit');
  assert.equal(readFileSync(join(dir, 'profiles/Pega/profile.ts'), 'utf8').includes('Copy'), false);
  // A setting always has a value: off gives PlayBlocks' own here. An operation is never switched off.
  await agent('defs.change', 'project/Pega/setting/dialogWait', '--action', 'off');
  assert.equal(
    (await entries(agent, 'project/Pega/setting')).find((n) => n.name === 'dialogWait')?.mark,
    'overrides',
  );
  await assert.rejects(
    agent('defs.change', 'project/Pega/operation/defs.tree', '--action', 'off'),
    /part of the program/,
  );
});

test('override, copy under a new name, and reset: an element type in a profile', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const agent = await agentIn(dir);
  await agent('profile.new', 'Pega');
  await agent('defs.copy', 'project/Pega/type/Button', '--to', 'project/Pega');
  await agent('defs.copy', 'PlayBlocks/type/Button', '--to', 'project/Pega', '--key', 'Big Button');
  const types = await entries(agent, 'project/Pega/type');
  assert.equal(types.find((n) => n.name === 'Button')?.mark, 'overrides');
  assert.equal(types.find((n) => n.name === 'Big Button')?.mark, 'own');
  const big = readDefinitionFile(join(dir, 'profiles/Pega/element-types/big-button.ts'));
  assert.deepEqual([big?.kind, big?.name], ['type', 'Big Button']);
  await agent('defs.change', 'project/Pega/type/Button', '--action', 'inherit');
  assert.equal((await entries(agent, 'project/Pega/type')).find((n) => n.name === 'Button')?.mark, 'locked');
  // At the project, a built-in type given again is the project's own too.
  await agent('defs.copy', 'PlayBlocks/type/Loading', '--to', 'project');
  assert.equal((await entries(agent, 'project/type')).find((n) => n.name === 'Loading')?.mark, 'overrides');
  await agent('defs.change', 'project/type/Loading', '--action', 'inherit');
  assert.equal((await entries(agent, 'project/type')).find((n) => n.name === 'Loading')?.mark, 'locked');
  // The two that are anything at all have no find rule, and are copied as they are.
  for (const name of ['Thing', 'Element']) {
    await agent('defs.copy', `PlayBlocks/type/${name}`, '--to', 'project');
    assert.equal((await entries(agent, 'project/type')).find((n) => n.name === name)?.mark, 'overrides');
  }
  await assert.rejects(
    agent('defs.add', 'project', '--kind', 'type', '--key', 'Mystery', '--value', '{"about":"x"}'),
    /says nothing of how it is found/,
  );
});

test("settings carry their value and the layer that gives it; run-wide ones say so; inherit takes a profile's back", async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const agent = await agentIn(dir);
  await agent('profile.new', 'Pega');
  await agent('profile.new', 'Pega/Claims');
  await agent('settings.set', '--key', 'dialogWait', '--value', '4000');
  await agent('settings.set', '--key', 'dialogWait', '--value', '6000', '--profile', 'Pega');
  const at = async (p: string) => (await entries(agent, `${p}/setting`)).find((n) => n.name === 'dialogWait');
  assert.deepEqual(await at('project'), {
    ...(await at('project')),
    mark: 'overrides',
    from: 'project',
    value: 4000,
  });
  assert.equal((await at('project/Pega'))?.mark, 'overrides');
  assert.equal((await at('project/Pega'))?.value, 6000);
  assert.equal((await at('project/Pega/Claims'))?.mark, 'inherited');
  assert.equal((await at('project/Pega/Claims'))?.from, 'profile Pega');
  assert.equal(
    (await entries(agent, 'project/Pega/setting')).find((n) => n.name === 'publish')?.runWide,
    true,
  );
  await agent('defs.change', 'project/Pega/setting/dialogWait', '--action', 'inherit');
  assert.equal((await at('project/Pega'))?.value, 4000);
  assert.equal((await at('project/Pega'))?.from, 'project');
});

test('a word tag switched out of the menus: its words are not offered, the profile tree shows the switch', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
  });
  defineIn(dir, 'tag', 'mouse', { above: true, about: 'Done with the mouse.', words: ['hover over'] });
  const agent = await agentIn(dir);
  await agent('profile.new', 'Pega');
  const menuVerbs = async () => ((await agent('phrases.schema')).grammar as Record<string, string[]>).verb;
  assert.ok((await menuVerbs()).includes('hover over'));
  type Tag = Node & { menus?: boolean };
  const tag = async (at: string) =>
    ((await agent('defs.tree', at, '--inherited')).nodes as Tag[]).find((n) => n.name === 'mouse');
  assert.equal((await tag('project/tag'))?.menus, true);
  // Off in the project: the menus leave out every word done with the mouse; the line still reads.
  const menus = (at: string, on: boolean) =>
    agent('defs.add', at, '--kind', 'tag', '--key', 'mouse', '--value', `{"menus":${on}}`, '--keep');
  await menus('project', false);
  assert.deepEqual(readDefinitionFile(join(dir, 'profiles/default/tags/mouse.ts'))?.parts, {
    above: true,
    about: 'Done with the mouse.',
    words: ['hover over'],
    menus: false,
  });
  const verbs = await menuVerbs();
  assert.deepEqual(
    ['hover over', 'click', 'enter', 'press'].map((v) => [v, verbs.includes(v)]),
    [
      ['hover over', false],
      ['click', false],
      ['enter', true],
      ['press', true],
    ],
  );
  await agent('grammar.read', 'hover over the "Save" Button');
  assert.equal((await tag('project/tag'))?.menus, false);
  // Back on in Pega only: the profile's own change, the project's stays.
  await menus('project/Pega', true);
  assert.equal((await tag('project/Pega/tag'))?.menus, true);
  assert.equal((await tag('project/tag'))?.menus, false);
});
