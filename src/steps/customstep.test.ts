// A custom step of a project's as a definition: written and refused by the tools, in force by its words and
// for the profiles inside, and told in the lists a person and an agent read.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { defineIn } from '../../scripts/testkit.ts';
import { newStepWords, read } from '../backbone/index.ts';
import { main } from '../cli/index.ts';
import type { Driver } from '../driver/index.ts';
import { codeText, define, type PbError } from '../registry/index.ts';
import { stepEngine } from './core.ts';
import { slotLost } from './customstep.ts';
import { parseSentence } from './grammar.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

const dir = mkdtempSync(join(tmpdir(), 'pb-custom-'));
after(() => rmSync(dir, { recursive: true, force: true }));
const run = async (...a: string[]) => main(a, { out: () => {}, cwd: dir, env: {} });
const add = (at: string, key: string, { run: body, ...value }: { run?: string; [part: string]: unknown }) =>
  run(
    ...['defs.add', at, '--kind', 'custom step', '--key', key, '--value', JSON.stringify(value)],
    ...(body === undefined ? [] : ['--code', JSON.stringify({ run: body })]),
  );
const code = codeText('async () => 1');
const why = (line: string, chain = ['default']): string => {
  const r = read(stepEngine(dir, chain), line);
  return r.ok ? 'it reads' : r.message;
};
type Entry = { key: string; about: string; example: string; where: { from: string; file: string }[] };
const words = async (...a: string[]): Promise<Entry[]> =>
  ((await run('grammar.words', '--kind', 'custom step', ...a)).items as [{ entries: Entry[] }])[0].entries;
await run('profile.new', 'Pega');

test('the names of its slots are read off its words by its types', () => {
  define('custom step', 'apply (row: Row) in ( colour : red/blue)', {
    run: ({ row, colour }, { page, is }) => [is(row, 'Row'), colour, page.url()],
  });
  define('custom step', 'apply (row: Row) in (colour: red/blue)', {
    // @ts-expect-error: no slot is called so
    run: ({ rwo }) => rwo,
  });
  define('custom step', 'tidy up', { run: async () => 1 });
  // Another kind's code is given what that kind says.
  assert.equal(define('template function', 'fee', { run: ({ any }) => any }).name, 'fee');
});

