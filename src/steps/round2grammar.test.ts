// The step parser's forms built in the second round of 2026-12-09 (docs/review/build-2026-12-09-round2-engine.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseLegacy } from './grammar.ts';

test('row 14: `it` after two subjects joined by and is refused, with a hint to say them', () => {
  assert.throws(
    () => parseLegacy('ensure the "Name" Textbox and the "Email" Textbox are visible, then clear it'),
    (e: Error & { candidates?: string[]; possibleCause?: string }) =>
      /could mean any of 2 subjects/.test(e.message) &&
      /say "them"/.test(e.possibleCause ?? '') &&
      e.candidates?.[0] === 'clear them',
  );
  // `them` is all of them; `or` leaves one subject; a single subject is it.
  assert.doesNotThrow(() =>
    parseLegacy('ensure the "Name" Textbox and the "Email" Textbox are visible, then clear them'),
  );
  assert.doesNotThrow(() =>
    parseLegacy('ensure the "Name" Textbox or the "Email" Textbox is visible, then clear it'),
  );
  assert.doesNotThrow(() => parseLegacy('click the "A" Button, then ensure it is visible'));
});

test('row 15: the op profile.tree shows the built-in profile tree and a branch', async () => {
  const { profileTreeOp } = await import('./ops.ts');
  const r = (await profileTreeOp.run({ at: 'windows' }, { cwd: process.cwd() } as never)) as {
    branch: string[];
    lines: string[];
    inForce: { prefixes: string[]; nameAttributes: string[] };
  };
  assert.equal(profileTreeOp.name, 'profile.tree');
  assert.deepEqual(r.branch, ['global', 'desktop', 'windows']);
  assert.deepEqual(r.inForce.prefixes, []);
  assert.deepEqual(r.inForce.nameAttributes, ['AutomationId']);
  assert.ok(
    r.lines.some((l) => /^\s+- pega \(platform profile\)/.test(l)),
    'platform profiles under browser',
  );
});

test('G177: drag reads locked-grammar queries on both sides and writes them back', async () => {
  const { writeLegacySentence } = await import('./grammar.ts');
  const p = parseLegacy('drag the 2nd Item to the Region #2');
  assert.equal(p.actions[0].verb, 'drag');
  assert.ok(p.actions[0].lex?.to);
  assert.equal(writeLegacySentence(p.actions), 'drag the 2nd Item to the Region #2');
  // The older form still reads as before.
  assert.equal(parseLegacy('drag the "A" Card to the "Done" Column').actions[0].lex, undefined);
  assert.throws(() => parseLegacy('drag every Item to every Region'), /quantifier in two slots/);
});

test('words.list gives the project words as definitions for the browser lexicon (round 2 finding 6)', async () => {
  const { wordsListOp } = await import('./ops.ts');
  const { defineWord, resetWords } = await import('../lexicon/index.ts');
  try {
    defineWord({ kind: 'coupling', word: 'zorble' });
    const r = (await wordsListOp.run({}, { cwd: process.cwd() } as never)) as {
      known: string[];
      project: { def: { word: string }; unsure?: boolean }[];
      modifiers: string[];
    };
    assert.equal(wordsListOp.name, 'words.list');
    assert.ok(r.known.includes('containing'));
    assert.deepEqual(
      r.project.map((p) => [p.def.word, p.unsure]),
      [['zorble', true]],
    );
    assert.ok(r.modifiers.includes('ignoring case'));
  } finally {
    resetWords();
  }
});

test('round 2 findings 1 to 5: colon headers, count agreement, all and none of, bare templates, Custom * in the lexicon', async () => {
  const { writeLegacySentence } = await import('./grammar.ts');
  const { normaliseSentence } = await import('../lexicon/index.ts');
  const round = (s: string) => writeLegacySentence(parseLegacy(s).actions);
  assert.equal(round('for every Row as "r":'), 'for every Row as "r":');
  assert.equal(round('in the "Orders" Table:'), 'in the "Orders" Table:');
  assert.equal(round('ensure Rows count equals 3'), 'ensure Rows count equals 3');
  assert.equal(normaliseSentence('ensure all Rows are checked').text, 'ensure every Row is checked');
  assert.equal(normaliseSentence('ensure none of the Rows is checked').text, 'ensure no Row is checked');
  assert.equal(round('ensure the Row #2 equals {{v}}'), 'ensure the Row #2 equals {{v}}');
  assert.equal(round('ensure the Row #2 equals "{{v}}"'), 'ensure the Row #2 equals "{{v}}"');
  const c = parseLegacy('ensure the Order Card #2 exists').actions[0];
  assert.equal(c.lex?.check?.subject.kind === 'thing' && c.lex.check.subject.type, 'Order Card');
});

test('row 15: a project profile under a node of the tree is in force only on that branch', async (t) => {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tempDir } = await import('../../scripts/testkit.ts');
  const { setActiveBranch, activeBranch } = await import('../describe/index.ts');
  const { profileChain } = await import('./profiles.ts');
  const cwd = tempDir(t, 'pb-under-');
  mkdirSync(join(cwd, 'profiles', 'Desk'), { recursive: true });
  writeFileSync(
    join(cwd, 'profiles', 'Desk', 'profile.ts'),
    "import { profile } from 'playblocks';\nexport default profile({ under: 'desktop' });\n",
  );
  const before = activeBranch();
  try {
    setActiveBranch({ kind: 'browser', browser: 'chromium' });
    assert.deepEqual(profileChain('Desk', cwd), []);
    setActiveBranch({ kind: 'desktop', os: 'win32' });
    assert.deepEqual(profileChain('Desk', cwd), ['Desk']);
  } finally {
    setActiveBranch(before);
  }
});
