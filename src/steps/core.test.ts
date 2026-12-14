// The grammar at the core (2026-12-13): every step is read by the backbone, bound into the runner's
// plan, and written back in the grammar's wording; older lines move once with grammar.migrate.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { invoke, Registry, SURFACES } from '../registry/index.ts';
import { bindLine, defineBinder } from './bind.ts';
import { stepEngine, useGrammar } from './core.ts';
import { PHRASES, parseLegacy, parseSentence } from './grammar.ts';
import { migrateLine, migrateText } from './migrate.ts';
import { ops } from './ops.ts';
import { writeLine } from './write.ts';

const plan = (line: string) => bindLine(line, stepEngine()).actions;
const same = (a: unknown, b: unknown) => {
  const sorted = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(sorted)
      : x && typeof x === 'object'
        ? Object.fromEntries(
            Object.entries(x)
              // The older reader kept `it` beside a lexicon query; the query is what runs.
              .filter(
                ([k, v]) =>
                  v !== undefined &&
                  k !== 'text' &&
                  !(k === 'target' && 'lex' in x && (v as { it?: boolean }).it),
              )
              .sort(([p], [q]) => p.localeCompare(q))
              // A type name is found whatever its case (`Icon button`, `Icon Button`).
              .map(([k, v]) => [k, k === 'category' && typeof v === 'string' ? v.toLowerCase() : sorted(v)]),
          )
        : x;
  assert.deepEqual(sorted(a), sorted(b));
};

test('a step is read by the grammar and bound into the plan the runner runs', () => {
  same(plan('click the "Save" Button'), [
    { verb: 'click', target: { exact: true, states: [], context: [], category: 'Button', text: 'Save' } },
  ]);
  // The runner's own fields where one says it all; the lexicon's query where it does not.
  assert.equal(plan('ensure the "Save" Button is visible')[0].expect, 'visible');
  assert.ok(plan('click the Row with exactly 2 checked Cells')[0].lex?.query);
  // parseSentence is the grammar's reader.
  same(parseSentence('click the "Save" Button').actions, plan('click the "Save" Button'));
  // A line the grammar does not read is refused, with where and why.
  assert.throws(() => plan('click on the Row'), /cannot read "click on the Row"/);
});

test('the forms the older reader read have one wording each, and the same plan', () => {
  for (const [old, now] of [
    ['wait 2 seconds', 'wait for 2 seconds'],
    ['select "Spain" in the "Country" Dropdown', 'select "Spain" from the "Country" Dropdown'],
    ['click all Rows', 'click every Row'],
    [
      'click the Field where the identifier contains "Case"',
      'click the Field with an identifier containing "Case"',
    ],
    [
      'ensure the "Email" Textbox has an error "too long"',
      'ensure the "Email" Textbox has a "too long" error',
    ],
    ['overwrite the "Name" Textbox with "New"', 'set the "Name" Textbox to "New"'],
    [
      'ensure the "Note" Textbox equals "a  b" as written',
      'ensure the "Note" Textbox literally equals "a  b"',
    ],
    ['click the 1st "Open" Button in the 2nd group', 'click the 1st "Open" Button in the 2nd Group'],
    [
      'ensure the parent "Orders" Section contains "x"',
      'ensure the Parent of the "Orders" Section contains "x"',
    ],
    ['click the "Settings" Icon button', 'click the "Settings" Icon Button'],
    ['run "Checkout" with {{buyer}}', 'run "Checkout" passing "{{buyer}}"'],
    ['end this flow', 'leave this flow'],
    ['end the test as soft failed because "x"', 'soft-fail the test with "x"'],
    ['log "done" as warn', 'warn "done"'],
    [
      'open a new Browser as "Tokyo" with "Device" "iPhone 13"',
      'open a new Browser having "Device" set to "iPhone 13" as "Tokyo"',
    ],
    [
      'take a screenshot of the "Total" Section with 10 px around it as "T"',
      'take a screenshot of the "Total" Section reaching 10 pixels around it as "T"',
    ],
  ]) {
    const m = migrateLine(old);
    assert.equal(m.status, 'moved', old);
    assert.equal(m.status === 'moved' && m.now, now, old);
    // `all Rows` was kept as typed (`Rows`, plural); every Row is the same set.
    if (old !== 'click all Rows') same(plan(now), parseLegacy(old).actions);
  }
  assert.equal(
    plan('click every Row')[0].target && 'every' in plan('click every Row')[0].target! ? true : false,
    true,
  );
  // A line the grammar already reads stays as it is.
  assert.equal(migrateLine('click the "Save" Button').status, 'reads');
});

