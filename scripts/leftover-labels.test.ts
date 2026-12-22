import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { labelledNames, labelledWords, labelsIn } from './leftover-labels.ts';
import { tempDir } from './testkit.ts';

test('a file name with a number is a build label; e2e is the kind of test', () => {
  assert.deepEqual(
    labelledNames([
      'src/steps/stage7.ts',
      'src/steps/sprint3.e2e.ts',
      'src/steps/held-2030-01-02.test.ts',
      'src/steps/tags.ts',
      'src/workbench/e2ereveal.ts',
      'src/agent/snapdiff.e2e.ts',
      'src/snapshot/corpus/site-2.json',
      'examples/consumer/tests/19-unfilled-templates.spec.ts',
    ]),
    [
      "src/steps/stage7.ts: a number in the file's name",
      "src/steps/sprint3.e2e.ts: a number in the file's name",
      "src/steps/held-2030-01-02.test.ts: a number in the file's name",
    ],
  );
});

test('a comment with a date, a build number, an id or a credit is reported, wherever it stands', () => {
  const text = [
    '// A cache per run (decided 2030-01-02).',
    "const when = '2030-01-02'; // the day the sample starts",
    '/** Kept whole (batch 4, Z123; see Y7-2). */',
    'const phase = 2; // the second phase of the handshake',
    '// Q9: a card in place, never a popup.',
    'type Kind =',
    '  /** Shown first (Dan, 14:24). */',
    "  | 'one'",
    "  | 'two';",
    'const page = `',
    '  // the menu stays open (GUI plan)',
    '  open(${/* round 3 */ when});',
    '`;',
  ].join('\n');
  assert.deepEqual(labelsIn('a.test.ts', text), [
    '1: a date: // A cache per run (decided 2030-01-02).',
    "3: a build's number: /** Kept whole (batch 4, Z123; see Y7-2). */",
    "5: a decision's id: // Q9: a card in place, never a popup.",
    '7: who asked for it or found it: /** Shown first (Dan, 14:24). */',
    "12: a build's number: /* round 3 */",
  ]);
});

test("a step by its number and letter, a finding, an item's id, and a reason kept in a name", () => {
  const text = [
    '// step 3e left this, and steps 3t-1 and 6a.2 the rest',
    '// finding 3 of the second pass',
    '// oi-25 asked for it',
    '// Step 2 of the test, 3 steps later; the 2nd finding.',
    "const WHY = 'waits on step 6c-1a';",
    "const OTHER = 'a step 6c-1a no test is left out for';",
    'test.skip(slow, WHY);',
    "test('b', { skip: WHY }, () => {});",
  ].join('\n');
  assert.deepEqual(labelsIn('src/a.test.ts', text), [
    "1: a build's number: // step 3e left this, and steps 3t-1 and 6a.2 the rest",
    "2: a build's number: // finding 3 of the second pass",
    "3: a decision's id: // oi-25 asked for it",
    "5: a build's number: waits on step 6c-1a",
  ]);
});

test('a call by its number, and an id with a hyphen, a letter after it or in small letters', () => {
  const text = [
    '// Live state (call 19): what a person sees now.',
    "// ---- the project's own code (new call 2) ----",
    '// The dialog stops the step (Z-1).',
    '// HCR-40: a closed page is named as such.',
    "test('a panel dragged far comes back (Z8-19b)', () => {});",
    "test('one front method (j2), a safe window', () => {});",
    "const says = 'an outline with refs (n12), in UTF-8';",
    '// A key on `P-256`, an order `A-1`, the call that comes 3 rows later, refs n1 and n2.',
  ].join('\n');
  assert.deepEqual(labelsIn('src/a.ts', text), [
    "1: a build's number: // Live state (call 19): what a person sees now.",
    "2: a build's number: // ---- the project's own code (new call 2) ----",
    "3: a decision's id: // The dialog stops the step (Z-1).",
    "4: a build's number: // HCR-40: a closed page is named as such.",
    "5: a decision's id: a panel dragged far comes back (Z8-19b)",
    "6: a decision's id: one front method (j2), a safe window",
  ]);
});

test('what a skipped test says, and the title of a page a test makes, are read', () => {
  const text = [
    "test.skip(open(), 'a window is open already (Z207)');",
    "t.skip('needs a desktop (batch 4)');",
    "test('a list is split', { skip: !windows && 'Windows only (Z12)' }, () => {",
    "  assert.equal(name, 'Z13 of the sample');",
    '});',
    'const PAGE = `<!doctype html><title>Z67</title><p>Z68</p>`;',
  ].join('\n');
  assert.deepEqual(labelsIn('a.test.ts', text).sort(), [
    "1: a decision's id: a window is open already (Z207)",
    "2: a build's number: needs a desktop (batch 4)",
    "3: a decision's id: Windows only (Z12)",
    "6: a decision's id: Z67",
  ]);
  const page = '<title>Phase 2</title>\n<button>Found by Dan</button><td>A-1</td>';
  assert.deepEqual(labelsIn('scripts/fixtures/a.html', page), [
    "1: a build's number: Phase 2",
    '2: who asked for it or found it: Found by Dan',
  ]);
});

test('a comment or a test name that says what was there before is reported; a string is not', () => {
  const text = [
    '// Read as the older reader read it.',
    "test('a list, formerly a map', () => {});",
    "const about = 'what another program calls deprecated';",
    '// Changes that no longer fit are dropped.',
  ].join('\n');
  assert.deepEqual(labelsIn('src/a.ts', text).slice(0, 1), [
    '1: what came before: // Read as the older reader read it.',
  ]);
  assert.deepEqual(labelsIn('a.test.ts', text), [
    '1: what came before: // Read as the older reader read it.',
    '2: what came before: a list, formerly a map',
  ]);
});

