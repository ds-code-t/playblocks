import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { AGENT_GUIDE, agentsGuide } from './agentguide.ts';
import { parseSentence } from '../steps/index.ts';

test('the agent guide goes into AGENTS.md in its own section, and updates in place', (t) => {
  const dir = tempDir(t, 'pb-guide-');
  writeFileSync(join(dir, 'AGENTS.md'), '# Our rules\n\nBe kind.\n');
  const run = () => agentsGuide.run({ write: true }, { cwd: dir } as never);
  assert.deepEqual(run(), { file: 'AGENTS.md', updated: false });
  const once = readFileSync(join(dir, 'AGENTS.md'), 'utf8');
  assert.deepEqual(run(), { file: 'AGENTS.md', updated: true });
  assert.equal(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), once);
  assert.match(once, /^# Our rules\n\nBe kind\.\n\n<!-- playblocks:start/);
});

test("the guide's example sentences are real sentences", () => {
  const sentences = [...AGENT_GUIDE.matchAll(/pb\('((?:[^'\\]|\\.)*)'/g)].map((m) => m[1]);
  assert.ok(sentences.length >= 4);
  for (const s of sentences) assert.doesNotThrow(() => parseSentence(s), s);
  for (const s of [
    'click (the "Save" Button, or the "OK" Button)',
    'ensure 5 is greater than (6, 5, or 4)',
    'end the test as soft failed because "x"',
    'save "{{x}}" as "k" as a secret',
    'save "{{x}}" as "k" keeping the last 3',
  ])
    assert.doesNotThrow(() => parseSentence(s), s);
});