test('the writer writes every plan in the grammar, and an unchanged line as it was typed', () => {
  for (const line of [
    'click the "Save" Button, then wait for 1 second',
    'ensure exactly 3 Checkboxes are checked',
    'ensure the "Add" Button contains none of ("Save" and "Delete")',
    'under the hood, click the "b2" Checkbox',
    'ensure the "Tags" multiselect_Dropdown is visible',
    'save the "Order ID" Text to the test as "orderId"',
    'pass the test with "done" without cleanup',
    'ensure the "Color" Dropdown options equal "Red" and "Blue"',
  ]) {
    const p = bindLine(line, stepEngine());
    assert.equal(writeLine(p.actions, p.raw, p.actions), line.replace(/\.$/, ''));
    // Written fresh, it reads back to the same plan.
    same(plan(writeLine(p.actions)), p.actions);
  }
});

test("a project's grammar file adds its own words, and a verb with no binder runs as the project's step", (t) => {
  const dir = tempDir(t, 'pb-core-');
  useGrammar({
    words: [
      { kind: 'verb', key: 'dance with', uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }] },
    ],
  });
  t.after(() => useGrammar(undefined));
  const [a] = bindLine('dance with the "Buy" Button', stepEngine(dir)).actions;
  assert.equal(a.verb, 'custom');
  assert.equal(a.custom, 'dance with');
  // A binder the project defines replaces the default.
  defineBinder('dance with', () => ({ verb: 'click', target: { it: true } }));
  assert.equal(bindLine('dance with the "Buy" Button', stepEngine(dir)).actions[0].verb, 'click');
  // An unknown name is a type of its own (the fallback `Custom *`).
  const [o] = bindLine('click the Order Card', stepEngine(dir)).actions;
  assert.equal(o.target && 'category' in o.target ? o.target.category : undefined, 'Order Card');
});

