// Several things kept together under one name: what one save keeps (`save every Row as "rows"`), a group in
// parentheses, a list kept whole. A loop goes through them as the things they are, a thing is in the name
// where it is one of them or in one, and a name saved again with one thing is that one alone. Several that a
// `get`, a `save` or a given line names are each itself, and `them`. On a page and on a live session alike; in a
// test, what a flow or a custom step is handed, and things kept in another tab too. A list that is drawn anew as a
// line begins, or at each press, is waited for as one thing is. What a query finds in stored data is asked and
// gone through as things are.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { currentScope, withScope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const row = (name: string) =>
  `<tr aria-label="${name}"><td>${name}</td><td><button onclick="this.dataset.n = 1 + Number(this.dataset.n ?? 0)">Pick</button></td></tr>`;
const PAGE = `<main><table aria-label="People"><tbody>${['Ada', 'Bob', 'Cy', 'Di'].map(row).join('')}</tbody></table><a href="#help">Help</a></main>`;

/** Two rows, each kept by itself. */
const BOB_CY = 'save the "Bob" Row as "bob"; save the "Cy" Row as "cy"';

/** What keeps the things, the line over them, and how often each Pick is pressed by it. */
const LINES: [keeps: string, line: string, pressed: string][] = [
  ['save every Row as "rows"', 'for every Row in {{rows}}, click the "Pick" Button in it', '1111'],
  ['save every Row as "rows"', 'for every Row in {{rows}} as "r", click the "Pick" Button in {{r}}', '1111'],
  ['save every Row as "rows"', 'for every "Bob" Row in {{rows}}, click the "Pick" Button', '0100'],
  ['save every Row as "rows"', 'for 2 Rows in {{rows}}, click the "Pick" Button', '1100'],
  ['save every Row as "rows"', 'in every Row in {{rows}}, click the "Pick" Button', '1111'],
  ['save every Row as "rows"', 'click the "Pick" Button in the 3rd Row in {{rows}}', '0010'],
  // One found is one of the set too.
  [
    'save every Row containing "Cy" as "some"',
    'for every Row in {{some}}, click the "Pick" Button in it',
    '0010',
  ],
  // Several named together are kept as the things they are, as a set is.
  [
    'save (the "Cy" Row and the "Ada" Row) as "two"',
    'for every Row in {{two}}, click the "Pick" Button in it',
    '1010',
  ],
  [
    'save the "Cy" Row and the "Ada" Row as "two"',
    'for all of {{two}}, click the "Pick" Button in it',
    '1010',
  ],
  [
    'save (every Row containing "i" and the "Ada" Row) as "two"',
    'for {{two}}, click the "Pick" Button',
    '2111',
  ],
  [
    'save (the "Cy" Row and the "Help" Link) as "both"',
    'for every Row in {{both}}, click the "Pick" Button in it',
    '0010',
  ],
  // What is no one of them is looked for in each.
  ['save (the "Cy" Row and the "Ada" Row) as "two"', 'click every "Pick" Button in {{two}}', '1010'],
  ['save (the "Cy" Row and the "Ada" Row) as "two"', 'in {{two}}, click every "Pick" Button', '1010'],
  ['save (the "Cy" Row and the "Ada" Row) as "two"', 'for every Button in {{two}}, click it', '1010'],
  [
    'save (the "Cy" Row and the "Ada" Row) as "two"',
    'for every Row not in {{two}}, click the "Pick" Button in it',
    '0101',
  ],
  ['save (the "Cy" Row and the "Ada" Row) as "two"', 'not in {{two}}, click every "Pick" Button', '0101'],
  // A name that a line gives, and a list kept whole.
  ['', 'get every Row as "rows", then for every Row in {{rows}}, click the "Pick" Button in it', '1111'],
  ['save every Row kept whole as "all"', 'for every Row in {{all}}, click the "Pick" Button in it', '1111'],
  ['save every Row kept whole as "all"', 'for all of {{all}}, click the "Pick" Button in it', '1111'],
  ['save every Row kept whole as "all"', 'click every "Pick" Button in {{all}}', '1111'],
  // A name is what was saved under it last: another set, or, saved anew by itself, that one thing.
  [
    'save every Row as "rows"; save (the "Cy" Row and the "Ada" Row) as "rows"',
    'click every "Pick" Button in {{rows}}',
    '1010',
  ],
  ['for every Row, save it as "row"', 'click every "Pick" Button in {{row}}', '0001'],
  ['save every Row as "row"; save the "Bob" Row as "row"', 'for every Button in {{row}}, click it', '0100'],
  // Kept ones that a `get` names, one or several, are what it is and what they are after it, not what was before.
  ...(
    [
      ['{{bob}}', '0100'],
      ['{{bob}} and {{cy}}', '0110'],
      ['{{bob}} or {{cy}}', '0100'],
      ['any of ({{bob}} and {{cy}})', '0100'],
      ['all of ({{bob}} and {{cy}})', '0110'],
      ['{{bob}} and the "Cy" Row', '0110'],
      ['the "Cy" Row and {{bob}}', '0110'],
      [`'Row: {{bob}}' and the "Cy" Row`, '0110'],
      ['it and {{cy}}', '1010'],
      ['{{bob}} and "a word"', '0100'],
      // What is read off them is a value, which leaves the thing before.
      ['"{{bob}}" and "{{cy}}"', '1000'],
    ] as const
  ).map(([what, pressed]): [string, string, string] => [
    BOB_CY,
    `get the "Ada" Row, then get ${what}, then click every "Pick" Button in them`,
    pressed,
  ]),
  [
    BOB_CY,
    'get {{bob}} and {{cy}} as "both", then for all of {{both}}, click the "Pick" Button in it',
    '0110',
  ],
  [`${BOB_CY}; given "both" is ({{bob}} and {{cy}})`, 'click every "Pick" Button in {{both}}', '0110'],
  [`${BOB_CY}; given "both" is ({{bob}} and the "Di" Row)`, 'click every "Pick" Button in {{both}}', '0101'],
  // Saved, they are what they are, in that line and the next.
  ...(
    [
      ['{{bob}}', '0100'],
      ['{{bob}} and {{cy}}', '0110'],
      ['the "Cy" Row and {{bob}}', '0110'],
      ['{{bob}} or the "Cy" Row', '0100'],
      ['the "Zed" Row or {{bob}}', '0100'],
    ] as const
  ).flatMap(([what, pressed]): [string, string, string][] => [
    [BOB_CY, `get the "Ada" Row, then save ${what} as "k", then click every "Pick" Button in them`, pressed],
    [`${BOB_CY}; save ${what} as "k"`, 'click every "Pick" Button in {{k}}', pressed],
  ]),
  // By itself, as a place beside another is, a name is its last.
  ['save (the "Cy" Row and the "Ada" Row) as "two"', 'below {{two}}, click the 1st "Pick" Button', '0100'],
  [
    'save (the "Cy" Row and the "Ada" Row) as "two"',
    'for every Thing in {{two}}, click the "Pick" Button in it',
    '1010',
  ],
  // After a word that says how many, it is all that was saved under it.
  ['for every Row, save it as "row"', 'click every "Pick" Button in any of {{row}}', '1111'],
  ['save (the "Cy" Row and the "Ada" Row) as "two"', 'click every "Pick" Button in any of {{two}}', '1010'],
  // The names of things in a group are the things they name.
  [
    'save the "Cy" Row as "a"; save the "Ada" Row as "b"; save ({{a}} and {{b}}) as "ab"',
    'click every "Pick" Button in {{ab}}',
    '1010',
  ],
  // What is put to those a name keeps is a thing too, and each of several.
  [
    'save (the "Cy" Row and the "Ada" Row) as "two"; insert (the "Bob" Row) into {{two}}',
    'click every "Pick" Button in {{two}}',
    '1110',
  ],
  [
    'save (the "Cy" Row and the "Ada" Row) as "two"; insert (every Row containing "i") into {{two}}',
    'click every "Pick" Button in {{two}}',
    '1111',
  ],
  [
    'save (the "Cy" Row and the "Ada" Row) as "two"; insert {{two[0]}} into {{two}}',
    'for all of {{two}}, click the "Pick" Button in it',
    '1020',
  ],
  [
    'save (the "Cy" Row and the "Ada" Row) kept whole as "all"; insert (the "Bob" Row) into {{all}}',
    'for all of {{all}}, click the "Pick" Button in it',
    '1110',
  ],
];

