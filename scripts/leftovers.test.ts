// The leftover check (scripts/check-leftovers.ts): each rule passes a clean repository and fails on a
// planted case. `npm run check` runs the check on this repository itself.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import {
  checkLeftovers,
  conflictMarks,
  missingFiles,
  historyWords,
  missingOperations,
  sentencesInCode,
  unreadPieces,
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
  'examples/shop/profiles/default/element-types/price-tag.ts':
    "import { define } from 'playblocks';\n\n" +
    "export default define('element type', 'Price Tag', { query: 'css=.price' });\n",
  'examples/shop/tests/a.spec.ts':
    "import { expect } from '@playwright/test';\nimport { pb, test } from 'playblocks';\n" +
    "test('a', async () => {\n" +
    "  await pb('navigate to \"' + site + '/a.html\"');\n" +
    '  await pb(\'click the "Total" Price Tag\');\n' +
    "  if (await pb.test('the \"Cookie\" Button is visible')) await pb('click it');\n" +
    '  await expect(pb(\'wobble the "Save" Button\')).rejects.toThrow(/"wobble" is not a known word/);\n' +
    '});\n',
  'examples/shop/data/apps/shop.yaml': 'login:\n  steps:\n    - \'click the "Sign in" Button\'\n',
};

test('a clean repository has no leftovers', async (t) => {
  const dir = repo(t, CLEAN);
  for (const r of (await checkLeftovers(dir)).rules) assert.deepEqual(r.problems, [], r.rule);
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

test('rule 3: a step sentence (examples, guide, docs) the grammar in force does not read, and a refusal that says the wrong thing', async (t) => {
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
      '});\n',
    'examples/shop/data/apps/crm.yaml': 'login:\n  check: \'ensure the "Home" Heading is shwon\'\n',
  });
  const p = await unreadSentences(dir);
  const at = (prefix: string) => p.filter((x) => x.startsWith(prefix));
  assert.equal(p.length, 6, p.join('\n'));
  assert.equal(at('README.md:2: clack it').length, 1);
  assert.equal(at('guide/writing.md:1: clack the "Save" Button').length, 1);
  assert.equal(at('examples/shop/tests/b.spec.ts:4: click the "Total" Price Label').length, 1);
  assert.match(at('examples/shop/tests/b.spec.ts:5:')[0], /the test expects it to fail; it is refused/);
  assert.match(
    at('examples/shop/tests/b.spec.ts:6:')[0],
    /expects \/no such button\/; the reader says: .*"wobble"/,
  );
  assert.equal(at('examples/shop/data/apps/crm.yaml:2: ensure the "Home" Heading is shwon').length, 1);
});

test('rule 4: a piece of the step language reads as a line or as the piece it is; code, commands and single words are left alone', async (t) => {
  const dir = repo(t, {
    ...CLEAN,
    'guide/writing.md': [
      'A line: `click the "Save" Button`. A thing: `the Row with a checked Checkbox`. A claim: `is displayed`.',
      'A filter: `containing "A"`. A word of the registry: `more than`. A save option: `kept secret`.',
      'A hole stands for a piece: `in the "Orders" Table, ...`, `click … 3 times` and `drag ... to ...`.',
      'Left alone: `npm run check`, `chat send "hello"`, `grammar.card`, `--since <code>`, `maxRetries`,',
      '`data/users/alice.yaml`, `step(sentence)`, `act click \'the "Go" Button\'`, `{ "cold": false }`,',
      '`loosely` and `"Save"`.',
      '',
      '```',
      'click the "Save" Button, then wait for 1 second',
      '```',
      '',
      '```sh',
      'the Button "Save" the',
      '```',
      '',
    ].join('\n'),
  });
  const r = await checkLeftovers(dir);
  for (const rule of r.rules) assert.deepEqual(rule.problems, [], rule.rule);
  // The nine inline pieces and the line of the block with no language; nothing else is a piece.
  assert.equal(r.read.pieces, 10);
});

test('rule 4: a piece the grammar reads as no line and as no piece is listed with what the reader says; the plan, the open items and the review are not read', async (t) => {
  const wrong = 'Not built: `the Button "Save" the`.\n';
  const dir = repo(t, {
    ...CLEAN,
    'guide/writing.md': [
      'Wrong: `the Button "Save" the`, `is containing "A" displayed`, `click the wobble Button`,',
      '`click ... the the`, `the Row with a wobbly Cell ...` and `wobble the "Save" Button`.',
      '',
      '```text',
      'ensure the "Save" Button visible is',
      '```',
      '',
    ].join('\n'),
    'docs/plan.md': `# The plan\n\n${wrong}`,
    'docs/open-items.md': wrong,
    'docs/review/report.md': wrong,
    // A project's page is read with the project's own words: its element type.
    'examples/shop/README.md':
      'Its own words: `the "Total" Price Tag`. Wrong: `the Price Tag "Total" the`.\n',
  });
  const p = await unreadPieces(dir);
  const at = (prefix: string) => p.filter((x) => x.startsWith(prefix));
  assert.equal(p.length, 8, p.join('\n'));
  assert.match(at('guide/writing.md:1: `the Button "Save" the`')[0], /it reads as no line and as no piece/);
  assert.match(at('guide/writing.md:1: `is containing "A" displayed`')[0], /cannot stand here/);
  assert.match(at('guide/writing.md:1: `click the wobble Button`')[0], /"wobble" is not a known word/);
  assert.match(at('guide/writing.md:2: `click ... the the`')[0], /with each hole filled/);
  assert.match(at('guide/writing.md:2: `the Row with a wobbly Cell ...`')[0], /"wobbly" is not a known word/);
  // A first word the grammar does not have, in a piece that holds `the`: a step, not a command.
  assert.match(at('guide/writing.md:2: `wobble the "Save" Button`')[0], /"wobble" is not a known word/);
  assert.equal(at('guide/writing.md:5: `ensure the "Save" Button visible is`').length, 1);
  assert.equal(at('examples/shop/README.md:1: `the Price Tag "Total" the`').length, 1);
});

