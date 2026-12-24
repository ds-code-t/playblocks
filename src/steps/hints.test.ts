import assert from 'node:assert/strict';
import { test } from 'node:test';
import { defineIn, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { hintKinds, hintsFor } from './hints.ts';

test('hints: a repeat with no count check before it (with its fix), a plain plural; kinds can be turned off', async () => {
  const h = hintsFor([
    'navigate to the "Kitchen" Page',
    'for every Row in the "Orders" Table: ensure the "Paid" Text is visible',
    'click Buttons',
  ]);
  assert.deepEqual(
    h.map((x) => [x.id, x.step]),
    [
      ['repeat-without-count', 1],
      ['plural-means-two', 2],
    ],
  );
  assert.deepEqual(h[0]!.fix, {
    label: 'Add the count check before it',
    insert: 'before',
    sentence: `ensure the Rows' count in the "Orders" Table is at least 1`,
  });
  // `all of the Rows` is every one of them; `them` were there for the phrase in front.
  const all = hintsFor(['for all of the Rows in the "Orders" Table: ensure the "Paid" Text is visible']);
  assert.deepEqual([all.length, all[0]?.fix], [1, h[0]!.fix]);
  assert.deepEqual(hintsFor(['ensure every Row is visible, then for all of them, click it']), []);
  // An action stops at a plural; what reads one needs two.
  assert.match(h[1]!.message, /takes no Button in the plural by itself: say "every Button"/);
  assert.match(hintsFor(['ensure Buttons are visible'])[0]!.message, /any Button/);
  // With the check before it, no hint.
  assert.equal(
    hintsFor([
      `ensure the Rows' count in the "Orders" Table is at least 1`,
      'for every Row in the "Orders" Table: ensure the "Paid" Text is visible',
    ]).length,
    0,
  );
  assert.equal(hintsFor(['click Buttons'], ['plural-means-two']).length, 0);
  assert.equal(hintsFor(['click any Button', 'click every Button', 'click the Button']).length, 0);
  assert.deepEqual(
    hintKinds().map((k) => k.id),
    [
      'does-not-read',
      'unknown-type',
      'repeat-without-count',
      'unused-name',
      'step-save-unread',
      'dead-code',
      'plural-means-two',
      'found-in-one',
      'in-all-at-once',
      'reference-does-not-read',
      'unknown-key',
      'setting-from-here',
      'it-reach',
    ],
  );
  // A step that does not read says why.
  const bad = hintsFor(['click the Button..']);
  assert.equal(bad[0]?.id, 'does-not-read');
  // The agents' tools return the same hints.
  const out: string[] = [];
  const e = await main(['parse', 'click Buttons'], { out: (s) => out.push(s), cwd: process.cwd(), env: {} });
  assert.match(JSON.stringify(e.items), /plural-means-two/);
  const e2 = await main(['hints', 'for every Row: click the "x" Button'], {
    out: () => {},
    cwd: process.cwd(),
    env: {},
  });
  assert.match(JSON.stringify(e2.items), /repeat-without-count/);
});

test('step-save-unread: a save to the step that nothing nested can read, where the nesting is known', () => {
  const of = (sentences: string[], nested?: number[]) =>
    hintsFor(sentences, ['unused-name', 'unknown-key'], undefined, nested).map((h) => [h.id, h.step]);
  const save = 'save the "Total" Text to the step as "total"';
  assert.deepEqual(of([save, 'log "{{total}}"'], [0, 0]), [['step-save-unread', 0]]);
  assert.deepEqual(of([save, 'log "{{total}}"'], [1, 0]), [], 'the step nested under it reads it');
  assert.deepEqual(of([`${save}, then log "{{total}}"`], [0]), [], 'so does the rest of its line');
  assert.deepEqual(of([save, 'log "{{total}}"']), [], 'no word where nobody says what is nested');
});

test("unknown-type: a type's name nothing defines and nearly one there is asks which; a name of its own does not", async () => {
  const of = (line: string) => hintsFor([line]).filter((h) => h.id === 'unknown-type');
  const [h] = of('click the "Go" Chekbox');
  assert.match(h.message, /no type is called "Chekbox" \(is it "Checkbox"\?\)/);
  assert.deepEqual(h.fix, {
    label: 'Write Checkbox',
    replace: true,
    sentence: 'click the "Go" Checkbox',
  });
  // The plural, a name of two words, a loop's members and a place are names too.
  assert.match(of('click the Chekboxes')[0].message, /"Chekboxes" \(is it "Checkboxes"\?\)/);
  assert.match(of('for every Rwo: click the "x" Button')[0].message, /"Rwo" \(is it "Row"/);
  assert.match(of('click the "Go" Button in the "Orders" Tabel')[0].message, /"Tabel" \(is it "Table"/);
  assert.match(of('click the "Name" Colum Header')[0].message, /"Colum Header" \(is it "Column Header"/);
  assert.match(of('click the "Agree" Check Box')[0].message, /"Check Box" \(is it "Checkbox"/);
  // A project's own name, near nothing, is left alone; so is a type there is.
  for (const own of ['Octopus', 'Promo Card', 'Chart', 'Chip', 'Order Row', 'Red Button'])
    assert.deepEqual(of(`click the "x" ${own}`), [], own);
  assert.deepEqual(of('click the "Go" Checkbox'), []);
  // It can be turned off by its kind; a kind there is none of is named.
  const ask = (...a: string[]) => main(['hints', ...a], { out: () => {}, cwd: process.cwd(), env: {} });
  assert.deepEqual((await ask('click the "Go" Chekbox', '--off', 'unknown-type')).items, []);
  const odd = await ask('click the "Go" Chekbox', '--off', 'spelling');
  assert.match(String(odd.err?.msg), /no kind of hint "spelling"/);
});

test('unknown-key: a key nothing saves or checks gets a hint; saved, checked or data keys do not', () => {
  const ids = (list: string[]) => hintsFor(list).filter((h) => h.id === 'unknown-key');
  const h = ids(['save "Ada" as "name"', 'enter "{{nmae}}" into the "Name" Textbox']);
  assert.equal(h.length, 1);
  assert.match(h[0]!.message, /\{\{nmae\}\} is not saved before this step/);
  assert.deepEqual(ids(['save "Ada" as "name"', 'enter "{{name}}" into the "Name" Textbox']), []);
  assert.deepEqual(
    ids(['save "x" as "y"', 'if {{nick}} has a value, enter "{{nick}}" into the "Name" Textbox']),
    [],
    'checked',
  );
  assert.deepEqual(
    ids(['save "x" as "y"', 'enter "{{$default(nick, \\"Guest\\")}}" into the "Name" Textbox']),
    [],
  );
  assert.deepEqual(
    ids(['save "x" as "y"', 'wait for "{{token}}", then enter "{{token}}" into the "Code" Textbox']),
    [],
    'waited for',
  );
  // A list that saves nothing may read what its caller saved: no hint.
  assert.deepEqual(ids(['enter "{{name}}" into the "Name" Textbox']), []);
  // A name that `insert` or `set` makes is there from that line on.
  assert.deepEqual(ids(['save "x" as "y"', 'insert "a" into {{basket}}', 'ensure {{basket}} is "a"']), []);
  assert.deepEqual(ids(['save "x" as "y"', 'set {{fresh}} to "1"', 'ensure {{fresh}} is "1"']), []);
  // However a name is written, and in an expression.
  for (const ref of ['`nmae`', 'nmäe', '2nmae', '$count(nmae)', '(nmae[id=1].x)', 'test: nmae'])
    assert.equal(ids(['save "Ada" as "name"', `log "{{${ref}}}"`]).length, 1, ref);
  for (const ref of ['`name`', '$count(name)', '(name & "x")', '$current', '$USER.name', 'env:HOME', '42'])
    assert.deepEqual(ids(['save "Ada" as "name"', `log {{${ref}}}`]), [], ref);
});

test("unknown-key: a name another line gave with `as` is that line's, and the steps' nested under it", () => {
  const given = 'ensure the "Saving" Dialog is visible as "d"';
  const over = (list: string[], nested?: number[]) =>
    hintsFor(list, [], undefined, nested)
      .filter((h) => h.id === 'unknown-key')
      .map((h) => [h.step, /\{\{d\}\} is a name another line gave with `as`/.test(h.message)]);
  assert.deepEqual(over([given, 'ensure {{d}} does not exist']), [[1, true]]);
  assert.deepEqual(over([`${given}, then click {{d}}`]), []);
  assert.deepEqual(over(['save the "Saving" Dialog as "d"', 'ensure {{d}} does not exist']), []);
  // Nested under its line it is known: by the number of them, else to any after a colon.
  assert.deepEqual(over([`${given}:`, 'click {{d}}', 'click {{d}}'], [1, 0, 0]), [[2, true]]);
  assert.deepEqual(over([`${given}:`, 'click {{d}}', 'click {{d}}']), []);
  assert.deepEqual(over(['for every Row as "d":', 'click {{d}}', 'click {{d}}'], [1, 0, 0]), [[2, true]]);
});

test('found-in-one: values looked for in one thing, joined to another, are offered in both', () => {
  const told = (line: string) => hintsFor([line]).find((x) => x.id === 'found-in-one')?.fix?.sentence;
  assert.equal(
    told('save every email in the "A" Section and the "B" Section as "x"'),
    'save every email in (the "A" Section and the "B" Section) as "x"',
  );
  assert.equal(told('save every email in (the "A" Section and the "B" Section) as "x"'), undefined);
  assert.equal(told('save every email in the "A" Section as "x"'), undefined);
});

test('a reference that cannot be read says why, and no other hint reads a name out of it', () => {
  const list = hintsFor(['save "Ada" as "who"', 'enter "{{name | upper}} {{who}}" into the "Name" Textbox']);
  assert.deepEqual(
    list.filter((h) => h.id !== 'unused-name').map((h) => [h.id, h.step, h.refs]),
    [['reference-does-not-read', 1, ['name | upper']]],
  );
  assert.match(list.at(-1)!.message, /This step cannot run: in \{\{name \| upper\}\}: "\|" in the name/);
  // A name with spaces is one name.
  assert.deepEqual(hintsFor(['save "Ada" as "first name"', 'log {{first name}}']), []);
  assert.match(
    hintsFor(['save "Ada" as "first name"', 'log {{frist name}}']).at(-1)!.message,
    /\{\{frist name\}\} is not saved/,
  );
});

test('hints: a name saved with "as" that nothing after it uses', () => {
  const ids = (s: string[]) => hintsFor(s).filter((h) => h.id === 'unused-name');
  assert.match(
    ids(['save "12" as "total"', 'log "done"'])[0]?.message ?? '',
    /"total" is saved here, but nothing/,
  );
  assert.equal(ids(['save "12" as "total"', 'log "{{total}}"']).length, 0);
  // A space just inside the braces is plain text, so it uses nothing.
  assert.equal(ids(['save "12" as "total", then log "{{ total }}"']).length, 1);
});

test('hints: steps that can never run are shaded', () => {
  const dead = (s: string[]) => hintsFor(s).filter((h) => h.id === 'dead-code');
  const one = dead(['for no Row, log "x"'])[0];
  assert.equal(one?.shade, 'this');
  assert.match(one?.message ?? '', /never runs; to check there are none, write "ensure no Row exists"/);
  assert.equal(dead(['for no Rows:'])[0]?.shade, 'nested');
  assert.match(dead(['if "1" is "1" then log "a", else log "b"'])[0]?.message ?? '', /its else never runs/);
  assert.match(dead(['if "1" is "2" then log "a"'])[0]?.message ?? '', /never holds/);
  assert.equal(dead(['if "{{x}}" is "1" then log "a"']).length, 0);
});

test('a step that saves to a path with a filter leaves every other hint of its test in place', () => {
  const steps = [
    'save "Ada" as "people"',
    `set 'people[role="admin"].status' to "active"`,
    'click the "Go" Chekbox',
    'enter "{{people.name}} {{peple}}" into the "Name" Textbox',
  ];
  const h = hintsFor(steps);
  assert.ok(h.some((x) => x.id === 'unknown-type' && x.step === 2));
  const unknown = h.filter((x) => x.id === 'unknown-key');
  assert.deepEqual(
    unknown.map((x) => x.step),
    [3],
  );
  assert.match(unknown[0].message, /^\{\{peple\}\} is not saved/);
  assert.ok(!h.some((x) => /could not be worked out/.test(x.message)));
});

test('the hints of a long test take no longer for each step than those of a short one', () => {
  const lines = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      i % 2 ? `run "Flow ${i}"` : `enter "{{k${i}}}" into the "Name" Textbox`,
    );
  hintsFor(lines(4));
  const t0 = performance.now();
  const found = hintsFor([...lines(150), 'click Buttons']);
  const ms = performance.now() - t0;
  assert.deepEqual(
    found.map((h) => h.id),
    ['plural-means-two'],
  );
  // Some 0.5 s on two slow cores; asked of the whole grammar for each pair of steps, over half a minute.
  assert.ok(ms < 10_000, `${Math.round(ms)} ms`);
});

test('each step is read with the words of the profile it is under', async (t) => {
  const cwd = tempDir(t, 'pb-hints-');
  defineIn(cwd, 'state', 'archived', { about: 'Moved.', meaning: { shows: '.archived' } }, 'Shop');
  const unread = async (...more: string[]) => {
    const lines = Array(3).fill('ensure the 1st Row is archived');
    const e = await main(['hints', ...lines, '--off', 'unused-name', ...more], {
      out: () => {},
      cwd,
      env: {},
    });
    return (e.items as { id: string; step: number; message: string }[]).map((h) => [h.id, h.step, h.message]);
  };
  const why = 'This step does not read, so nothing else can be checked: ';
  const word = `${why}cannot read "ensure the 1st Row is archived": "archived" is not a known word`;
  assert.deepEqual(await unread('--profiles', '["Shop", null, "Nope"]'), [
    ['does-not-read', 1, word],
    ['does-not-read', 2, `${why}no profile "Nope"`],
  ]);
  assert.deepEqual(await unread('--profile', 'Shop'), []);
  assert.equal((await unread()).length, 3);
});