const NAMES = 'for every Row, save its label as "names"';
const MIX = 'save (the "Cy" Row and "hello" and the "Ada" Row) as "mix"';
const NOT_EACH = '{{mix}} keeps several, and not each of them is a thing on the page';

const ORDERS = `set "orders" to {{$eval('[{"id":1,"tag":"a"},{"id":2,"tag":"b"}]')}}`;
/** What lines over stored data keep. */
const DATA: [keeps: string, line: string, kept: string][] = [
  ['save ("a" and "b") as "n"', 'get the 1st Data in {{n}}, then save it as "got"', 'a'],
  ['save ("a" and "b") as "n"', 'get the last Data in {{n}}, then save it as "got"', 'b'],
  ['save ("a" and "b") as "n"', 'for every Data in {{n}}, save it as "got"', 'a b'],
  [ORDERS, `for every '**.id' Data in {{orders}}, save it as "got"`, '1 2'],
  [ORDERS, `for '**.id' Data in {{orders}} that is greater than 1, save it as "got"`, '2'],
  [ORDERS, `get {{orders}}, then for every '**.tag' Data, save it as "got"`, 'a b'],
  [
    ORDERS,
    `get {{orders}}, then get the "tag" Data Cell of the 2nd Data Row in it, then save it as "got"`,
    'b',
  ],
  [ORDERS, `for any '**.nix' Data in {{orders}}, save it as "got"`, ''],
];

