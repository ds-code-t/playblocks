// What each step stands under, by the rule of the record: a comma reaches to
// the end of its sentence, a colon to the end of the line and the lines under it; a period ends a
// sentence, its comma openers and its conditions; `else` turns the nearest `if` that has none, and ends
// what its first branch opened.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { engineFor, type Reading, read, scopes, show } from './index.ts';

const engine = engineFor();
const brief = (r: Reading | undefined): string => {
  if (!r || typeof r === 'string') return String(r);
  const text = show(r);
  // The opener and the condition are named by the type or word they turn on: enough to tell them apart.
  return /type=([A-Z]\w*)/.exec(text)?.[1] ?? /count=(\d+)/.exec(text)?.[1] ?? text;
};
/** Each step of a line as `openers | conditions`, and what the line hands down. */
const under = (line: string) => {
  const r = read(engine, line);
  assert.ok(r.ok, `${line}: ${r.ok ? '' : r.message}`);
  const s = scopes(r.reading);
  const one = (u: {
    openers: { opener: Reading }[];
    conditions: { cond?: Reading; branch: string }[];
  }): string =>
    `${u.openers.map((o) => brief(o.opener)).join('+') || '-'} | ${u.conditions.map((c) => `${c.branch} ${c.cond ? brief(c.cond) : '?'}`).join(', ') || '-'}`;
  return { steps: s.steps.map(one), down: s.down ? one(s.down) : undefined };
};

test('a comma opener reaches to the end of its sentence; a colon opener to the end of the line', () => {
  assert.deepEqual(under('in the Table, click the Cell. click the Link.'), {
    steps: ['Table | -', '- | -'],
    down: undefined,
  });
  assert.deepEqual(under('in the Table: click the Cell. click the Link.'), {
    steps: ['Table | -', 'Table | -'],
    down: undefined,
  });
  // Every step of the sentence, however the steps are joined.
  assert.deepEqual(under('in the Table, click the Cell, then click the Link and click the Row').steps, [
    'Table | -',
    'Table | -',
    'Table | -',
  ]);
  // Openers nest, outermost first; the comma one ends with its sentence, the colon one stays.
  assert.deepEqual(under('in the Table: in the Row, click the Cell. click the Link').steps, [
    'Table+Row | -',
    'Table | -',
  ]);
});

test('a condition holds to the end of its sentence, and `else` turns the nearest `if` that has none', () => {
  assert.deepEqual(under('if the Row is checked then click it and click the Cell. click the Link').steps, [
    '- | then Row',
    '- | then Row',
    '- | -',
  ]);
  assert.deepEqual(under('if the Row is checked then click it, else click the Cell').steps, [
    '- | then Row',
    '- | else Row',
  ]);
  // Two conditions: `else` answers the inner one, and the outer one still holds.
  assert.deepEqual(
    under('if the Row is checked then if the Cell is visible then click it, else click the Link').steps,
    ['- | then Row, then Cell', '- | then Row, else Cell'],
  );
  // What the first branch opened ends with it: an opener, whatever its mark, and a mode word.
  assert.deepEqual(under('if the Row is checked, in the Table: try: click it, else click the Cell').steps, [
    'Table | then Row',
    '- | else Row',
  ]);
  const tried = read(engine, 'if the Row is checked, try: click it, else click the Cell');
  assert.deepEqual(tried.ok && scopes(tried.reading).steps.map((s) => s.modes.length), [1, 0]);
  // A loop is a condition that no `else` answers.
  assert.deepEqual(under('until the Row is checked, click the Cell').steps, ['- | then Row']);
  // Under an opener: both are in force.
  assert.deepEqual(
    under('in the Table: if the Row is checked then click it, else click the Cell. click the Link').steps,
    ['Table | then Row', 'Table | else Row', 'Table | -'],
  );
});

