import assert from 'node:assert/strict';
import { test } from 'node:test';
import { main } from '../cli/index.ts';

const cwd = new URL('../..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const FILE = 'examples/consumer/tests/9-tables-and-rows.spec.ts';
const run = async (...a: string[]) => {
  const e = await main(a, { out: () => {}, cwd, env: {} });
  assert.ok(e.ok, JSON.stringify(e));
  return (e.items as Record<string, unknown>[])[0] as Record<string, unknown>;
};

test('spec.tree lists a file one level at a time, each step with the run log key (file:line:hash)', async () => {
  const top = (await run('spec.tree', FILE)).rows as { at: string; kind: string; line: number }[];
  assert.deepEqual(
    top.map((r) => `${r.at} ${r.kind}`),
    ['2 test', '3 test'],
    'code blocks (imports) are left out by default',
  );
  const inside = (await run('spec.tree', FILE, '--at', '2')).rows as {
    at: string;
    label: string;
    line: number;
    key: string;
  }[];
  const save = inside.find((r) => r.label === 'save "{{users}}" as "people"')!;
  assert.equal(save.at, '2/3');
  assert.equal(save.line, 27);
  assert.match(save.key, /^examples\/consumer\/tests\/9-tables-and-rows\.spec\.ts:27:[0-9a-f]{12}$/);
  assert.equal(((await run('spec.tree', FILE, '--line', '27')).rows as { at: string }[])[0].at, '2/3');
  assert.ok(((await run('spec.tree', FILE, '--find', 'letter')).rows as unknown[]).length >= 1);
});

test('spec.scope gives what is in force at a block, each setting with its layer', async () => {
  const s = await run('spec.scope', FILE, '2/3');
  assert.equal(s.label, 'save "{{users}}" as "people"');
  assert.deepEqual(s.inside, [{ at: '2', kind: 'test', label: (s.inside as { label: string }[])[0].label }]);
  const settings = s.settings as { key: string; from: string }[];
  assert.ok(settings.length > 10);
  assert.ok(settings.every((r) => typeof r.from === 'string'));
  assert.ok(Array.isArray(s.profiles));
  const narrow = await run('spec.scope', FILE, '--line', '27', '--key', 'pause');
  assert.ok((narrow.settings as { key: string }[]).every((r) => r.key.toLowerCase().includes('pause')));
});