const HOLDS: [keeps: string, line: string, no: string][] = [
  ['save the "Cy" Row and the "Ada" Row as "two"', 'ensure every Row in {{two}} is visible', ''],
  ['save the "Cy" Row and the "Ada" Row as "two"', 'ensure exactly 2 Rows in {{two}} are visible', ''],
  ['save the "Cy" Row and the "Ada" Row as "two"', 'ensure the "Ada" Row is in {{two}}', ''],
  ['save the "Cy" Row and the "Ada" Row as "two"', 'ensure the "Bob" Row is not in {{two}}', ''],
  [
    'save the "Cy" Row and the "Ada" Row as "two"',
    'ensure the "Bob" Row is in {{two}}',
    'it holds for 0 of 1',
  ],
  ['save the "Cy" Row and the "Ada" Row as "two"', 'click the "Pick" Button in {{two}}', '2 elements match'],
  // A check asks each of those a `get` or a given line named.
  [BOB_CY, 'get the "Ada" Row, then get {{bob}} and {{cy}}, then ensure they contain "Pick"', ''],
  [
    BOB_CY,
    'get the "Ada" Row, then get {{bob}} and {{cy}}, then ensure they contain "Bob"',
    'it shows "Cy Pick"',
  ],
  [`${BOB_CY}; given "both" is ({{bob}} and {{cy}})`, 'ensure {{both}} contain "Bob"', 'it holds for 1 of 2'],
  // Every save of a name counts after a word that says how many, on either side.
  [NAMES, 'ensure none of {{names}} is "Ada"', 'it holds for 1 of 4'],
  [NAMES, 'ensure all of {{names}} contains "Di"', 'it holds for 1 of 4'],
  [NAMES, 'ensure exactly 1 of {{names}} is "Ada"', ''],
  [NAMES, 'ensure none of \'text: {{names}}\' is "Ada"', 'it holds for 1 of 4'],
  [NAMES, 'ensure "Ada" is none of {{names}}', 'none of ("Ada", "Bob", "Cy", "Di")'],
  [NAMES, 'ensure "Ada" is any of {{names}}', ''],
  [NAMES, 'ensure {{names}} is "Di"', ''],
  ['for every Row, save it as "row"', 'ensure exactly 4 of {{row}} are visible', ''],
  ['save the "Cy" Row and the "Ada" Row as "two"', 'ensure the "Cy" Row is in none of {{two}}', '0 of 1'],
  ['save the "Cy" Row and the "Ada" Row as "two"', 'ensure the "Bob" Row is in none of {{two}}', ''],
  // Several that are not things alone are no place.
  [MIX, 'click every "Pick" Button in {{mix}}', NOT_EACH],
  [MIX, 'in {{mix}}, click every "Pick" Button', NOT_EACH],
  [MIX, 'for every Row in {{mix}}, click the "Pick" Button in it', NOT_EACH],
  [MIX, 'ensure the "Cy" Row is not in {{mix}}', NOT_EACH],
  // Data that is found is asked as things are, and where nothing says what it is in, the line stops.
  ['save ("a" and "b") as "n"', 'ensure no Data in {{n}} is "a"', 'it holds for 1 of 2'],
  ['save ("a" and "b") as "n"', 'ensure any Data in {{n}} is "a"', ''],
  ['save ("a" and "b") kept whole as "n"', 'ensure no Data in {{n}} is "a"', 'it holds for 1 of 2'],
  [ORDERS, `ensure no '**.id' Data in {{orders}} is 1`, 'it holds for 1 of 2'],
  [ORDERS, `ensure every '**.id' Data in {{orders}} is less than 3`, ''],
  ['', 'ensure no Data Row in the "People" Table contains "Ada"', 'looked for in no stored value'],
  ['', `get '**.nix' Data in {{$json('{}')}}`, 'nothing was found'],
  ['save ("a" and "b") as "n"', 'get the 1st Data in {{n}}, then ensure it is "a"', ''],
  // Of the things that `it` stands for each is one.
  ['', 'get every Row, then ensure any Data in it contains "Bob"', ''],
  ['', 'get every Row, then ensure no Data in it contains "Bob"', 'it holds for 1 of 4'],
  ['', 'click the 2nd Button, then ensure no Data in it is "Pick"', 'it holds for 1 of 1'],
  ['', 'wait for 1 millisecond, then ensure no Data in it is "Pick"', 'returned nothing'],
  [
    '',
    'get the "People" Table, then ensure no Data Row in it contains "Bob"',
    'looked for in no stored value',
  ],
  // One of them that is not there is never left out unsaid.
  ['', 'save (the "Ada" Row and the "Nobody" Row) as "two"', 'no Row "Nobody" was found'],
  ['', 'log (the "Ada" Row and the "Nobody" Row)', 'no Row "Nobody" was found'],
];