test('defs.add writes one, and refuses one that is wrong', async () => {
  const made = await add('project', 'apply discount to (row: Row) in (colour: color)', {
    about: 'Marks an order down.',
    example: `'(apply discount to (the "Ada" Row) in (red))'`,
    inputs: { row: { help: 'The order.' } },
    run: '({ row }) => row',
  });
  assert.ok(made.ok, JSON.stringify(made));
  const file = join(dir, 'profiles/default/custom-steps/apply-discount-to-row-row-in-colour-color.ts');
  assert.match(
    readFileSync(file, 'utf8'),
    /define\('custom step', 'apply discount to \(row: Row\) in \(colour: color\)', \{/,
  );
  assert.equal(why(`'(apply discount to (the "Ada" Row) in (red))'`), 'it reads');
  assert.equal(why(`'(apply discount to (the "Ada" Row) in ("#f00"))'`), 'it reads');
  assert.equal(
    why(`'(apply discount to (the "Ada" Button) in (red))'`),
    '(row) takes a Row, and this is a Button',
  );
  assert.equal(
    why(`'(apply discount to (it) in (quickly))'`),
    '(colour) takes a color, and this is the value "quickly"',
  );
  const no = async (key: string, value: Parameters<typeof add>[2]) =>
    String((await add('project', key, value)).err?.msg);
  const right = { run: '() => 1' };
  assert.match(await no('pay (x)', right), /its slot "x" says no kind/);
  assert.match(await no('pay (x: Butten)', right), /did you mean Button\?/);
  assert.match(await no('pay (x: nope)', right), /its slot "x" is of no kind there is: "nope"/);
  assert.match(await no('pay (x: ~verb)', right), /holds a thing or a value/);
  assert.match(await no('pay (x: Row)', {}), /"run" is needed/);
  assert.match(await no('pay (x: Row)', { ...right, level: 'far' }), /"level" is one of/);
  assert.match(
    await no('pay (x: Row)', { ...right, gives: 'nonsense' }),
    /what it gives is of no kind there is/,
  );
  assert.match(
    await no('pay (x: Row)', { ...right, inputs: { y: { help: 'z' } } }),
    /which is no slot of it/,
  );
  assert.match(
    await no('pay (x: Row)', { ...right, example: 'click the Row' }),
    /its example does not write it/,
  );
});

test('defs.add refuses code with a step that does not read, and a slot its code cannot take by its name', async () => {
  const give = (key: string, body: string) =>
    run(
      'defs.add',
      'project',
      '--kind',
      'custom step',
      '--key',
      key,
      '--code',
      JSON.stringify({ run: body }),
    );
  const wrong = async (key: string, code: string) => String((await give(key, code)).err?.msg);
  assert.match(
    await wrong('go wrong', `async () => { await pb('click it'); await pb('clik the "Save" Button'); }`),
    /a step in its code does not read: "clik the "Save" Button" \(.*"clik"/,
  );
  assert.match(await wrong('hand (it: Row) over', '() => 1'), /no slot is called "it"/);
  assert.match(await wrong('mark (row: Row) as (new: data)', '() => 1'), /"new" is a word of JavaScript/);
  assert.match(
    await wrong('press (what: Button)', 'async ({ row }, { page }) => page.title()'),
    /its code takes "row", which is no slot of it \(its slots: what\)/,
  );
  // What a comment or a text among the names says is none of them.
  for (const [names, odd] of [
    ['what /* first, second */', undefined],
    ['what, // the row, as given\n', undefined],
    [`what = 'a, b'`, undefined],
    ['what = `a, ${"b"}`', undefined],
    ['what /* first, second */, row', 'row'],
    [`what = 'a, b', row`, 'row'],
  ] as const) {
    const { ok, err } = await give('press (what: Button)', `async ({ ${names} }) => {}`);
    assert.equal(ok, !odd, names);
    if (odd) assert.match(String(err?.msg), /its code takes "row", which is no slot/, names);
  }
  // A line put together as it runs, and one a reference fills, are read then.
  const code =
    'async ({ what }) => { await pb(`click the "${what}" Button`); await pb(\'{{x}}\', { dynamic: true }); }';
  const right = await give('press (what: Button)', code);
  assert.ok(right.ok, JSON.stringify(right.err));
  // With other slots it is the same one, given again: its file says the new ones, and the answer says so.
  const [again] = (await give('press (one: Button)', '({ one }) => one')).items as { replaced: string }[];
  assert.equal(again.replaced, 'press (what: Button)');
  const file = join(dir, 'profiles/default/custom-steps/press-what-button.ts');
  assert.match(readFileSync(file, 'utf8'), /'press \(one: Button\)'/);
  const copy = await run(
    'defs.copy',
    'project/custom-step/press (one: Button)',
    '--to',
    'project',
    '--key',
    'push (x: Button)',
  );
  assert.match(String(copy.err?.msg), /its code takes "one", which is no slot of it/);
  rmSync(file);
});

test('a copy under other words has the slots that the steps in its code read', async () => {
  const body = `async () => { await pb('click the "Pick" Button in {{row}}'); return resolve("{{$upper(who.name)}}"); }`;
  const kept = defineIn(dir, 'custom step', 'pick (row: Row) for (who: data)', { run: codeText(body) });
  const copied = (key: string) =>
    run('defs.copy', 'project/custom-step/pick (row: Row) for (who: data)', '--to', 'project', '--key', key);
  const why = async (key: string) => String((await copied(key)).err?.msg);
  assert.match(
    await why('take (r: Row) for (who: data)'),
    /the code of "pick .*" reads its slot "row", and "take .*" has none of that name/,
  );
  assert.match(await why('take (row: Row) for (whom: data)'), /reads its slot "who"/);
  const right = await copied('take (row: Row) for (who: data) now');
  assert.ok(right.ok, JSON.stringify(right.err));
  for (const f of [kept, join(dir, (right.items as [{ file: string }])[0].file)]) rmSync(f);
  // A name is read off the argument too; one in a comment, or that the code saves itself, is no slot.
  for (const [code, lost] of [
    ['async (inputs, { page }) => { await page.title(); return inputs.row; }', 'row'],
    [`async (it) => it['row']`, 'row'],
    ['(all) => { const { row: r } = all; return r; }', 'row'],
    ['async () => { /* {{row}} */ await pb("click it"); // {{row}}\n }', undefined],
    [`async () => { await pb('save the 1st Row as "row"'); await pb('click {{row}}'); }`, undefined],
    [`async () => { await pb('open "https://{{row}}"'); }`, 'row'],
  ] as const)
    assert.equal(slotLost('pick (row: Row)', 'take (line: Row)', { run: codeText(code) }), lost, code);
});

test('code given as a value is told where it belongs, and a file that holds it as a text is wrong', async () => {
  const value = JSON.stringify({ run: '() => 1' });
  for (const kind of ['custom step', 'template function']) {
    const as = ['--kind', kind, '--key', 'later', '--value', value];
    assert.match(
      String((await run('defs.add', 'project', ...as)).err?.msg),
      /"run" is code, which a value cannot hold: it is given beside it, --code '\{"run":"…"\}'/,
    );
  }
  for (const [kind, key, of] of [
    ['comparing word', 'roughly', 'compare'],
    ['adverb', 'nearly', 'compare'],
    ['how-many word', 'most of', 'check'],
  ]) {
    const means = JSON.stringify({ meaning: { [of!]: '(a, b) => a > b' } });
    assert.match(
      String((await run('defs.add', 'project', '--kind', kind!, '--key', key!, '--value', means)).err?.msg),
      new RegExp(`"meaning\\.${of}" is code, .* --code '\\{"meaning\\.${of}":"…"\\}'`),
    );
  }
  const file = defineIn(dir, 'custom step', 'later', { run: '() => 1' });
  assert.match(
    JSON.stringify((await run('check')).items),
    /later\.ts.*\\"run\\" is code, a function, not \\"\(\) => 1\\"/,
  );
  rmSync(file);
});

test('two of a profile with the same words are one defined twice, and a nearer profile has its own', async () => {
  defineIn(dir, 'custom step', 'say who', { run: code });
  const twice = defineIn(dir, 'custom step', 'apply discount to (order: Cell) in (by: number)', {
    run: code,
  });
  assert.match(
    why(`'(say who)'`) + JSON.stringify((await run('check')).items),
    /it reads.*defines the custom step .* twice: .* \(both are \\"apply discount to \(\) in \(\)\\"\)/,
  );
  rmSync(twice);
  // The words are the same, so Pega's takes the place of the project's, with slots of its own.
  defineIn(dir, 'custom step', 'apply discount to (cell: Cell) in (percent: number)', { run: code }, 'Pega');
  defineIn(dir, 'custom step', 'say who', 'off', 'Pega');
  const pega = ['default', 'Pega'];
  assert.equal(
    why(`'(apply discount to (the "Ada" Row) in (5))'`, pega),
    '(cell) takes a Cell, and this is a Row',
  );
  assert.equal(why(`'(apply discount to (the "Ada" Cell) in (5))'`, pega), 'it reads');
  assert.match(why(`'(say who)'`, pega), /no custom step "say who"/);
  assert.equal(why(`'(say who)'`), 'it reads');
  // It is one entry, whatever each profile calls its slots.
  const all = await words();
  assert.deepEqual(
    all.map((e) => [e.key, e.where.map((w) => w.from)]),
    [
      ['apply discount to (row: Row) in (colour: color)', ['project', 'profile Pega']],
      ['say who', ['project']],
    ],
  );
});

test('it is told where the language is: the card, the forms, a word looked up, a line explained', async () => {
  const [card] = (await run('grammar.card')).items as [{ version: string; customSteps: object[] }];
  assert.deepEqual(card.customSteps[0], {
    step: 'apply discount to (row: Row) in (colour: color)',
    example: `'(apply discount to (the "Ada" Row) in (red))'`,
    about: 'Marks an order down.',
  });
  // One with no example of its own is shown with a reference in each slot.
  defineIn(dir, 'custom step', 'move (what: Row) by (n: number)', { run: code });
  const forms = (await run('phrases')).items as { template: string; example: string }[];
  assert.deepEqual(
    forms.filter((f) => f.template === 'action.custom').map((f) => f.example),
    [`'(apply discount to (the "Ada" Row) in (red))'`, `'(move ({{what}}) by ({{n}}))'`, `'(say who)'`],
  );
  // Digits with no quotes are a number, and no text.
  defineIn(dir, 'custom step', 'note (what: text)', { run: code });
  assert.equal(why(`'(note (5))'`), '(what) takes a text, and this is the number 5');
  assert.equal(why(`'(note ("5"))'`), 'it reads');
  const [now] = (await run('grammar.card', '--since', card.version)).items as [{ same?: true }];
  assert.equal(now.same, undefined);
  const [{ words: told }] = (await run('grammar.explain', `click it, then '(move (the "A" Row) by (3))'`))
    .items as [{ words: { word: string }[] }];
  assert.deepEqual(
    told.map((w) => w.word),
    ['move (what: Row) by (n: number)', 'click', 'Row'],
  );
  const [{ words: near }] = (await run('grammar.suggest', 'discount')).items as [
    { words: { word: string }[] },
  ];
  assert.equal(near[0].word, 'apply discount to (row: Row) in (colour: color)');
});

test('a new one is begun with slots its code can take by their names', () => {
  const begun = (line: string) => newStepWords(stepEngine(dir), line);
  assert.equal(
    begun(`'(send (the "A" Row) to (who) by (new) and (it))'`),
    'send (row: Row) to (who: data) by (value: data) and (value2: data)',
  );
});

test('a line is read into what fills each slot by its name', () => {
  const was = process.cwd();
  process.chdir(dir);
  try {
    const [a] = parseSentence(`'(move (the "A" Row) by (3))' as "moved"`).actions;
    assert.equal(a.word, 'action.custom');
    assert.equal(a.custom, 'move () by ()');
    assert.deepEqual(
      a.passing?.map((p) => [p.name, p.from.word, p.from.value]),
      [
        ['what', 'get', undefined],
        ['n', 'get', '3'],
      ],
    );
    assert.deepEqual(a.nameAs, { name: 'moved', whole: true });
  } finally {
    process.chdir(was);
  }
});

test('a live session runs none, and says where one runs', async () => {
  const driver = { kind: 'browser', snapshot: async () => ({ html: '<body></body>' }) } as unknown as Driver;
  const was = process.cwd();
  process.chdir(dir);
  try {
    await assert.rejects(
      runOnDriver(driverHost(driver, dir), `'(say who)'`, { timeout: 300 }),
      (e: PbError) => {
        assert.match(
          e.message,
          /the custom step "say who" is code of the project \(profiles\/default\/custom-steps\/say-who\.ts\), and a live session runs none/,
        );
        assert.match(e.possibleCause ?? '', /put the line in a test and run that/);
        return true;
      },
    );
  } finally {
    process.chdir(was);
  }
});

test('a slot that is a tag: what a line writes carries it, or the line does not read', async () => {
  await run('profile.new', 'Scales');
  const says = (line: string) => why(line, ['default', 'Scales']);
  assert.ok(
    (await add('project/Scales', 'weigh (what: @sized) up to (most: @orderable)', { run: '() => 1' })).ok,
  );
  assert.equal(says(`'(weigh ("Ada") up to (5))'`), 'it reads');
  assert.equal(says(`'(weigh ({{names}}) up to ("$5"))'`), 'it reads');
  assert.equal(says(`'(weigh (5) up to (5))'`), '(what) takes what carries @sized, and this is the number 5');
  assert.match(says(`'(weigh ("Ada") up to ("lots"))'`), /^\(most\) takes what carries @orderable/);
});
