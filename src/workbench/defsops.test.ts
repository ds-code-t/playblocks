// The profile editor's operations, as an agent calls them: an entry switched off in a profile and
// brought back (one rule for words, element types and value types: the profile's grammar), the step
// lines that use an entry, a copy that becomes a profile's own, a setting's value with the layer that
// gives it, and taking back what a profile gives.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import type { Envelope } from '../registry/index.ts';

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
  assert.deepEqual(JSON.parse(readFileSync(join(dir, 'profiles/Pega/grammar.json'), 'utf8')).remove, [
    'disabled',
    'Button',
  ]);
  // The project itself is untouched.
  assert.equal((await entries(agent, 'project/state')).find((n) => n.name === 'disabled')?.mark, 'locked');
  // Inherit brings it back.
  await agent('defs.change', 'project/Pega/state/disabled', '--action', 'inherit');
  assert.equal(
    (await entries(agent, 'project/Pega/state')).find((n) => n.name === 'disabled')?.mark,
    'locked',
  );
  // A setting is not switched off: it is a value of the block.
  await assert.rejects(
    agent('defs.change', 'project/Pega/setting/dialogWait', '--action', 'off'),
    /not switched off/,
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
  assert.match(readFileSync(join(dir, 'profiles/Pega/types.selectors.yaml'), 'utf8'), /Big Button:/);
  await agent('defs.change', 'project/Pega/type/Button', '--action', 'inherit');
  assert.equal((await entries(agent, 'project/Pega/type')).find((n) => n.name === 'Button')?.mark, 'locked');
  // At the project, a built-in type given again is the project's own too.
  await agent('defs.copy', 'PlayBlocks/type/Loading', '--to', 'project');
  assert.equal((await entries(agent, 'project/type')).find((n) => n.name === 'Loading')?.mark, 'overrides');
  await agent('defs.change', 'project/type/Loading', '--action', 'inherit');
  assert.equal((await entries(agent, 'project/type')).find((n) => n.name === 'Loading')?.mark, 'locked');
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