test('things kept together are gone through, and are a place', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  for (const where of ['a page', 'a live session']) {
    const page = await browser.newPage();
    const host = driverHost(new BrowserDriver(page), process.cwd(), page);
    const run = (line: string) =>
      where === 'a page'
        ? runSentence(page, line, { timeout: 300 })
        : runOnDriver(host, line, { timeout: 300 });
    const pressed = () =>
      page
        .locator('button')
        .evaluateAll((all) => all.map((b) => (b as HTMLElement).dataset.n ?? '0').join(''));
    for (const [keeps, line, want] of LINES)
      await withScope('test', `${where}: ${line}`, async () => {
        await page.setContent(PAGE);
        for (const l of keeps.split('; ').filter(Boolean)) await run(l);
        await run(line);
        assert.equal(await pressed(), want, `${where}: ${keeps}, then ${line}`);
      });
    for (const [keeps, line, no] of HOLDS)
      await withScope('test', `${where}: ${line}`, async () => {
        await page.setContent(PAGE);
        for (const l of keeps.split('; ').filter(Boolean)) await run(l);
        const said = await run(line).then(
          () => '',
          (e: Error) => e.message,
        );
        assert.ok(no ? said.includes(no) : !said, `${where}: ${line}: ${said || 'it ran'}`);
      });
    for (const [keeps, line, want] of DATA)
      await withScope('test', `${where}: ${line}`, async () => {
        await run(keeps);
        await run(line);
        assert.equal(currentScope().map.all('got').join(' '), want, `${where}: ${line}`);
      });
    await withScope('test', where, async () => {
      await page.setContent(PAGE);
      for (const l of BOB_CY.split('; ')) await run(l);
      await page.getByRole('row', { name: 'Bob' }).evaluate((tr) => tr.remove());
      // Of one or another it is the one that is there.
      await run('get {{bob}} or {{cy}}, then click the "Pick" Button in it');
      assert.equal(await pressed(), '010', where);
      await assert.rejects(run('get {{bob}} or the "Bob" Row'), /none of them was found/, where);
    });
    await withScope('test', where, async () => {
      await page.setContent(PAGE);
      await run('save every Row as "rows"');
      // One gone is passed over; with none left there is nothing to go through.
      await page
        .locator('tr')
        .nth(1)
        .evaluate((tr) => tr.remove());
      await run('for every Row in {{rows}}, click the "Pick" Button in it');
      await run('click every "Pick" Button in {{rows}}');
      assert.equal(await pressed(), '222', where);
      await page.locator('tbody').evaluate((all) => all.replaceChildren());
      await assert.rejects(run('for every Row in {{rows}}, click it'), /nothing to repeat for/, where);
      await assert.rejects(run('click every "Pick" Button in {{rows}}'), /\{\{rows\[0\]\}\}/, where);
    });
  }
});

