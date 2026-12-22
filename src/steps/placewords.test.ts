// A place word says one thing of two elements, wherever it stands: what a check claims of a thing, what
// a description finds by it, and what a how-many word counts by it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Driver } from '../driver/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';

/** Buttons round the one called Base (300,300, 100 by 40), each called by where it lies. */
const BOXES: Record<string, string> = {
  Base: '300,300,100,40',
  Over: '300,200,100,40',
  'Over touching': '300,260,100,40',
  'Over lapping': '300,270,100,40',
  'Over aside': '10,100,60,30',
  Right: '500,300,60,40',
  'Right lower': '500,330,60,40',
  'Right next row': '500,340,60,40',
  'Right touching': '400,300,60,40',
  'Right lapping': '380,300,60,40',
  Under: '320,500,40,30',
  'Under aside': '900,700,60,20',
  Left: '100,310,60,20',
};
const HTML = `<body data-pb-box="0,0,1000,800">
${Object.entries(BOXES)
  .map(([n, box]) => `<button data-pb-box="${box}">${n}</button>`)
  .join('\n')}
<h2 data-pb-box="0,700,500,20">Orders</h2><p data-pb-box="0,720,500,20">Paid</p>
<section data-pb-box="600,0,300,200">
  <h2 data-pb-box="600,0,300,20">Hold <button data-pb-box="700,0,30,20">Plus</button></h2>
  <button data-pb-box="600,50,30,20">Inner</button>
</section></body>`;
const driver = {
  kind: 'browser',
  snapshot: async () => ({ v: 1, kind: 'browser', viewport: { width: 1000, height: 800 }, html: HTML }),
  reveal: async () => {},
  act: async () => {},
} as unknown as Driver;

/** Whether a line holds or finds its thing; a line refused for any other reason fails the test. */
async function holds(line: string): Promise<boolean> {
  try {
    await runOnDriver(driverHost(driver, process.cwd()), line, { timeout: 0, mode: 'full' });
    return true;
  } catch (e) {
    assert.match((e as Error).message, /holds for 0|nothing/, line);
    return false;
  }
}

/** The one answer for `thing word other`, asked in each place the word may stand. */
async function placed(thing: string, word: string, other: string): Promise<boolean> {
  const lines = [
    `ensure the ${thing} is ${word} the ${other}`,
    `click the ${thing} ${word} the ${other}`,
    `ensure the ${thing} ${word} the ${other} exists`,
    `click every ${thing} ${word} the ${other}`,
  ];
  const said = await Promise.all(lines.map(holds));
  assert.equal(new Set(said).size, 1, lines.map((l, k) => `${l}: ${said[k]}`).join('\n'));
  return said[0];
}

test('beside, over and under: a check and a description give one answer for every place', async () => {
  const around: Record<string, string[]> = {
    // Some part of one is over, under or beside the other; the next row, sharing a border, is not.
    above: ['Over', 'Over touching', 'Over lapping'],
    below: ['Under'],
    'left of': ['Left'],
    'right of': ['Right', 'Right lower', 'Right touching', 'Right lapping'],
  };
  for (const [word, are] of Object.entries(around)) {
    const found: string[] = [];
    for (const n of Object.keys(BOXES))
      if (n !== 'Base' && (await placed(`"${n}" Button`, word, '"Base" Button'))) found.push(n);
    assert.deepEqual(found, are, word);
  }
});

test('near, before, after and in: one answer too, for what holds the other as well', async () => {
  for (const [thing, word, other, is] of [
    ['"Right" Button', 'near', '"Base" Button', true],
    ['"Under aside" Button', 'near', '"Base" Button', false],
    ['"Hold" Heading', 'near', '"Plus" Button', false],
    ['"Paid" Text', 'after', '"Orders" Heading', true],
    ['"Paid" Text', 'before', '"Hold" Heading', true],
    // What holds the other is neither before nor after it.
    ['"Plus" Button', 'after', '"Hold" Heading', false],
    ['"Hold" Heading', 'before', '"Plus" Button', false],
    ['"Plus" Button', 'in', '"Hold" Heading', true],
    // A heading holds what is in it, not what stands under it.
    ['"Paid" Text', 'in', '"Orders" Heading', false],
    ['"Inner" Button', 'in', '"Hold" Heading', false],
    ['"Orders" Heading', 'in', '"Orders" Heading', false],
  ] as const)
    assert.equal(await placed(thing, word, other), is, `the ${thing} ${word} the ${other}`);
});

test('near: one thing is the nearest one, and several are every one that is near', async () => {
  // A plural acts on none of several, as with every other place word.
  const at = (x: number) => `${x},300,30,30`;
  const html = `<body data-pb-box="0,0,1000,800"><p data-pb-box="${at(250)}">Base</p>
${[420, 300, 350, 900].map((x) => `<button data-pb-box="${at(x)}">${x}</button>`).join('')}</body>`;
  for (const [line, clicked] of [
    ['click the Button near the "Base" Text', '300'],
    ['click the 2nd Button near the "Base" Text', '350'],
    ['click the last Button near the "Base" Text', '420'],
    ['click every Button near the "Base" Text', '300 350 420'],
    ['for every Button near the "Base" Text, click it', '300 350 420'],
    ['ensure exactly 3 Buttons near the "Base" Text are visible', ''],
  ]) {
    const acted: string[] = [];
    const h = driverHost({
      kind: 'browser',
      snapshot: async () => ({ v: 1, kind: 'browser', viewport: { width: 1000, height: 800 }, html }),
      reveal: async () => {},
      act: async (ref: string) => void acted.push(h.last!.node(ref).text),
    } as unknown as Driver);
    await runOnDriver(h, line, { timeout: 0 });
    assert.equal(acted.sort().join(' '), clicked, line);
    await assert.rejects(
      runOnDriver(h, 'click the Buttons near the "Base" Text', { timeout: 0 }),
      /3 elements match/,
    );
  }
});

test('near: from edge to edge, so a wide item is near what stands in it and beside it', async () => {
  // Two items as wide as the page, each with a button at its right end, and a field under them.
  const html = `<body data-pb-box="0,0,2000,800"><ul data-pb-box="0,0,2000,200">
<li data-pb-box="0,0,2000,40">Lamp <button data-pb-box="1900,5,60,30">Buy lamp</button></li>
<li data-pb-box="0,100,2000,40">Desk <button data-pb-box="1900,105,60,30">Buy desk</button></li></ul>
<p data-pb-box="0,300,2000,20">Terms</p><button data-pb-box="1900,330,60,30">Accept</button>
<button data-pb-box="1900,700,60,30">Close</button></body>`;
  const on = async (line: string) => {
    const acted: string[] = [];
    const h = driverHost({
      kind: 'browser',
      snapshot: async () => ({ v: 1, kind: 'browser', viewport: { width: 2000, height: 800 }, html }),
      reveal: async () => {},
      act: async (ref: string) => void acted.push(h.last!.node(ref).text),
    } as unknown as Driver);
    await runOnDriver(h, line, { timeout: 0 });
    return acted.join();
  };
  assert.equal(await on('click the Button near the "Desk" List Item'), 'Buy desk');
  assert.equal(await on('click the Button near the "Lamp" List Item'), 'Buy lamp');
  assert.equal(await on('click the Button near the "Terms" Text'), 'Accept');
  // A check of one thing near another asks the nearest too, not that there is only one in reach.
  await on('ensure the Button near the "Terms" Text contains "Accept"');
  await on('ensure the "Accept" Button is near the "Terms" Text');
  await on('ensure the "Close" Button is not near the "Terms" Text');
});
