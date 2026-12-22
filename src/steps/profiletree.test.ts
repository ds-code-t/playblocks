// The built-in profile tree and a profile under one of its nodes, and the step parser's forms for
// drag, colon headers, count agreement, bare templates and `Custom *`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';

test('the op profile.tree shows the built-in profile tree and a branch', async () => {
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

test('drag reads locked-grammar queries on both sides and writes them back', async () => {
  const { writeReading } = await import('../backbone/index.ts');
  const { stepEngine } = await import('./core.ts');
  const p = parseSentence('drag the 2nd Item to the Region #2');
  assert.equal(p.actions[0].word, 'drag');
  assert.ok(p.actions[0].lex?.to);
  assert.equal(writeReading(stepEngine(), p.reading), 'drag the 2nd Item to the Region #2');
  // One thing to one thing is the runner's own.
  assert.equal(parseSentence('drag the "A" Card to the "Done" Column').actions[0].lex, undefined);
  assert.throws(() => parseSentence('drag every Item to every Region'), /quantifier in two slots/);
});

test('colon headers, count agreement, bare templates, Custom * in the lexicon', async () => {
  const { writeReading } = await import('../backbone/index.ts');
  const { stepEngine } = await import('./core.ts');
  const round = (s: string) => writeReading(stepEngine(), parseSentence(s).reading);
  assert.equal(round('for every Row as "r":'), 'for every Row as "r":');
  assert.equal(round('in the "Orders" Table:'), 'in the "Orders" Table:');
  assert.equal(round(`ensure Rows' count equals 3`), `ensure Rows' count equals 3`);
  assert.equal(round('ensure the Row #2 equals {{v}}'), 'ensure the Row #2 equals {{v}}');
  assert.equal(round('ensure the Row #2 equals "{{v}}"'), 'ensure the Row #2 equals "{{v}}"');
  const c = parseSentence('ensure the Order Card #2 exists').actions[0];
  assert.equal(c.lex?.check?.subject.kind === 'thing' && c.lex.check.subject.type, 'Order Card');
});

test('a project profile under a node of the tree is in force only on that branch', async (t) => {
  const { mkdirSync, writeFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  const { tempDir } = await import('../../scripts/testkit.ts');
  const { setActiveBranch, activeBranch } = await import('../element-types/index.ts');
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
