// The step parser's forms built in the second round of 2026-12-09 (docs/review/build-2026-12-09-round2-engine.md).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseSentence } from './grammar.ts';

test('row 14: `it` after two subjects joined by and is refused, with a hint to say them', () => {
  assert.throws(
    () => parseSentence('ensure the "Name" Textbox and the "Email" Textbox are visible, then clear it'),
    (e: Error & { candidates?: string[]; possibleCause?: string }) =>
      /could mean any of 2 subjects/.test(e.message) &&
      /say "them"/.test(e.possibleCause ?? '') &&
      e.candidates?.[0] === 'clear them',
  );
  // `them` is all of them; `or` leaves one subject; a single subject is it.
  assert.doesNotThrow(() =>
    parseSentence('ensure the "Name" Textbox and the "Email" Textbox are visible, then clear them'),
  );
  assert.doesNotThrow(() =>
    parseSentence('ensure the "Name" Textbox or the "Email" Textbox is visible, then clear it'),
  );
  assert.doesNotThrow(() => parseSentence('click the "A" Button, then ensure it is visible'));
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
  const { writeSentence } = await import('./grammar.ts');
  const p = parseSentence('drag the 2nd Item to the Region #2');
  assert.equal(p.actions[0].verb, 'drag');
  assert.ok(p.actions[0].lex?.to);
  assert.equal(writeSentence(p.actions), 'drag the 2nd Item to the Region #2');
  // The older form still reads as before.
  assert.equal(parseSentence('drag the "A" Card to the "Done" Column').actions[0].lex, undefined);
  assert.throws(() => parseSentence('drag every Item to every Region'), /quantifier in two slots/);
});
