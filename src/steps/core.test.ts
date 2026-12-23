// The grammar at the core: every step is read by the backbone, bound into the runner's
// plan, and written back in the grammar's wording.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import { type Description, stateShows } from '../element-types/index.ts';
import { invoke, Registry, SURFACES } from '../registry/index.ts';
import { bindLine } from './bind.ts';
import { stepEngine, useGrammar } from './core.ts';
import { parseSentence, said, type StepAction } from './grammar.ts';
import { ops } from './ops.ts';
import { writeReading } from '../backbone/index.ts';

/** A plan written back from its reading by the templates alone, in the grammar's wording. */
const written = (line: string) => writeReading(stepEngine(), bindLine(line, stepEngine()).reading);

/** What a line's plan does: its actions, without the reading each was bound from. */
const plan = (line: string) =>
  JSON.parse(
    JSON.stringify(bindLine(line, stepEngine()).actions, (k, v) => (k === 'reading' ? undefined : v)),
  );
const same = (a: unknown, b: unknown) => {
  const sorted = (x: unknown): unknown =>
    Array.isArray(x)
      ? x.map(sorted)
      : x && typeof x === 'object'
        ? Object.fromEntries(
            Object.entries(x)
              // `it` stands beside a lexicon query; the query is what runs.
              .filter(
                ([k, v]) =>
                  v !== undefined &&
                  k !== 'text' &&
                  k !== 'reading' &&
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
    {
      word: 'click',
      target: { exact: true, states: [], context: [], category: 'Button', text: 'Save' },
    },
  ]);
  // The runner's own fields where one says it all; the lexicon's query where it does not.
  assert.equal(plan('ensure the "Save" Button is visible')[0].expect, 'visible');
  assert.ok(plan('click the Row with exactly 2 checked Cells')[0].lex?.query);
  // parseSentence is the grammar's reader.
  same(parseSentence('click the "Save" Button').actions, plan('click the "Save" Button'));
  // A line the grammar does not read is refused, with where and why.
  assert.throws(() => plan('click on the Row'), /cannot read "click on the Row"/);
});

test('the writer writes every reading in the grammar, and an unchanged line as it was typed', () => {
  for (const line of [
    'click the "Save" Button, then wait for 1 second',
    'ensure exactly 3 Checkboxes are checked',
    'ensure the "Add" Button contains none of ("Save" and "Delete")',
    'under the hood, click the "b2" Checkbox',
    'save the "Order ID" Text to the test as "orderId"',
    'pass the test with "done" without cleanup',
    `ensure the "Color" Dropdown's options equal "Red" and "Blue"`,
  ]) {
    const p = bindLine(line, stepEngine());
    assert.equal(writeReading(stepEngine(), p.reading, [{ line, reading: p.reading }]), line);
    // Written from the templates alone, it reads back to the same plan.
    same(plan(written(line)), p.actions);
  }
});

test('a project adds words of its own, and a verb of its own runs the steps it says', (t) => {
  const dir = tempDir(t, 'pb-core-');
  useGrammar({
    words: [
      {
        kind: 'verb',
        key: 'dance with',
        uses: [{ template: 'action.do', accepts: { Obj: 'ActThing' } }],
        way: 'click it, then click it',
      },
      {
        kind: 'verb',
        key: 'file',
        uses: [{ template: 'action.put', accepts: { A: 'Value', B: 'ActThing' }, words: { link: 'into' } }],
        way: 'enter "{{value}}" into it',
      },
    ],
  });
  t.after(() => useGrammar(undefined));
  const bound = (line: string) => bindLine(line, stepEngine(dir)).actions[0];
  const dance = bound('dance with the "Buy" Button');
  assert.deepEqual([dance.word, dance.way], ['dance with', 'click it, then click it']);
  assert.equal((dance.target as { text?: string }).text, 'Buy');
  const filed = bound('file "note" into the "Memo" Textbox');
  assert.deepEqual([filed.value, (filed.target as { text?: string }).text], ['note', 'Memo']);
  const kept = bound('file {{x}} into {{y}}');
  assert.equal(kept.value, '{{x}}');
  // An unknown name is a type of its own (the fallback `Custom *`).
  const [o] = bindLine('click the Order Card', stepEngine(dir)).actions;
  assert.equal(o.target && 'category' in o.target ? o.target.category : undefined, 'Order Card');
});