test('grammar.migrate moves the steps of a file once, and lists what cannot move', async (t) => {
  const dir = tempDir(t, 'pb-migrate-');
  const file = join(dir, 'a.spec.ts');
  writeFileSync(
    file,
    [
      "await pb('wait 2 seconds');",
      'await pb(\'click the "Save" Button\');',
      'await pb(\'click the Button where the query is "css=.x"\');',
      "assert.ok(text.includes(`await pb('wait 2 seconds')`));",
    ].join('\n'),
  );
  const dry = migrateText(readFileSync(file, 'utf8'));
  assert.deepEqual(
    dry.moved.map((m) => m.now),
    ['wait for 2 seconds'],
  );
  assert.equal(dry.left.length, 1);
  assert.match(dry.left[0].why, /a type's definition/);
  const reg = new Registry().add(...ops);
  const out = (await invoke(
    reg,
    'grammar.migrate',
    { files: [file], write: true },
    { surface: SURFACES.agent, cwd: dir },
  )) as {
    items: { moved: number; left: number; written: boolean }[];
  };
  assert.deepEqual([out.items[0].moved, out.items[0].left, out.items[0].written], [1, 1, true]);
  const text = readFileSync(file, 'utf8');
  assert.ok(text.includes("await pb('wait for 2 seconds');"));
  // A string a test compares with is not a step: it stays.
  assert.ok(text.includes("`await pb('wait 2 seconds')`"));
});

test('the Root Context is the desktop: switching to it leaves every app', () => {
  for (const { step } of [{ step: 'switch to the Root Context' }])
    assert.deepEqual(plan(step), [{ verb: 'switch', kind: 'app', app: { desktop: true } }]);
});

test('an element named in an app says which app: the runner looks there', () => {
  for (const { step } of [{ step: 'click the "7" Button in the "Calculator" App' }]) {
    const [a] = plan(step);
    assert.deepEqual(a.inApp, { name: 'Calculator' });
    assert.equal(writeLine([a]), step);
  }
});

test('the phrase table is in the grammar: each example reads and writes back as it is', () => {
  for (const p of PHRASES) {
    const plan = bindLine(p.example, stepEngine());
    assert.equal(writeLine(plan.actions), p.example, p.example);
  }
});

test('phrases.schema serves the grammar words by kind, for the menus', async () => {
  const reg = new Registry().add(...ops);
  const out = (await invoke(reg, 'phrases.schema', {}, { surface: SURFACES.agent, cwd: process.cwd() })) as {
    items: { grammar: Record<string, string[]> }[];
  };
  const g = out.items[0].grammar;
  assert.ok(g.verb.includes('click') && g.verb.includes('pass the test'));
  assert.ok(g.state.includes('checked') && g.modifier === undefined);
});

test('the grammar keeps the older meanings: margins, value lists, option modes, browsers, colons', () => {
  const e = stepEngine();
  const one = (l: string) => bindLine(l, e).actions;
  assert.equal(one(`ensure "{{n}}" equals "12.5" within '0.01'`)[0].margin, 0.01);
  // An adverb and a margin are both the runner's (C62): neither is dropped on the way back.
  const both = one(`ensure "{{total}}" loosely equals "12.50" within '0.01'`)[0];
  assert.equal(both.expect, 'compare');
  assert.equal(both.compare, 'ignore-case');
  assert.equal(both.margin, 0.01);
  assert.equal(writeLine([both]), `ensure "{{total}}" loosely equals "12.50" within '0.01'`);
  const loose = one(`ensure "{{total}}" loosely equals "12.50"`)[0];
  assert.equal(loose.compare, 'ignore-case');
  assert.equal(loose.margin, undefined);
  assert.equal(writeLine([loose]), `ensure "{{total}}" loosely equals "12.50"`);
  const exact = one(`ensure "{{total}}" literally equals "12.50" within '0.01'`)[0];
  assert.equal(exact.compare, 'exact');
  assert.equal(exact.margin, 0.01);
  assert.equal(writeLine([exact]), `ensure "{{total}}" literally equals "12.50" within '0.01'`);
  assert.deepEqual(one('ensure "b" is "a" or "b" or "c"')[0].valueList, {
    by: 'or',
    values: ['a', 'b', 'c'],
  });
  const opts = one('ensure the "Color" Dropdown options loosely contain "red" and "light green"')[0];
  assert.equal(opts.expect, 'options');
  assert.equal(opts.compare, 'ignore-case');
  assert.equal(
    writeLine([opts]),
    'ensure the "Color" Dropdown options loosely contain "red" and "light green"',
  );
  const inB = one('ensure the "Hello" Heading is visible in the "Bob" Browser')[0];
  assert.deepEqual(inB.inBrowser, { name: 'Bob' });
  assert.throws(() => one('run "Greet":'), /takes no colon/);
  assert.throws(() => one('click the "View" Button:'), /a colon goes after a phrase that finds something/);
  assert.equal(
    writeLine(one('ensure 5 is greater than (4 and 3 and 1)')),
    'ensure "5" is greater than (4 and 3 and 1)',
  );
});

test('migrate moves the older quote styles to their adverbs, and keeps typed values', () => {
  assert.deepEqual(migrateLine(`ensure '{{hw}}' is 'hello world'`), {
    line: `ensure '{{hw}}' is 'hello world'`,
    status: 'moved',
    now: 'ensure "{{hw}}" loosely equals "hello world"',
    same: false,
  });
  assert.equal(
    (migrateLine(`click the 'save draft' Button`) as { now: string }).now,
    'click the Button with a label that loosely equals "save draft"',
  );
  assert.equal(migrateLine(`save every '**.email' Data in "{{inbox}}" as "mails"`).status, 'reads');
  assert.equal(migrateLine('ensure ~Hello, World!~ is ~HelloWorld~').status, 'left');
});
