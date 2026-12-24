// A secret that an app cuts into several of its controls: a key in three labels, one in a label and a field, one
// in groups inside each other. Each part stands in the timeline as a control that came, and no mask finds the key
// in any of them. So the words round what came are asked too, whenever the key is told: before the window shows
// it, by a later line of the test, or by a later test alone. The app is a recorded window that shows it at its
// first press, so this runs on every machine.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { filesLeft, freshProject, standsIn } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const KEYS = [
  ['Wqjk', 'zkxv9', 'Jwqh'],
  ['Qzvk', 'xjbqp7'],
  ['Vfgxz', 'Kqwz', 'jjxq4', 'Zvvb'],
];

/** Such a window: the controls it holds, each on a line of its own but for what is in one row. */
function windowOf(children: object[]): object {
  let id = 0;
  const placed = (c: { children?: object[] }): object => ({
    runtimeId: `7.${++id}`,
    rect: [20, 20 + 12 * id, 200, 12],
    ...c,
    ...(c.children ? { children: c.children.map(placed) } : {}),
  });
  return {
    type: 'Window',
    runtimeId: '7.0',
    name: 'Licence',
    rect: [0, 0, 800, 600],
    children: children.map(placed),
  };
}
const says = (name: string) => ({ type: 'Text', name });
const FIRST = [{ type: 'Button', name: 'Show' }, says('Your key')];
const [labels, field, groups] = KEYS as [string[], string[], string[]];
const WITH_KEYS = [
  ...FIRST,
  ...labels.map(says),
  says('is yours. '.repeat(12)),
  says(field[0]!),
  { type: 'Edit', name: 'Rest', value: field[1]! },
  says('Keep it. '.repeat(12)),
  {
    type: 'Group',
    name: 'Third',
    children: [says(groups[0]!), { type: 'Group', children: [says(groups[1]!)] }],
  },
  { type: 'Button', name: groups[2]! },
  says(groups[3]!),
];

test('a secret an app cuts into several controls is in no file in parts, told before the window shows it, after or by a later test', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': `import { pb, profile, test } from 'playblocks';
const tell = async () => {
  for (const [i, parts] of JSON.parse(process.env.THE_KEYS).entries()) await pb('save "' + parts.join('') + '" kept secret as "key' + i + '"');
};
// The first of them tell of none.
for (const when of ['later', 'later and fails', 'lightly', 'before', 'after']) test(when, async () => {
  if (when !== 'lightly') profile({ timeline: 'dense' });
  if (when === 'before') await tell();
  await pb('open the "Licence" App');
  await pb('click the "Show" Button');
  await pb('ensure the "Show" Button is visible');
  if (when.endsWith('fails')) await pb('click the "Nowhere" Button', { timeout: 200 });
  if (when === 'after') await tell();
});
`,
  });
  const window = join(dir, 'window.uia.json');
  writeFileSync(window, JSON.stringify({ states: [windowOf(FIRST), windowOf(WITH_KEYS)] }));
  // The keys stand in no file of the project.
  const env = { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window, THE_KEYS: JSON.stringify(KEYS) };
  await assert.rejects(runTests(dir, {}, env), /1 failed, 4 passed/);
  const files = filesLeft(dir)
    .filter(([p]) => p !== 'window.uia.json')
    .map(([p, text]): [string, string] => [p, text.replace(/[\w+/=]{200,}/g, '')]);
  assert.deepEqual(standsIn(files, new RegExp(KEYS.flat().join('|'), 'g')).slice(0, 20), []);
  // What came is told all the same, and what stands round it.
  const logs = files.filter(([p]) => p.endsWith('/log.jsonl')).map(([, text]) => text);
  assert.equal(logs.filter((text) => /"k":"delta".*"text":"\*{6}/.test(text)).length, 5);
  assert.ok(logs.every((text) => /"text":"Keep it\. /.test(text)));
});
