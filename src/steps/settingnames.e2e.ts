// A name in the settings that nothing goes by (a comparison, a composite recipe, a signal switched off) stops
// the test where the settings start to hold: the root profile's before its first step, a named profile's and a
// block's as they begin. A comparison a profile defines itself is one there is.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const header = (settings: string) =>
  `import { profile } from 'playblocks';\n\nexport default profile(${settings});\n`;

const SPEC = `import { expect, log, pb, profile, test } from 'playblocks';

const block = (profile, body = async () => {}) => log('a block', body, { type: 'container', profile });

test('names', async () => {
  await expect(block({ comparison: 'losely' })).rejects.toThrow('no comparison is called "losely"; did you mean "loosely"?');
  await expect(block('Losely')).rejects.toThrow('no comparison is called "losely"');
  await expect(block('Fond')).rejects.toThrow('"signals.page-not-fond" in profiles/Fond/profile.ts: there is no signal "page-not-fond"; did you mean "page-not-found"?');
  await expect(block({ composite: 'nosuch' })).rejects.toThrow('there is no composite recipe "nosuch"');
  await expect(block({ composite: { recipe: 'nosuch' } })).rejects.toThrow('there is no composite recipe "nosuch"');
  expect(() => profile({ comparison: 'losely' })).toThrow('no comparison is called "losely"');
});
test('there', async () => {
  await block('Shop', () => pb('ensure "Ada" is "ada"'));
  await block({ comparison: 'loosely', signals: { 'sold-out': 'off' } }, () => pb('ensure "Ada" is "ada"'));
});
`;

test('a comparison, a recipe or a signal nobody has is refused where the settings that name it begin to hold', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'names.spec.ts': SPEC,
    'profiles/default/profile.ts': header(
      "{ signals: { 'sold-out': { about: 'x', on: { text: ['Sold out'] } }, 'page-not-found': 'off' } }",
    ),
    'profiles/Losely/profile.ts': header("{ comparison: 'losely' }"),
    'profiles/Fond/profile.ts': header("{ signals: { 'page-not-fond': 'off' } }"),
    'profiles/Shop/profile.ts': header("{ comparison: 'downwards', signals: { 'sold-out': 'off' } }"),
    'profiles/Shop/downwards.ts':
      "import { define } from 'playblocks';\n\nexport default define('adverb', 'downwards', { about: 'x', appliesTo: { comparison: '' }, meaning: { compare: (have, want) => have.toLowerCase() === want } });\n",
  });
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed], [2, 0]);
  // The root profile's stop every test.
  const root = join(dir, 'profiles/default/profile.ts');
  const errors = async (settings: string) => {
    writeFileSync(root, header(settings));
    await assert.rejects(runTests(dir, { grep: 'there' }), /1 failed/);
    return readFileSync(join(dir, '.playblocks/last-run.json'), 'utf8');
  };
  assert.match(
    await errors("{ comparison: 'losely' }"),
    /setting \\"comparison\\" \([^)]+\): no comparison is called \\"losely\\"/,
  );
  assert.match(
    await errors("{ signals: { 'page-not-fond': 'off' } }"),
    /\\"signals\.page-not-fond\\" in profiles\/default\/profile\.ts: there is no signal/,
  );
});