test('a sentence spliced from code reads with the code as a value; a sentence in a variable is not a written one', () => {
  const r = sentencesInCode(
    'x.ts',
    'await pb(`enter "$' +
      "{who}\" into the \"Name\" Textbox`);\nawait pb(sentence);\nawait pb('x', { name: 'a', check: 'ensure the \"A\" Text is visible' });\n",
  );
  assert.deepEqual(
    r.map((s) => [s.line, s.sentence]),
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

test('rule 6: a page that calls an operation there is none of, or with an option it does not take', async (t) => {
  const dir = repo(t, {
    ...CLEAN,
    'guide/writing.md':
      'Run `keys.show users`, `defs_add project --kind state` and `grammar.prove --nothing`.\nThen `keys.burn users`.\nThe event `keys.gone` and `npx playblocks keys.list --limit 3`.\n',
    'docs/reference/grammar-backbone-math.md': 'Keep it with `grammar.shelve file.json`.\n',
    'docs/plan.md': 'To build: `keys.later users`.\n',
  });
  assert.deepEqual((await missingOperations(dir)).sort(), [
    'docs/reference/grammar-backbone-math.md:1: `grammar.shelve file.json`: there is no operation grammar.shelve',
    'guide/writing.md:1: `grammar.prove --nothing`: grammar.prove takes no --nothing',
    'guide/writing.md:2: `keys.burn users`: there is no operation keys.burn',
  ]);
});

/** A plan both sides of a rebase add a step to, stopped where they meet; Git writes the marks. */
function stoppedRebase(t: Parameters<typeof tempDir>[0], name: string, style: string, eol = '\n'): string {
  const plan = (step: string) =>
    ['# The plan', '', '- **1. A step.** It waits on nothing.', step, ''].join(eol);
  const dir = repo(t, { ...CLEAN, [name]: plan('') });
  const git = (...args: string[]) =>
    spawnSync(
      'git',
      ['-c', 'user.name=a', '-c', 'user.email=a@example.com', '-c', `merge.conflictStyle=${style}`, ...args],
      { cwd: dir, encoding: 'utf8' },
    );
  const commit = (step: string) => {
    writeFileSync(join(dir, ...name.split('/')), plan(step));
    git('add', '-A');
    assert.equal(git('commit', '-q', '-m', 'A step').status, 0);
  };
  git('config', 'core.autocrlf', 'false');
  commit('');
  git('branch', 'ours');
  commit('- **2. Theirs.** It waits on nothing.');
  git('branch', 'theirs');
  git('checkout', '-q', 'ours');
  commit('- **2. Ours.** It waits on nothing.');
  assert.notEqual(git('rebase', 'theirs').status, 0, 'the rebase stops at the conflict');
  return dir;
}

test('rule 7: the marks of a rebase that stopped, in a page whose two sides are both plan steps', async (t) => {
  const dir = stoppedRebase(t, 'docs/plan.md', 'merge');
  const marks = ['docs/plan.md:4: <<<<<<<', 'docs/plan.md:6: =======', 'docs/plan.md:8: >>>>>>>'];
  assert.deepEqual(conflictMarks(dir), marks);
  // Taken as resolved with the marks left in, as for a commit, they are told as before.
  execFileSync('git', ['add', '-A'], { cwd: dir });
  assert.deepEqual(
    (await checkLeftovers(dir)).rules.flatMap((r) => r.problems),
    marks,
  );
});

test('rule 7: with what both sides came from shown, lines that end as Windows ends them, and a name in another alphabet', (t) => {
  const dir = stoppedRebase(t, 'docs/план.md', 'diff3', '\r\n');
  assert.deepEqual(conflictMarks(dir), [
    'docs/план.md:4: <<<<<<<',
    'docs/план.md:6: |||||||',
    'docs/план.md:8: =======',
    'docs/план.md:10: >>>>>>>',
  ]);
});

test('rule 7: every file is asked, one that is not whole code too; a line that only looks like a mark is none', async (t) => {
  const mark = (c: string) => c.repeat(7);
  const dir = repo(t, {
    ...CLEAN,
    'src/site/vendor/lib.js': `a();\n${mark('=')}\nb();\n`,
    'docs/board/messages/m.md': `${mark('>')} a commit\n`,
    'examples/shop/tests/b.spec.ts': `${mark('<')} HEAD\nawait pb('click it');\n`,
    LICENSE: `The licence\n${mark('=')}`,
    'docs/looks.md': [
      'A heading',
      '='.repeat(8),
      '='.repeat(6),
      `${mark('<')}HEAD`,
      ` ${mark('=')}`,
      `${mark('>')}>`,
      `a ${mark('=')}`,
      '',
    ].join('\n'),
  });
  mkdirSync(join(dir, 'other'));
  execFileSync('git', ['init', '-q'], { cwd: join(dir, 'other') });
  writeFileSync(join(dir, 'other', 'a.md'), 'A repository of its own.\n');
  const { rules } = await checkLeftovers(dir);
  assert.deepEqual(rules.flatMap((r) => r.problems).sort(), [
    'LICENSE:2: =======',
    'docs/board/messages/m.md:1: >>>>>>>',
    'examples/shop/tests/b.spec.ts:1: <<<<<<<',
    'src/site/vendor/lib.js:2: =======',
  ]);
});