test('the Root Context is the desktop: switching to it leaves every app', () => {
  for (const { step } of [{ step: 'switch to the Root Context' }])
    assert.deepEqual(plan(step), [{ word: 'switch to', kind: 'app', app: { desktop: true } }]);
});

test('an element named in an app says which app: the runner looks there', () => {
  for (const { step } of [{ step: 'click the "7" Button in the "Calculator" App' }]) {
    const [a] = plan(step);
    assert.deepEqual(a.inApp, { name: 'Calculator' });
    assert.equal(written(step), step);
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

test('phrases.schema serves what the block menus offer: save places, units of time, block forms', async () => {
  const reg = new Registry().add(...ops);
  const [sc] = (
    (await invoke(reg, 'phrases.schema', {}, { surface: SURFACES.agent, cwd: process.cwd() })) as {
      items: {
        grammar: Record<string, string[]>;
        savePlaces: string[];
        timeUnits: { unit: string; many: string; ms: number }[];
        ifForms: { form: string; word: string }[];
      }[];
    }
  ).items;
  const e = stepEngine();
  // The places a save may name are save options of the grammar, each read where the grammar reads it.
  assert.ok(sc.savePlaces.length > 1);
  for (const place of sc.savePlaces) {
    assert.ok(sc.grammar.saveoption.includes(place), place);
    assert.equal(bindLine(`save "{{x}}" ${place} as "y"`, e).actions[0].saveAs, 'y', place);
  }
  // No other save option says where: a save reads one place at most.
  const others = sc.grammar.saveoption.filter((w) => !sc.savePlaces.includes(w));
  assert.ok(
    others.length > 0 && !others.some((w) => bindLine(`save "{{x}}" ${w} as "y"`, e).actions[0].saveTo),
  );
  // Every unit of time, shortest first, in the form a span is written with.
  assert.deepEqual(sc.timeUnits.map((u) => u.unit).sort(), [...sc.grammar.unit].sort());
  assert.deepEqual(
    sc.timeUnits.map((u) => u.ms),
    [...sc.timeUnits.map((u) => u.ms)].sort((a, b) => a - b),
  );
  for (const u of sc.timeUnits)
    assert.equal(bindLine(`wait for 2 ${u.many}`, e).actions[0].ms, 2 * u.ms, u.many);
  // The condition block's forms are named by words of the grammar.
  const forms = new Set(e.compiled.forms.map((f) => f.text));
  assert.deepEqual(
    sc.ifForms.map((f) => [f.form, forms.has(f.word)]),
    [
      ['if', true],
      ['try', true],
      ['verify', true],
    ],
  );
});

test('a time that is waited is read before the test runs, and what is no time is refused there', () => {
  const e = stepEngine();
  const one = (l: string) => bindLine(l, e).actions[0];
  assert.equal(one('wait for "2.5 seconds"').ms, 2500);
  assert.equal(one('wait for "2 minutes" duration').ms, 120_000);
  assert.equal(one('advance the Clock by "1.5 hours"').ms, 5_400_000);
  assert.deepEqual(
    [one('wait for the "Done" Text or "1.5 seconds"')].map((a) => [a.timeout, a.orTime]),
    [[1500, true]],
  );
  // A thing, and what a name holds, are waited for as they are.
  assert.equal(one('wait for {{saved}}').ms, undefined);
  const why = (l: string) => {
    try {
      bindLine(l, e);
    } catch (x) {
      return String((x as { possibleCause?: string }).possibleCause);
    }
    return 'it reads';
  };
  assert.match(why('wait for 1 month'), /depends on its date: .* \(30 days\)/);
  assert.match(why('wait for the "Done" Text or 1 month'), /depends on its date/);
  assert.match(why('advance the Clock by 1 year'), /depends on its date/);
  assert.match(why('wait for 5'), /its unit is missing \(5 seconds\)/);
  assert.match(why('advance the Clock by 500'), /its unit is missing/);
  assert.match(why('wait for "Done"'), /named with its kind \(the "Done" Text\)/);
  assert.match(why('wait for "-5 seconds"'), /never back/);
  assert.match(why('advance the Clock by {{n}}'), /said to be one \({{pause}} duration\)/);
  // One that says its unit is advised as it stands, and never without the unit.
  for (const [line, advised] of [
    ['wait for "{{n}} seconds"', '"{{n}} seconds" duration'],
    ['wait for "{{n}}" seconds', 'wait for "{{n}} seconds" duration'],
    ['wait for {{n}} seconds', 'wait for "{{n}} seconds" duration'],
    ["wait for '{{n}}' seconds", 'wait for "{{n}} seconds" duration'],
    ['wait for the "Done" Text or "{{n}} seconds"', '"{{n}} seconds" duration'],
    ['wait for the "Done" Text or {{n}} seconds', 'wait for the "Done" Text or "{{n}} seconds" duration'],
  ] as const) {
    assert.ok(why(line).includes(advised), `${line}: ${why(line)}`);
    const whole = advised.startsWith('wait') ? advised : line.replace(/"\{\{n\}\} seconds"$/, advised);
    assert.equal(bindLine(whole, e).actions.length, 1, whole);
  }
  // Beside a wait a saved length of time stands as a written one does: at its end, and once.
  const { timeoutOf, orTime } = one('wait for the "Done" Text or {{pause}} duration');
  assert.deepEqual({ timeoutOf, orTime }, { timeoutOf: '{{pause}}', orTime: true });
  assert.equal(one('wait for "{{run: token}}" or "{{n}} seconds" duration').timeoutOf, '{{n}} seconds');
  for (const line of [
    'wait for 5 seconds or the "Done" Text',
    'wait for {{pause}} duration or 2 seconds',
    'wait for the "Done" Text and 5 seconds',
    // What would be advised is no step either: the reason is told at once.
    'wait for {{n}} seconds or the "Done" Text',
    'wait for "{{a}}", "{{b}}" and 2 seconds',
  ])
    assert.throws(() => bindLine(line, e), /is one time, and stands at its end/, line);
  assert.throws(() => bindLine('wait for -2 seconds', e), {
    message: /^cannot read "wait for -2 seconds": this is no length of time/,
    possibleCause: 'this may be because time runs on, never back',
  });
});

test('a wait for a value is for one reference, and what is none says what to write instead', () => {
  const e = stepEngine();
  const one = (l: string) => bindLine(l, e).actions[0];
  const said = ({ value, msOf, timeout, orTime, target }: ReturnType<typeof one>) => ({
    ...(value !== undefined ? { value } : {}),
    ...(msOf !== undefined ? { msOf } : {}),
    ...(orTime ? { timeout } : {}),
    ...(target ? { thing: true } : {}),
  });
  assert.deepEqual(said(one('wait for "{{run: token}}"')), { value: '{{run: token}}' });
  assert.deepEqual(said(one('wait for "{{token}}" or 2 minutes')), { value: '{{token}}', timeout: 120_000 });
  assert.deepEqual(said(one('wait for "{{upload.$RETURN}}"')), { value: '{{upload.$RETURN}}' });
  assert.deepEqual(one('wait for "{{run: due}}" date').readAs, [
    { written: '{{run: due}}', types: ['date'] },
  ]);
  // Said to be a length of time, it is how long; with no quotes, it names a thing.
  assert.deepEqual(said(one('wait for {{pause}} duration')), { msOf: '{{pause}}' });
  assert.deepEqual(said(one('wait for "{{n}} seconds" duration')), { msOf: '{{n}} seconds' });
  assert.deepEqual(said(one('advance the Clock by {{pause}} duration')), { msOf: '{{pause}}' });
  assert.deepEqual(said(one('wait for {{row}}')), { thing: true });
  const refused = (l: string) => {
    try {
      bindLine(l, e);
    } catch (x) {
      const { message, possibleCause } = x as { message: string; possibleCause: string };
      return { message, advice: /\(((?:until|wait) .*)\)$/.exec(possibleCause)?.[1] };
    }
    throw new Error(`${l} reads`);
  };
  for (const [line, message] of [
    ['wait for "{{a}}" or "{{b}}"', /a wait is for one value/],
    ['wait for "{{a}}" and "{{b}}"', /a wait is for one value/],
    ['wait for ("{{a}}" or "{{b}}") or 2 seconds', /a wait is for one value/],
    ['wait for the "Done" Text or "{{a}}" or 1 second', /a wait is for one value/],
    ['wait for "{{(count > 3)}}"', /an expression is worked out at once/],
    ['wait for "{{run: $exists(token)}}"', /an expression is worked out at once/],
  ] as const) {
    const r = refused(line);
    assert.match(r.message, message);
    // The line it advises is one the grammar reads.
    assert.ok(bindLine(r.advice!, e).actions.length, r.advice);
  }
  assert.match(refused('wait for "Order {{id}}"').message, /this is not one value to wait for/);
  assert.match(refused('wait for "{{page: title}}"').message, /\{\{page: …\}\} is read once/);
  assert.match(refused('wait for "{{key: createOrder}}"').message, /\{\{key: …\}\} is read once/);
  // What no step saves is there from the start, or never comes.
  for (const ref of ['env: HOME', 'secret: token', 'config: use.baseURL', 'settings: level', 'data: users'])
    assert.match(refused(`wait for "{{${ref}}}" or 5 seconds`).message, /from the start or never comes/, ref);
  assert.deepEqual(said(one('wait for "{{test: token}}"')), { value: '{{test: token}}' });
});

test('what the grammar means: margins, value lists, option modes, browsers, colons', () => {
  const e = stepEngine();
  const one = (l: string) => bindLine(l, e).actions;
  assert.equal(one(`ensure "{{n}}" equals "12.5" within '0.01'`)[0].margin, 0.01);
  // An adverb and a margin are both the runner's: neither is dropped on the way back.
  const both = one(`ensure "{{total}}" loosely equals "12.50" within '0.01'`)[0];
  assert.equal(both.expect, 'compare');
  assert.equal(both.compare, 'loosely');
  assert.equal(both.margin, 0.01);
  assert.equal(
    written(`ensure "{{total}}" loosely equals "12.50" within '0.01'`),
    `ensure "{{total}}" loosely equals "12.50" within '0.01'`,
  );
  const loose = one(`ensure "{{total}}" loosely equals "12.50"`)[0];
  assert.equal(loose.compare, 'loosely');
  assert.equal(loose.margin, undefined);
  assert.equal(
    written(`ensure "{{total}}" loosely equals "12.50"`),
    `ensure "{{total}}" loosely equals "12.50"`,
  );
  const exact = one(`ensure "{{total}}" literally equals "12.50" within '0.01'`)[0];
  assert.equal(exact.compare, 'literally');
  assert.equal(exact.margin, 0.01);
  assert.equal(
    written(`ensure "{{total}}" literally equals "12.50" within '0.01'`),
    `ensure "{{total}}" literally equals "12.50" within '0.01'`,
  );
  assert.deepEqual(one('ensure "b" is "a" or "b" or "c"')[0].valueList, {
    by: 'or',
    values: ['a', 'b', 'c'],
  });
  const opts = one(`ensure the "Color" Dropdown's options loosely contain "red" and "light green"`)[0];
  assert.deepEqual(opts.lex?.check?.subject, {
    kind: 'thing',
    states: [],
    filters: [],
    article: 'the',
    name: { kind: 'value', quote: 'double', text: 'Color' },
    type: 'Dropdown',
    vtype: '.options',
  });
  assert.match(
    JSON.stringify(opts.lex?.check?.claim),
    /"by":"and".*"modifier":"loosely".*"modifier":"loosely"/,
  );
  assert.equal(
    written(`ensure the "Color" Dropdown's options loosely contain "red" and "light green"`),
    `ensure the "Color" Dropdown's options loosely contain "red" and "light green"`,
  );
  const inB = one('ensure the "Hello" Heading is visible in the "Bob" Browser')[0];
  assert.deepEqual(
    inB.there?.map(({ reading: _, ...x }) => x),
    [{ word: 'in', kind: 'browser', value: 'Bob' }],
  );
  // In front of a line a browser or an app is a context, told as `switch to` tells it, and the browser or
  // app an opener's own thing is in stands before that opener.
  const words = (l: string) => {
    const flat = (xs: StepAction[]): string[] =>
      xs.flatMap((a) =>
        a.group ? flat(a.group) : [`${a.word} ${a.app?.name ?? a.value ?? a.index ?? a.tab ?? a.kind ?? ''}`],
      );
    return flat(one(l)).map((x) => x.trim());
  };
  const inAlice = one('in the 2nd Row in the "Alice" Browser, click it')[0].group!;
  assert.deepEqual(inAlice[0].value, 'Alice');
  assert.deepEqual((inAlice[1].target as Description).context, []);
  assert.equal(said(inAlice[0]), 'in the "Alice" Browser');
  assert.deepEqual(words('for every Row in the "Orders" App, in the other Browser, click it'), [
    'in Orders',
    'repeat',
    'in other',
    'click',
  ]);
  assert.throws(() => one('near the "Alice" Browser, click it'), /only `in` goes with it/);
  assert.throws(() => one('not in the "Orders" App, click it'), /only `in` goes with it/);
  assert.throws(() => one('in the "Alice" Browser and in the Table, click it'), /stands on its own/);
  assert.throws(() => one('in the "Alice" Browser as "b", click it'), /a name is given to what is found/);
  for (const l of [
    'in every Browser, click it',
    'in every Tab, click it',
    'close every Tab',
    'open 2 Browsers',
    'switch to the Tabs',
  ])
    assert.throws(() => one(l), /a step takes one (Browser|Tab), not several/, l);
  // Only a new Tab, a new Browser and an App by its name are opened; what is there already is gone to.
  for (const l of ['open a new Tab', 'open a Tab', 'open the new Tab'])
    assert.deepEqual([one(l)[0].kind, one(l)[0].tab], ['tab', 'new'], l);
  for (const l of [
    'open the "Orders" Tab',
    'open the 2nd Tab',
    'open the other Tab',
    'open a new Window',
    'open the "Orders" Window',
    'open the 2nd Browser',
    'open the other Browser',
  ])
    assert.throws(() => one(l), /only a new Tab, a new Browser or an App is opened/, l);
  assert.throws(() => one('open the App'), /an App is opened by its name/);
  for (const l of ['open a new Tab as "t"', 'switch to the 2nd Tab as "t"', 'open the "Orders" App as "o"'])
    assert.throws(() => one(l), /a name is given to what is found/, l);
  // The same words at the end of a thing are the same contexts, for the phrase alone.
  const there = (l: string) =>
    (one(l)[0].there ?? []).map((x) => x.value ?? x.index ?? x.tab ?? (x.asStarted ? 'start' : ''));
  assert.deepEqual(there('click the "Go" Button in the 2nd Browser'), [2]);
  assert.deepEqual(there('click the "Go" Button in the 2nd Row in the other Browser'), ['other']);
  assert.deepEqual(there('save the 1st Cell in the last Tab in the "Alice" Browser as "v"'), ['Alice', -1]);
  assert.deepEqual(there('click the "Go" Button below the "Total" Text in the new Tab'), ['new']);
  assert.deepEqual(there('ensure the title in the "Two" Tab is "x"'), ['Two']);
  assert.deepEqual(there('click the "Go" Button in the Default Context'), ['start']);
  // A page's own Tab is an element: what is said of it, or what is `of` it, is on the page.
  assert.deepEqual(there('click the "Close" Button of the "Details" Tab'), []);
  assert.deepEqual(there('click the "Close" Button in the selected Tab'), []);
  assert.deepEqual(words('in the 2nd Row in the "Two" Tab in the "Alice" Browser, click it'), [
    'in Alice',
    'in Two',
    'in',
    'click',
  ]);
  // A value a check holds its thing against is read where that says it is; what no page answers is refused.
  const other = one('ensure the 1st Cell text equals the 1st Cell text in the "Alice" Browser')[0];
  assert.equal(other.there, undefined);
  const against = other.lex!.check!.claim as { object: { elsewhere?: StepAction[] } };
  assert.deepEqual(
    against.object.elsewhere?.map((x) => x.value),
    ['Alice'],
  );
  assert.throws(
    () => one('ensure the 1st Cell is the 1st Cell in the "Alice" Browser'),
    /both are in one place/,
  );
  assert.throws(
    () => one('ensure the 1st Cell text in the "Alice" Browser equals the 1st Cell text'),
    /one side says where it is/,
  );
  assert.throws(
    () => one('ensure the 1st Cell in the "A" Browser is above the 1st Cell in the "B" Browser'),
    /names two places/,
  );
  for (const l of [
    'ensure the 1st Cell in the "Alice" Browser is the 1st Cell',
    'ensure the 1st Cell in the 2nd Tab is not the 1st Cell',
    'ensure the 1st Cell in the "Orders" App is any of the Cells',
  ])
    assert.throws(() => one(l), /both are in one place/, l);
  // Beside a side in the Default Context, one that says no place is where the line is.
  const sides = (l: string) => {
    const [a] = one(l);
    const { object } = a.lex!.check!.claim as { object: { elsewhere?: StepAction[] } };
    return [there(l), object.elsewhere?.map((x) => !!x.asStarted), !!a.onePage];
  };
  const text = 'ensure the 1st Cell text';
  assert.deepEqual(sides(`${text} in the Default Context equals the 1st Cell text`), [['start'], [], false]);
  assert.deepEqual(sides(`${text} equals the 1st Cell text in the Default Context`), [[], [true], false]);
  const cell = 'ensure the 1st Cell';
  assert.deepEqual(sides(`${cell} in the Default Context is the 1st Cell`), [['start'], [], true]);
  assert.deepEqual(sides(`${cell} is above the 1st Cell in the Default Context`), [[], [true], true]);
  assert.deepEqual(sides(`${cell} in the Default Context is above the 2nd Row in the Default Context`), [
    ['start'],
    undefined,
    false,
  ]);
  // What stands after a Browser, an App or the Default Context is said of it, and is no part of it.
  for (const l of [
    'click the 1st "Open" Button in the "Alice" Browser in the 2nd Row',
    'click the 1st "Open" Button in the "Two" Tab in the "Alice" Browser in the 2nd Row',
    'click the 1st "Open" Button in the "Alice" Browser near the "Kim" Cell',
    'click the Row in the "Orders" App containing "Milk"',
    'click the "Open" Button in the "Alice" Browser that is in the 2nd Row',
    'click the "Go" Button in the Default Context in the 2nd Row',
    'ensure the title in the "Alice" Browser in the 2nd Row is "x"',
    'ensure the 1st Cell text equals the 1st Cell text in the "Alice" Browser in the 2nd Row',
    'ensure the 1st Cell is in the "Alice" Browser in the 2nd Row',
    'for every Row in the "Alice" Browser in the 2nd Row, click it',
  ])
    assert.throws(() => one(l), /this goes before the (Browser|App|Default Context)/, l);
  assert.throws(
    () => one('click the "Go" Button in the "Alice" Browser in the "Orders" App'),
    /a thing is in one Browser, Tab or App/,
  );
  assert.deepEqual(there('click the "Open" Button in the "Alice" Browser and in the 2nd Row'), ['Alice']);
  assert.deepEqual(there('click the Row containing "Milk" in the 2nd Browser'), [2]);
  // A mode word on the only phrase after an opener is that phrase's.
  for (const l of [
    'in the 2nd Row, try click it',
    'for every Row, try click it',
    'if "1" is "1", try click it',
  ])
    assert.equal(one(l)[0].group!.at(-1)!.ifItFails, 'ignore', l);
  // An `else` answers its `if` past the opener, the loop or the mode word that stood before it.
  const branches = one('if "1" is "2", in the Row, for every Cell, click it, else save "x" as "y"')[0].group!;
  assert.deepEqual(
    branches.map((a) => a.word),
    ['if', 'group', 'else', 'save'],
  );
  assert.throws(() => one('run "Greet":'), /takes no colon/);
  assert.throws(() => one('click the "View" Button:'), /a colon goes after a phrase that finds something/);
  assert.equal(
    written('ensure 5 is greater than (4 and 3 and 1)'),
    'ensure 5 is greater than (4 and 3 and 1)',
  );
});

test("a block's own profile that changes words: its steps read with them, proved first; outside it they do not", async () => {
  const { withScope } = await import('../data/index.ts');
  const { parseSentence } = await import('./grammar.ts');
  const { profile } = await import('../settings/index.ts');
  const line = 'ensure the "Case" Row is archived';
  withScope('test', 'archive', () => {
    const words = [{ key: 'archived', kind: 'state', about: 'Moved to the archive.' }];
    profile({ grammar: { words, meanings: { 'state:archived': { shows: '.gone' } } } });
    assert.equal(parseSentence(line).actions[0]?.expect, 'archived');
    // What the block says it means is in force in the block, over what is around it.
    assert.equal(stateShows('archived', 'Row')?.value, '.gone');
    withScope('step', 'inner', () => {
      profile({ grammar: { meanings: { 'state:archived': { shows: '.moved' } } } });
      assert.equal(parseSentence(line).actions[0]?.expect, 'archived');
      assert.equal(stateShows('archived', 'Row')?.value, '.moved');
    });
    assert.equal(stateShows('archived', 'Row')?.value, '.gone');
  });
  assert.equal(stateShows('archived', 'Row'), undefined);
  assert.throws(() => parseSentence(line), /"archived" is not a known word/);
  withScope('test', 'clash', () => {
    profile({ grammar: { words: [{ key: 'click', kind: 'state' }] } });
    assert.throws(
      () => parseSentence('click the "Save" Button'),
      /the own profile of block 1 from the outside's grammar does not load/,
    );
  });
});