/** A list that is taken away and drawn anew, whole or one row after the other; `o.each`: at each press, too. */
const DRAWN = `<main><table aria-label="People"><tbody></tbody></table></main><script>
  const names = ['Ada', 'Bob', 'Cy', 'Di'];
  const o = { each: undefined };
  const pressed = [];
  let nth = 0;
  const row = (n) => {
    const tr = document.createElement('tr');
    tr.setAttribute('aria-label', n);
    tr.innerHTML = '<td>' + n + '</td><td><button>Pick</button></td>';
    tr.onclick = () => { pressed.push(n); if (o.each) draw(...o.each); };
    return tr;
  };
  const body = document.querySelector('tbody');
  const draw = (gap, step) => {
    const mine = ++nth;
    const put = (k) => {
      if (mine !== nth || !names[k]) return;
      body.append(row(names[k]));
      step ? setTimeout(put, step, k + 1) : put(k + 1);
    };
    body.replaceChildren();
    setTimeout(put, gap, 0);
  };
  body.append(...names.map(row));
</script>`;
declare const o: { each?: number[] };
declare const pressed: string[];
declare const draw: (gap: number, step: number) => void;

test('things kept together are waited for together, where the page draws them anew', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const TWO = 'save (the "Cy" Row and the "Ada" Row) as "k"';
  const lines: [keeps: string, line: string, on: string][] = [
    ['save every Row as "k"', 'click every "Pick" Button in {{k}}', 'Ada Bob Cy Di'],
    ['save every Row as "k"', 'in all of {{k}}, click every "Pick" Button', 'Ada Bob Cy Di'],
    ['save every Row as "k"', 'for every Row in {{k}}, click the "Pick" Button in it', 'Ada Bob Cy Di'],
    ['save every Row as "k"', 'for all of {{k}}, click the "Pick" Button in it', 'Ada Bob Cy Di'],
    ['save every Row kept whole as "k"', 'click {{k}}', 'Ada Bob Cy Di'],
    [TWO, 'click every "Pick" Button in {{k}}', 'Ada Cy'],
    [TWO, 'click every "Pick" Button in any of {{k}}', 'Ada Cy'],
    [TWO, 'click all of {{k}}', 'Ada Cy'],
  ];
  for (const where of ['a page', 'a live session'])
    for (const [gap, step, each] of [
      [60, 0],
      [300, 0],
      [120, 70],
      [150, 0, true],
    ] as [number, number, true?][])
      for (const [keeps, line, on] of lines) {
        const page = await browser.newPage();
        const host = driverHost(new BrowserDriver(page), process.cwd(), page);
        const run = (l: string) =>
          where === 'a page'
            ? runSentence(page, l, { timeout: 3000 })
            : runOnDriver(host, l, { timeout: 3000 });
        const what = `${where}, away for ${gap} ms, ${step} a row${each ? ', at each press' : ''}: ${line}`;
        await withScope('test', what, async () => {
          await page.setContent(DRAWN);
          await run(keeps);
          await page.evaluate(([gap, step, each]) => (each ? (o.each = [gap, step]) : draw(gap, step)), [
            gap,
            step,
            each,
          ] as const);
          await run(line);
          assert.equal((await page.evaluate(() => pressed)).sort().join(' '), on, what);
        });
        await page.close();
      }
});

test('a line that looks in many kept rows costs about what one in their table does', async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await withScope('test', 'two hundred rows', async () => {
    const names = Array.from({ length: 200 }, (_, k) => `Row ${k}`);
    await page.setContent(`<table><tbody>${names.map(row).join('')}</tbody></table>`);
    await runSentence(page, 'save every Row as "rows"');
    const from = Date.now();
    await runSentence(page, 'in {{rows}}, click the 3rd "Pick" Button', { timeout: 60_000 });
    const took = Date.now() - from;
    assert.ok(took < 8000, `it took ${took} ms`);
  });
});

