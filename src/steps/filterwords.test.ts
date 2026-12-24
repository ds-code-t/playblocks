// What a filter reads of a thing is the same whatever else its line asks: the elements a step finds by `the
// Checkbox containing "Remember"` alone are those that the evaluator finds where the line asks more of it, for
// every type and every word that looks into a text. And they are the right ones.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Driver } from '../driver/index.ts';
import { categoryNames } from '../element-types/index.ts';
import type { Thing } from '../lexicon/index.ts';
import { describeThing, readQuery } from './bind.ts';
import { stepEngine } from './core.ts';
import { type DriverState, finder } from './finder.ts';
import { stepEvaluator } from './lexrun.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

const at = (x: number, y: number, w = 100, h = 20) => `data-pb-box="${x},${y},${w},${h}"`;
const PAGE = {
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 900 },
  html: `<body ${at(0, 0, 800, 900)}><h1 id="h1" ${at(10, 10, 300, 30)}>Order <b ${at(60, 10, 60, 30)}>Total</b></h1>
    <label id="l1" ${at(10, 50, 200)}><input type="checkbox" checked id="c1" ${at(10, 50, 15, 15)}>Remember me</label>
    <div ${at(10, 80, 300)}><input type="checkbox" id="c2" ${at(10, 80, 15, 15)}><span ${at(30, 80)}>Save it all</span></div>
    <label ${at(10, 110)}><input type="radio" id="r1" ${at(10, 110, 15, 15)}>Express</label>
    <button id="b1" ${at(10, 140, 60, 25)}>Save</button>
    <button id="b2" class="icon-trash" data-pb-shown="" ${at(80, 140, 25, 25)}></button>
    <button id="b3" ${at(120, 140, 60, 25)}>Save all</button>
    <label for="t1" ${at(10, 180, 60)}>Email</label><input id="t1" value="Ada" data-pb-shown="Email" ${at(80, 180)}>
    <label for="t2" ${at(10, 210, 60)}>Note</label><textarea id="t2" ${at(80, 210, 100, 40)}>Total 40</textarea>
    <label for="d1" ${at(10, 260, 60)}>Fruit</label><select id="d1" ${at(80, 260)}><option selected>Pears</option><option>Apples</option></select>
    <table id="tb" ${at(10, 300, 400, 90)}><thead><tr id="tr0" ${at(10, 300, 400, 30)}><th ${at(10, 300, 200, 30)}>Name</th><th ${at(210, 300, 200, 30)}>Total</th></tr></thead>
      <tbody><tr id="tr1" ${at(10, 330, 400, 30)}><td id="td1" ${at(10, 330, 200, 30)}>Ada</td><td id="td2" ${at(210, 330, 200, 30)}>40</td></tr>
      <tr id="tr2" ${at(10, 360, 400, 30)}><td id="td3" ${at(10, 360, 200, 30)}>Di</td><td id="td4" ${at(210, 360, 200, 30)}>Save</td></tr></tbody></table>
    <section id="s1" ${at(10, 400, 400, 60)}><h2 id="h2" ${at(10, 400, 200, 25)}>Help</h2><p id="p1" ${at(10, 430, 200, 25)}>Express mail</p></section>
    <div role="group" aria-label="Quiet corner" id="g1" ${at(10, 540, 200, 25)}></div>
    <div role="tablist" ${at(10, 480, 200, 25)}><button role="tab" id="tab1" aria-selected="true" ${at(10, 480, 90, 25)}>Email</button></div>
    <div role="tabpanel" id="tp1" aria-labelledby="tab1" ${at(10, 510, 200, 25)}>Panel words</div></body>`,
};
const driver = {
  kind: 'browser',
  snapshot: async () => PAGE,
  reveal: async () => {},
  act: async () => {},
} as unknown as Driver;

/** What a description finds by the two ways a line is answered: by the finder, and by the evaluator. */
async function both() {
  const host = driverHost(driver, process.cwd());
  const state: DriverState = {};
  const find = finder(host, { mode: 'human', timeout: 0, state: () => state });
  const snap = await host.snap();
  const nothing = async () => ({ there: [], gone: 0 });
  const ev = stepEvaluator(async () => ({ find, host }), nothing, undefined);
  const engine = stepEngine();
  const ids = (nodes: { el: Element; ref: string }[]) =>
    nodes.map((n) => n.el.getAttribute('id') ?? n.el.localName).join(' ');
  const read = (line: string) => readQuery(line, engine) as Thing;
  return {
    evaluator: async (line: string) =>
      ids(
        (await ev.nodes({ ...read(line), quant: undefined })).flatMap((x) => ('node' in x ? [x.node] : [])),
      ),
    /** None of a type that is told by what it is of. */
    finder: async (line: string) => {
      const d = describeThing(read(line));
      return d && ids(await find.matchAll(snap, find.words(d)));
    },
  };
}

