// The leftover check (scripts/check-leftovers.ts): each rule passes a clean repository and fails on a
// planted case. `npm run check` runs the check on this repository itself.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import {
  checkLeftovers,
  missingFiles,
  historyWords,
  sentencesInCode,
  unreadSentences,
} from './check-leftovers.ts';
import { tempDir } from './testkit.ts';

/** A small Git repository with these files (the check reads the files Git knows). */
function repo(t: Parameters<typeof tempDir>[0], files: Record<string, string>): string {
  const dir = tempDir(t, 'pb-leftovers-');
  for (const [name, text] of Object.entries(files)) {
    const p = join(dir, ...name.split('/'));
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, text);
  }
  execFileSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

const CLEAN = {
  'AGENTS.md': 'Read `docs/plan.md` and [the guide](guide/README.md).\n',
  'docs/plan.md': '# The plan\n\nThe next work.\n',
  'guide/README.md':
    'Steps are sentences: `await pb(\'click the "Save" Button\')`. Back to [the top](../AGENTS.md#top).\n',
  'examples/shop/package.json': '{ "name": "shop" }\n',
  'examples/shop/blocks/theme.ts':
    "import { defineStep, registerCategory } from 'playblocks';\n" +
    "registerCategory('Price Tag', { query: 'css=.price' });\n" +
    "defineStep('set the {theme} theme', async () => {});\n",
  'examples/shop/tests/a.spec.ts':
    "import { expect } from '@playwright/test';\nimport { pb, test } from 'playblocks';\n" +
    "test('a', async () => {\n" +
    "  await pb('navigate to \"' + site + '/a.html\"');\n" +
    '  await pb(\'set the "Dark" theme\');\n' +
    '  await pb(\'click the "Total" Price Tag\');\n' +
    "  if (await pb.test('the \"Cookie\" Button is visible')) await pb('click it');\n" +
    '  await expect(pb(\'wobble the "Save" Button\')).rejects.toThrow(/"wobble" is not a known word/);\n' +
    '});\n',
  'examples/shop/data/apps/shop.yaml': 'login:\n  steps:\n    - \'click the "Sign in" Button\'\n',
};

test('a clean repository has no leftovers', async (t) => {
  const dir = repo(t, CLEAN);
  for (const r of await checkLeftovers(dir)) assert.deepEqual(r.problems, [], r.rule);
});

test('rule 1: a file that points to a file that does not exist', (t) => {
  const dir = repo(t, {
    ...CLEAN,
    'docs/plan.md':
      '# The plan\n\nSee `docs/gone.md`, [the old page](../guide/nope.md) and `src/<module>/README.md`.\n',
    'scripts/x.ts': '// Reads src/missing/index.ts.\nexport const x = 1;\n',
    'src/a/a.test.ts': '// A made-up input: src/made/up.ts\n',
  });
  assert.deepEqual(missingFiles(dir).sort(), [
    'docs/plan.md:3: ../guide/nope.md',
    'docs/plan.md:3: docs/gone.md',
    'scripts/x.ts:1: src/missing/index.ts',
  ]);
});

test('rule 2: a hand-written doc that holds a history word', (t) => {
  const dir = repo(t, {
    ...CLEAN,
    'guide/writing.md': 'Write steps.\nThe `pick` verb is no longer offered.\n',
    'src/steps/README.md': 'The step reader (formerly the phrase table).\n',
    'docs/reference/words.md': 'Generated: a retired word is listed here by its definition.\n',
    'docs/board/chats/x.md': 'A legacy note on the board.\n',
  });
  assert.deepEqual(historyWords(dir).sort(), [
    'guide/writing.md:2: "no longer"',
    'src/steps/README.md:1: "formerly"',
  ]);
});

test('rule 3: a step sentence (examples, guide, docs) the grammar in force does not read, a project step that overlaps it, and a refusal that says the wrong thing', async (t) => {
  const dir = repo(t, {
    ...CLEAN,
    'guide/writing.md': 'Write `await pb(\'clack the "Save" Button\')`.\n',
    'README.md': "```ts\nawait pb('clack it');\n```\n",
    'examples/shop/tests/b.spec.ts':
      "import { expect } from '@playwright/test';\nimport { pb, test } from 'playblocks';\n" +
      "test('b', async () => {\n" +
      '  await pb(\'click the "Total" Price Label\');\n' +
      '  await expect(pb(\'wobble the "Save" Button\')).rejects.toThrow();\n' +
      '  await expect(pb(\'wobble the "Save" Button\')).rejects.toThrow(/no such button/);\n' +
      '  await pb(\'{{verb}} the "Save" Button\', { dynamic: true });\n' +
      "  await pb('reload the page');\n" +
      '});\n',
    // A project step whose pattern the grammar reads too: the line would have two readings.
    'examples/shop/blocks/reload.ts': "defineStep('reload the page', async () => {});\n",
    'examples/shop/data/apps/crm.yaml': 'login:\n  check: \'ensure the "Home" Heading is shwon\'\n',
  });
  const p = await unreadSentences(dir);
  const at = (prefix: string) => p.filter((x) => x.startsWith(prefix));
  assert.equal(p.length, 7, p.join('\n'));
  assert.equal(at('README.md:2: clack it').length, 1);
  assert.equal(at('guide/writing.md:1: clack the "Save" Button').length, 1);
  assert.equal(at('examples/shop/tests/b.spec.ts:4: click the "Total" Price Label').length, 1);
  assert.match(at('examples/shop/tests/b.spec.ts:5:')[0], /the test expects it to fail; it is refused/);
  assert.match(
    at('examples/shop/tests/b.spec.ts:6:')[0],
    /expects \/no such button\/; the reader says: .*"wobble"/,
  );
  assert.match(
    at('examples/shop/tests/b.spec.ts:8: reload the page')[0],
    /the grammar reads, and the project step/,
  );
  assert.equal(at('examples/shop/data/apps/crm.yaml:2: ensure the "Home" Heading is shwon').length, 1);
});

test('a sentence spliced from code reads with the code as a value; a sentence in a variable is not a written one', () => {
  const r = sentencesInCode(
    'x.ts',
    'await pb(`enter "$' +
      "{who}\" into the \"Name\" Textbox`);\nawait pb(sentence);\nawait pb('x', { name: 'a', check: 'ensure the \"A\" Text is visible' });\n",
  );
  assert.deepEqual(
    r.sentences.map((s) => [s.line, s.sentence]),
    [
      [1, 'enter "x" into the "Name" Textbox'],
      [3, 'x'],
      [3, 'ensure the "A" Text is visible'],
    ],
  );
});

test('the check exits non-zero and names the rule', (t) => {
  const dir = repo(t, { ...CLEAN, 'docs/plan.md': 'The legacy reader.\n' });
  const r = spawnSync(process.execPath, [join(import.meta.dirname, 'check-leftovers.ts'), dir], {
    encoding: 'utf8',
  });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /a hand-written doc holds a history word:\n {2}docs\/plan\.md:1: "legacy"/);
});