const SPEC = `import { expect } from '@playwright/test';
import { data, pb, test } from 'playblocks';

const PAGE = ${JSON.stringify(PAGE)};
const picked = (page) => page.locator('button').evaluateAll((all) => all.map((b) => b.dataset.n ?? '0').join(''));

test('handed on', async ({ page }) => {
  await page.setContent(PAGE);
  expect(await pb(\`'(pick in (every Row containing "Bob"))'\`)).toBe('the 1st Row containing "Bob"');
  await pb(\`'(pick in (every Row))'\`);
  expect(await picked(page)).toBe('2422');
  expect(await pb(\`'(pick in ((the "Bob" Row and the "Cy" Row)))'\`)).toBe('the "Bob" Row, the "Cy" Row');
  expect(await picked(page)).toBe('2642');
  await pb('run "Pick" passing "rows" set to (the "Ada" Row and the "Bob" Row)');
  expect(await picked(page)).toBe('3742');
  await pb('run "Pick" passing "rows" set to every Row');
  expect(await picked(page)).toBe('4853');
  // Kept by names of their own, they are handed on as the things they are too.
  await pb('save the "Bob" Row as "bob", then save the "Di" Row as "di"');
  expect(await pb(\`'(pick in (({{bob}} and {{di}})))'\`)).toBe('the "Bob" Row, the "Di" Row');
  await pb('run "Pick" passing "rows" set to ({{bob}} and {{di}})');
  // Bob's is pressed 11 times by now.
  expect(await picked(page)).toBe('41156');
  await expect(pb('run "Pick" passing "rows" set to (the "Ada" Row and the "Help" Link)', { timeout: 300 })).rejects.toThrow(
    /the rows of "Pick" is a Row, and this is the "Help" Link/,
  );
});

test('kept in another tab', async ({ page, context }) => {
  await page.setContent(PAGE);
  await pb('save every Row as "rows"');
  await pb('save every Row kept whole as "all"');
  await pb('open a new Tab');
  await pb('for every Row in {{rows}}, click the "Pick" Button in it');
  await pb('click every "Pick" Button in {{rows}}');
  expect(await picked(page)).toBe('2222');
  await pb('for every Row in {{all}}, click the "Pick" Button in it');
  await pb('in {{all}}, click every "Pick" Button');
  expect(await picked(page)).toBe('4444');
  // Pinned to a layer, a name keeps the same things.
  await pb('save (the "Cy" Row and the "Ada" Row) to the run as "both"', { page });
  await pb('save every Row as "both"', { page });
  await pb('click every "Pick" Button in {{run: both}}');
  await pb('for every Row in {{run: both}}, click the "Pick" Button in it');
  expect(await picked(page)).toBe('6464');
});

test('looked in as they stood', async ({ page }) => {
  await page.setContent(PAGE);
  await pb('save the "Cy" Row and the "Ada" Row as "two"');
  await page.getByRole('row', { name: 'Bob' }).getByRole('button').evaluate((b) => b.append(' now'));
  await page.getByRole('row', { name: 'Ada' }).getByRole('button').evaluate((b) => b.append(' later'));
  await page.locator('button').evaluateAll((all) => all.map((b) => b.replaceChildren('Pick')));
  await pb('ensure the "Pick later" Button in {{two}} was visible in the last 20 seconds');
  await pb('ensure the "Pick later" Button was in {{two}} in the last 20 seconds');
  await expect(pb('ensure the "Pick now" Button was in {{two}} in the last 20 seconds')).rejects.toThrow(
    /no \\(looked back/,
  );
});

test('stored data that a line saved as several', async () => {
  await pb('save ("a" and "b") as "names"');
  await pb('for every Data in {{names}} as "n", save "{{n}}!" as "said"');
  expect(data.get('said')).toBe('b!');
  expect(await pb('get Data in {{names}}')).toEqual(['a', 'b']);
});
`;

test('things are handed to a flow and a custom step as what they are', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'flows/pick.ts': `import { flow, pb } from 'playblocks';

export const pick = flow('Pick', { inputs: { rows: { kind: 'Row' } } }, async () => {
  await pb('for every Row in {{rows}}, click the "Pick" Button in it');
});
`,
    'profiles/default/pick-in.ts': `import { define, pb } from 'playblocks';

export default define('custom step', 'pick in (rows: Row)', {
  run: async ({ rows }) => {
    await pb('for every Row in {{rows}}, click the "Pick" Button in it');
    await pb('for every Data in {{rows}}, click the "Pick" Button in it');
    return rows.map((r) => r.description).join(', ');
  },
});
`,
    'tests/lists.spec.ts': SPEC,
  });
  const s = await runTests(dir, {});
  assert.deepEqual([s.passed, s.failed, s.flaky], [4, 0, 0], JSON.stringify(s.failures, null, 1));
});