test('the names of things there are, and dates given as examples, are no labels', () => {
  const text = [
    '// The check `W13` runs on a scaled screen; F5 reloads; an H2 is a heading; HTTP 404 is a result.',
    '// The cell "A1", the key \'P04\', the day "2030-01-02" and `phase 2` of the sample.',
    '// Row #2 and step 3 of 4, with 16 steps in 2 groups.',
    "const path = 'M2 4h8l-4 5z M10.5,1A12,12';",
    "const id = 'G12';",
    'const about = \'A real date: ISO ("2030-01-02"), or a day and a month\';',
  ].join('\n');
  assert.deepEqual(labelsIn('src/a.ts', text), []);
});

test("a test's name with a build label is reported, one built from a template too", () => {
  const text = [
    "test('a save keeps its value (batch 4)', () => {});",
    "test.skip('Z123: a list is split', () => {});",
    "test('a list of 3 items is split', () => {});",
    "await t.test('found again (Grok)', () => {});",
    'for (const b of browsers) test(`G12, ${b}: read as drawn`, () => {});',
    "assert.equal(say('batch 4'), 'batch 4 of the sample');",
  ].join('\n');
  assert.deepEqual(labelsIn('a.test.ts', text), [
    "1: a build's number: a save keeps its value (batch 4)",
    "2: a decision's id: Z123: a list is split",
    '4: who asked for it or found it: found again (Grok)',
    "5: a decision's id: G12, ${b}: read as drawn",
  ]);
});

test('words the program shows or writes are read, with the scripts it holds as text', () => {
  const text = [
    "const desc = 'zoom in (G12): a ref or a region';",
    "const none = '(no summary: recorded before 2030-01-02)';",
    'const page = `',
    '  // the menu stays open (GUI plan)',
    '  open();',
    '`;',
  ].join('\n');
  assert.deepEqual(labelsIn('src/a.ts', text), [
    "1: a decision's id: zoom in (G12): a ref or a region",
    '2: a date: (no summary: recorded before 2030-01-02)',
    "4: a build's number: // the menu stays open (GUI plan)",
  ]);
});

test('every kind of file has its comments read', () => {
  const label = "a build's number";
  const cases: [string, string, string[]][] = [
    ['a.css', 'a { color: red; }\n/* The table (Phase 3). */', [`2: ${label}: /* The table (Phase 3). */`]],
    [
      'a.html',
      '<!-- Brief (batch 2). -->\n<p>Phase 2 of the order</p>\n<script>\nconst u = "http://a/b"; // round 3\n</script>\n<style>\n/* batch 4 */\n</style>',
      [`1: ${label}: <!-- Brief (batch 2). -->`, `7: ${label}: /* batch 4 */`, `4: ${label}: // round 3`],
    ],
    ['a.cs', 'string s = "http://a/phase-1";\nInt(2); // batch 2', [`2: ${label}: // batch 2`]],
    [
      'a.py',
      'x = 1  # round 8\n"""\nThe helper (Phase 6).\n"""',
      [`1: ${label}: # round 8`, `3: ${label}: The helper (Phase 6).`],
    ],
    ['a.yaml', 'phase: phase 2\n# An app (batch 9)', [`2: ${label}: # An app (batch 9)`]],
    ['b.cs', 'Say("Drawn again (batch 1)", "batch-3");', [`1: ${label}: Drawn again (batch 1)`]],
    [
      'b.py',
      "notes = ['The shapes (batch 5) come from', 'G109']",
      [`1: ${label}: The shapes (batch 5) come from`],
    ],
    [
      'src/workbench/site/a.html',
      '<b title="The table (Phase 3)">Rows</b>\n<p>The trials (Phase 4)</p>',
      [`2: ${label}: The trials (Phase 4)`, `1: ${label}: The table (Phase 3)`],
    ],
    ['.gitignore', '# batch 9\ndist/', [`1: ${label}: # batch 9`]],
    ['a.cmd', '@echo off\nrem batch 9\necho batch 9', [`2: ${label}: rem batch 9`]],
    ['a.jxa', '// The helper (Phase 6).\nreturn 1;', [`1: ${label}: // The helper (Phase 6).`]],
    [
      'a.json',
      '{\n  "about": "The steps (batch 11).",\n  "name": "batch 11 of goods"\n}',
      [`2: ${label}: The steps (batch 11).`],
    ],
  ];
  for (const [file, text, expected] of cases) assert.deepEqual(labelsIn(file, text), expected, file);
});

test('a page is read but for its code; the pages that record work and runs are not', (t) => {
  const root = tempDir(t, 'pb-labels-');
  const page = 'The window (Phase 3).\n\n```\nphase 3\n```\n\nWrite `"2030-01-02"`, or `phase 2`.\n';
  const files = ['src/steps/README.md', 'guide/writing.md', 'docs/plan.md', 'docs/review/a.md', 'AGENTS.md'];
  for (const f of files) {
    mkdirSync(join(root, dirname(f)), { recursive: true });
    writeFileSync(join(root, f), page);
  }
  assert.deepEqual(labelledWords(root, files), [
    "src/steps/README.md:1: a build's number: The window (Phase 3).",
    "guide/writing.md:1: a build's number: The window (Phase 3).",
  ]);
});

test('a file that cannot be read as code is named, not passed over', (t) => {
  const root = tempDir(t, 'pb-labels-');
  mkdirSync(join(root, 'src'));
  writeFileSync(join(root, 'src', 'a.ts'), "test('it's', 1);");
  assert.match(labelledWords(root, ['src/a.ts'])[0], /^src\/a\.ts: its words cannot be read: /);
});