/** What no page's elements are, or only by where they stand. */
const APART = /^(data |custom|page$|window$|default context$|ancestor$|child$|parent$|descendant$)/;

test('a filter finds the same elements whatever else its line asks, for every type', async () => {
  const by = await both();
  let found = 0;
  for (const type of categoryNames().filter((t) => !APART.test(t)))
    for (const text of ['Remember', 'Save', 'trash', 'Ada', 'Total', 'Email', 'Express', 'Help'])
      for (const says of ['contains', 'starts with', 'ends with']) {
        const line = `every ${type.replace(/\b[a-z]/g, (c) => c.toUpperCase())} that ${says} "${text}"`;
        const all = await by.finder(line);
        if (all === undefined) continue;
        assert.equal(await by.evaluator(line), all, line);
        if (all) found++;
      }
  assert.ok(found > 100, `${found} found any`);
});

/** What each filter finds, whichever way it is written. */
const FINDS: [filter: string, ids: string][] = [
  ['Checkbox containing "Remember"', 'c1'],
  ['Checkbox containing /R.m/', 'c1'],
  ['Checkbox containing "Save"', 'c2'],
  ['Checkbox not containing "Remember"', 'c2'],
  ['Checkbox containing any of ("Save" and "Remember")', 'c1 c2'],
  ['Checkbox containing none of ("Remember" and "x")', 'c2'],
  ['Checkbox that contains "e" and that contains "Save"', 'c2'],
  ['Checkbox that is checked or that contains "Save"', 'c1 c2'],
  ['Radio starting with "Exp"', 'r1'],
  ['Button containing any of ("all" and "Email")', 'b3'],
  // By what its look is called, where the type goes by that.
  ['Icon Button containing "trash"', 'b2'],
  ['Icon Button not containing "trash"', ''],
  ['Icon Button containing any of ("x" and "trash")', 'b2'],
  ['Tabpanel containing "Email"', 'tp1'],
  // A label is what a field is called, and never what stands in it.
  ['Textbox containing "Ada"', 't1'],
  ['Textbox containing "Email"', ''],
  ['Textarea containing "Total"', 't2'],
  ['Textarea containing "Note"', ''],
  ['Dropdown containing "Pears"', 'd1'],
  ['Dropdown not containing "Fruit"', 'd1'],
  ['Cell containing "Total"', ''],
  ['Column containing "Ada"', 'td1'],
  ['Row containing a number', 'tr1'],
  // One of several that stand one in another is the innermost that says it, by all it is called.
  ['Element containing "Remember"', 'c1'],
  ['Element containing "Ada"', 't1 td1'],
  ['Element containing "Quiet"', 'g1'],
  // A piece of the words does not begin or end the whole, nor do words make a thing look so.
  ['Heading starting with "Total"', ''],
  ['Heading ending with "Total"', 'h1'],
  ['Row starting with "Save"', ''],
  ['Delete Button containing "Save"', ''],
  ['Delete Button containing "trash"', 'b2'],
];

test('a filter finds what the thing is called and says', async () => {
  const by = await both();
  for (const [filter, ids] of FINDS) assert.equal(await by.evaluator(`every ${filter}`), ids, filter);
});

test('a line that asks more of a thing it finds by its words answers as one that asks nothing more', async () => {
  const holds = (line: string) =>
    runOnDriver(driverHost(driver, process.cwd()), line, { timeout: 0 }).then(
      () => true,
      (e: { code?: string }) => {
        assert.ok(['E_ASSERT', 'E_NOT_FOUND'].includes(e.code ?? ''), `${line}: ${e}`);
        return false;
      },
    );
  for (const [line, is] of [
    ['ensure the Checkbox containing "Remember" is visible', true],
    ['ensure the Checkbox containing "Remember" is visible and checked', true],
    ['ensure no Checkbox containing "Remember" is visible and checked', false],
    ['ensure no Checkbox containing any of ("Remember" and "x") exists', false],
    ['ensure no Checkbox containing "Forget" is visible and checked', true],
    ['get every Checkbox, then ensure exactly 1 of them that contains "Remember" is checked', true],
    ['get every Textbox, then ensure exactly 1 of them that contains "Email" is visible', false],
    // A box says what stands in its label, in a check of it as where it is found by it; a field, what it holds.
    ['ensure the 1st Checkbox contains "Remember"', true],
    ['ensure no Checkbox contains "Remember"', false],
    ['ensure no Textbox contains "Email"', true],
    ['ensure exactly 1 Element contains "Remember me"', true],
    ['ensure no Element contains "trash"', true],
    ['ensure no Element contains "Quiet"', true],
  ] as const)
    assert.equal(await holds(line), is, line);
});
