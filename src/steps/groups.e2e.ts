// A Group, the Parent of a Group and of that, a Section by its label, the Item of a match, and
// context, in the grammar's words.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { query, Snapshot } from '../snapshot/index.ts';
import { driverHost, runOnDriver } from './ondriver.ts';
import { runSentence } from './run.ts';

const PAGE = `
  <div id="orders">
    <h2>Orders</h2>
    <p>Recent orders this week</p>
    <div class="cards">
      <div class="wrap"><div class="card"><button>Open</button> Order 1</div></div>
      <div class="wrap"><div class="card"><button>Open</button> Order 2</div></div>
    </div>
    <div class="cards">
      <div class="wrap"><div class="card"><button>Open</button> Order 3</div></div>
      <div class="wrap"><div class="card"><button>Open</button> Order 4</div></div>
      <div class="wrap"><div class="card"><button>Open</button> Order 5</div></div>
    </div>
  </div>
  <div id="returns">
    <h2>Returns</h2>
    <p>Items sent back</p>
    <div class="cards">
      <div class="wrap"><div class="card"><button>Open</button> Return 1</div></div>
      <div class="wrap"><div class="card"><button>Open</button> Return 2</div></div>
    </div>
  </div>
  <h3>Totals</h3><button>Sum</button><button>Average</button><h3>Notes</h3><button>Edit</button>
  <output id="out"></output>
  <script>
    for (const b of document.querySelectorAll('button'))
      b.addEventListener('click', () => {
        document.getElementById('out').textContent = (b.closest('.card')?.textContent ?? b.textContent).trim();
      });
  </script>`;

test('groups, Sections, items and between', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    await page.setContent(PAGE);
    const run = (s: string) => runSentence(page, s, { timeout: 1500 });
    const out = () => page.locator('#out').textContent();
    // A group: the Open buttons that share their closest container, numbered in page order.
    await run('click the 1st "Open" Button in the 2nd Group');
    assert.equal(await out(), 'Open Order 3');
    await run('click the last "Open" Button in the last Group');
    assert.equal(await out(), 'Open Return 2');
    // A parent group takes in a second group: Orders' two card lists; the grandparent, everything.
    await run('click the last "Open" Button in the Parent of the 1st Group');
    assert.equal(await out(), 'Open Order 5');
    await assert.rejects(() => run('click the 1st Group'), /never found by itself/);
    // A Section by its label: the biggest container the label still starts.
    await run('click the 2nd "Open" Button in the "Returns" Section');
    assert.equal(await out(), 'Open Return 2');
    await run('ensure the "Orders" Section contains "Order 5"');
    await run('ensure the "Orders" Section does not contain "Return 1"');
    // The parent Section takes in another Section's label: Orders and Returns sit in the body here,
    // so wrap them in one container to see it.
    await page.evaluate(() => {
      const w = document.createElement('main');
      w.append(document.getElementById('orders')!, document.getElementById('returns')!);
      document.body.prepend(w);
    });
    await run('ensure the Parent of the "Orders" Section contains "Return 2"');
    await run('ensure the "Orders" Section does not contain "Return 2"');
    // between: after one element and before another.
    await run('click the 1st Button between the "Totals" Heading and the "Notes" Heading');
    assert.equal(await out(), 'Sum');
    await run('ensure the last Button between the "Totals" Heading and the "Notes" Heading is "Average"');
    // The item of a match: its highest wrapper holding only that match.
    await run(`ensure (the Item of the 3rd "Open" Button)'s "class" attribute is "wrap"`);
    await run('ensure the Item of the 3rd "Open" Button contains "Order 3"');
    await run('ensure the Item of the 3rd "Open" Button does not contain "Order 4"');
    // The snapshot (desktop apps, agents, stored pages) reads the same words the same way.
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const texts = (q: string) => query(snap, q).map((m) => snap.node(m.ref).text.trim());
    assert.deepEqual(texts('every "Open" Button in the 2nd Group').length, 3);
    assert.equal(query(snap, 'every "Open" Button in the Parent of the 1st Group').length, 5);
    assert.ok(texts('the "Returns" Section')[0].includes('Return 2'));
    assert.deepEqual(texts('every Button between the "Totals" Heading and the "Notes" Heading'), [
      'Sum',
      'Average',
    ]);
    const item = snap.node(query(snap, 'the Item of the 3rd "Open" Button')[0].ref);
    assert.equal(item.el.getAttribute('class'), 'wrap');
    assert.equal(snap.node(query(snap, 'the Parent of the "Orders" Section')[0].ref).tag, 'main');
    // Which Item, or how many, is said of the thing that holds them.
    await page.setContent(
      '<ul aria-label="Fruit"><li>Apples</li><li>Pears</li><li>Kiwis</li></ul><output id="out"></output><script>onclick = (e) => { out.textContent += e.target.textContent + " " }</script>',
    );
    for (const [line, pressed] of [
      ['click the 1st Item of the "Fruit" List', 'Apples '],
      ['click the last Item of the "Fruit" List', 'Kiwis '],
      ['click the 2nd from last Item of the "Fruit" List', 'Pears '],
      ['click Item #3 of the "Fruit" List', 'Kiwis '],
      ['click an Item of the "Fruit" List', 'Apples '],
      ['click 2 Items of the "Fruit" List', 'Apples Pears '],
      ['click every Item of the "Fruit" List', 'Apples Pears Kiwis '],
      ['for every Item of the "Fruit" List: click it', 'Apples Pears Kiwis '],
      ['click the Item of the "Pears" Text', 'Pears '],
    ] as const) {
      await page.locator('#out').evaluate((e) => void (e.textContent = ''));
      await run(line);
      assert.equal(await out(), pressed, line);
    }
    await run('ensure the 2nd Item of the "Fruit" List is "Pears"');
    await run('ensure exactly 3 Items of the "Fruit" List are visible');
    await run('ensure the Items of the "Fruit" List do not contain "Apples Pears"');
    const fruit = new Snapshot(await new BrowserDriver(page).snapshot());
    assert.equal(fruit.node(query(fruit, 'the 2nd Item of the "Fruit" List')[0].ref).text, 'Pears');
  } finally {
    await browser.close();
  }
});