test('a line that ends with a colon hands what is in force down to the lines under it', () => {
  assert.deepEqual(under('in the Table:'), { steps: [], down: 'Table | -' });
  assert.deepEqual(under('if the Row is checked:'), { steps: [], down: '- | then Row' });
  assert.deepEqual(under('if the Row is checked then:'), { steps: [], down: '- | then Row' });
  assert.deepEqual(under('for every Row in the Table:'), { steps: [], down: 'Row | -' });
  assert.deepEqual(under('3 times:'), { steps: [], down: '3 | -' });
  // `else` at the start of a line answers the `if` of the line before, which this line cannot see.
  assert.deepEqual(under('else:'), { steps: [], down: '- | else ?' });
  assert.deepEqual(under('else click the Cell'), { steps: ['- | else ?'], down: undefined });
  assert.deepEqual(under('else if the Row is checked then click it').steps, ['- | else ?, then Row']);
  // A step that ends with a colon: the lines under it belong to that step.
  const block = under('click the Row:');
  assert.deepEqual(block, { steps: ['- | -'], down: '- | -' });
  // A colon opener and a block under it.
  assert.deepEqual(under('in the Table: if the Row is checked:'), { steps: [], down: 'Table | then Row' });
});

test('an opener or a condition may stand after a step; an opener remembers what it was opened under', () => {
  // The first step is under nothing; what follows the opener is under it, to the end of the sentence.
  assert.deepEqual(under('click the Row, in the Table, click the Cell. click the Link').steps, [
    '- | -',
    'Table | -',
    '- | -',
  ]);
  assert.deepEqual(under('click the Row, if the Cell is visible then click it, else click the Link').steps, [
    '- | -',
    '- | then Cell',
    '- | else Cell',
  ]);
  // The record's own line: the colon belongs to the opener right before it, and
  // the Row is found in the Table.
  const line = 'in the Table, verify the "Total" Text exists, in the Row:';
  assert.deepEqual(under(line), { steps: ['Table | -'], down: 'Table+Row | -' });
  const r = read(engine, line);
  assert.ok(r.ok);
  const down = scopes(r.reading).down;
  assert.deepEqual(
    down?.openers.map((o) => [brief(o.opener), o.reach, o.inside.map(brief)]),
    [
      ['Table', 'sentence', []],
      ['Row', 'line', ['Table']],
    ],
  );
  // After the period the Table's reach has ended; the Row is still the Row found in the Table.
  const later = read(engine, 'in the Table, in the Row: click the Cell. click the Link');
  assert.ok(later.ok);
  const last = scopes(later.reading).steps[1];
  assert.deepEqual(
    last.openers.map((o) => [brief(o.opener), o.reach, o.inside.map(brief)]),
    [['Row', 'line', ['Table']]],
  );
});

test('a mode word with a colon holds for the rest of its line and the lines under it', () => {
  const modes = (line: string) => {
    const r = read(engine, line);
    assert.ok(r.ok, `${line}: ${r.ok ? '' : r.message}`);
    const s = scopes(r.reading);
    return { steps: s.steps.map((st) => st.modes), down: s.down?.modes };
  };
  // `verify:` / `try:` wrap the nested steps; `try as "login":` names how they went.
  assert.deepEqual(modes('try:'), { steps: [], down: [{ mode: 'try' }] });
  assert.deepEqual(modes('try as "login":'), { steps: [], down: [{ mode: 'try', name: '"login"' }] });
  // On one line the colon reaches across the period, like a colon opener.
  assert.deepEqual(modes('try: click the Row. click the Cell.').steps, [
    [{ mode: 'try' }],
    [{ mode: 'try' }],
  ]);
  // A mode word in front of one step is that step's own, and wraps nothing.
  const own = read(engine, 'try click the Row. click the Cell.');
  assert.ok(own.ok);
  assert.deepEqual(
    scopes(own.reading).steps.map((st) => [st.modes, (st.step as { mode?: string }).mode]),
    [
      [[], 'try'],
      [[], undefined],
    ],
  );
  // Under an opener, and around a condition.
  assert.deepEqual(modes('in the Table, verify: if the Row is checked then click it').steps, [
    [{ mode: 'verify' }],
  ]);
});
