// group, parent and grandparent groups, Section by label, item, and context inside the element's own
// words (Dan, 2026-12-05 23:45 to 2026-12-06 00:12, locked).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { query, Snapshot } from '../snapshot/index.ts';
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
    await run('click the 1st "Open" Button in the 2nd group');
    assert.equal(await out(), 'Open Order 3');
    await run('click the last "Open" Button in the last group');
    assert.equal(await out(), 'Open Return 2');
    // A parent group takes in a second group: Orders' two card lists; the grandparent, everything.
    await run('click the last "Open" Button in the 1st parent group');
    assert.equal(await out(), 'Open Order 5');
    await assert.rejects(() => run('click the 1st group'), /never found by itself/);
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
    await run('ensure the parent "Orders" Section contains "Return 2"');
    await run('ensure the "Orders" Section does not contain "Return 2"');
    // between: after one element and before another.
    await run('click the 1st Button between the "Totals" Heading and the "Notes" Heading');
    assert.equal(await out(), 'Sum');
    await run(
      'ensure the last Button between the "Totals" Heading and the "Notes" Heading has text "Average"',
    );
    // The item of a match: its highest wrapper holding only that match.
    await run('ensure the item of the 3rd "Open" Button has the class attribute "wrap"');
    await run('ensure the item of the 3rd "Open" Button contains "Order 3"');
    await run('ensure the item of the 3rd "Open" Button does not contain "Order 4"');
    // The snapshot (desktop apps, agents, stored pages) reads the same words the same way.
    const snap = new Snapshot(await new BrowserDriver(page).snapshot());
    const texts = (q: string) => query(snap, q).map((m) => snap.node(m.ref).text.trim());
    assert.deepEqual(texts('every "Open" Button in the 2nd group').length, 3);
    assert.equal(query(snap, 'every "Open" Button in the 1st parent group').length, 5);
    assert.ok(texts('the "Returns" Section')[0].includes('Return 2'));
    assert.deepEqual(texts('every Button between the "Totals" Heading and the "Notes" Heading'), [
      'Sum',
      'Average',
    ]);
    const item = snap.node(query(snap, 'the item of the 3rd "Open" Button')[0].ref);
    assert.equal(item.el.getAttribute('class'), 'wrap');
    assert.equal(snap.node(query(snap, 'the parent "Orders" Section')[0].ref).tag, 'main');
  } finally {
    await browser.close();
  }
});