test('a place counted from the end is found, whatever counts it', async () => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  try {
    const page = await browser.newPage();
    const host = driverHost(new BrowserDriver(page, { timeout: 1000 }), process.cwd());
    await page.setContent(
      `<table><tr><td>A</td></tr><tr><td>B</td></tr><tr><td>C</td></tr></table>
       <ul aria-label="Fruit"><li>Apples <b>new</b></li><li>Pears <b>new</b> <b>dear</b></li></ul>${PAGE}`,
    );
    for (const run of [
      (s: string) => runSentence(page, s, { timeout: 600 }),
      (s: string) => runOnDriver(host, s, { timeout: 600 }),
    ]) {
      for (const line of [
        'ensure the 2nd from last Row contains "B"',
        'ensure Row #3 from last contains "A"',
        'ensure the last Row contains "C"',
        'ensure the 4th from last Row does not exist',
        'ensure the 2nd from last Item in the "Fruit" List contains "Apples"',
        // Counted in each that holds them: one item has three, the words right in it one of them.
        'ensure the Item with the 3rd from last Text is "Pears new dear"',
        'ensure the 1st "Open" Button in the 2nd from last Group is visible',
      ])
        await run(line);
      for (const line of [
        'ensure the 2nd from last Row does not exist',
        'ensure no 2nd from last Row contains "B"',
      ])
        await assert.rejects(run(line), /it shows "B"|it holds for 1 of 1/, line);
      await run('click the 1st "Open" Button in the 2nd from last Group');
      assert.equal(await page.locator('#out').textContent(), 'Open Order 3');
    }
  } finally {
    await browser.close();
  }
});
