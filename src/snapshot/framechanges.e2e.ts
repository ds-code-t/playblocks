// What a frame kept as changes costs, measured on a page of about 5,600 elements read from outside:
// the five actions of the capture report's table (a tick, three letters typed, a submit that shows a
// toast, a hover that opens a menu, a scroll of 400 pixels), each against the frame before it, and a
// row added at the top. Each of the five is kept as changes, a small share of the whole frame; the
// numbers are printed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chromium } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import '../steps/index.ts';
import { changedRefs } from './changes.ts';
import { type FrameBase, frameOf, packFrame } from './frames.ts';

const ROWS = 400;
const PAGE = `<!doctype html><style>
  .menu ul { display: none } .menu:hover ul { display: block }
  #toast { position: fixed; top: 8px; right: 8px }
</style>
<nav class="menu"><button>Account</button><ul><li><a href="#p">Profile</a></li><li><a href="#s">Settings</a></li></ul></nav>
<form onsubmit="event.preventDefault(); const t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); t.textContent = 'Saved'; document.body.append(t);">
  <label>Note <input id="note"></label><button>Save</button>
</form>
<table><tbody id="rows"></tbody></table>
<script>
  const body = document.getElementById('rows');
  for (let i = 0; i < ${ROWS}; i++) {
    const tr = document.createElement('tr');
    tr.innerHTML = '<td><input type="checkbox" aria-label="Pick ' + i + '"></td><td><a href="#o' + i + '">Order ' + i + '</a></td><td><span>Open</span> <b>' + (i * 7) + '</b></td><td><button>Edit</button> <button>Delete</button></td><td><i>note</i> <em>' + i + '</em></td>';
    body.append(tr);
  }
</script>`;

test("a frame kept as changes: bytes per step for the capture report's five actions", async (t) => {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.setContent(PAGE);
  const d = new BrowserDriver(page);
  const read = async () => frameOf(await d.snapshot());
  let frame = await read();
  const nodes = (frame.html.match(/ data-pb-id="/g) ?? []).length;
  assert.ok(nodes > 5000, `about 5,600 elements: ${nodes}`);
  let base: FrameBase = { ...packFrame(frame), frame };
  const whole = packFrame(frame).bytes.length;
  const rows: string[] = [`page: ${nodes} elements, whole frame ${whole} bytes zipped`];
  const step = async (name: string, act: () => Promise<unknown>) => {
    await act();
    await page.waitForTimeout(50);
    const next = await read();
    const r = changedRefs(base.frame, next);
    const packed = packFrame(next, base);
    rows.push(
      `${name}: ${packed.whole ? 'whole' : 'changes'} ${packed.bytes.length} bytes zipped; elements added ${r?.added.length}, changed ${r?.changed.length}, moved ${r?.moved.length}, gone ${r?.gone.length}`,
    );
    base = { id: packed.id, frame: next, depth: packed.depth };
    frame = next;
    return packed;
  };
  const five = [
    await step('tick a checkbox', () => page.getByLabel('Pick 3', { exact: true }).check()),
    await step('type three letters', () => page.locator('#note').pressSequentially('abc')),
    await step('submit, a toast shows', () =>
      page.getByRole('button', { name: 'Save', exact: true }).click(),
    ),
    await step('hover opens a menu', () => page.getByRole('button', { name: 'Account' }).hover()),
    await step('scroll 400 pixels', () => page.mouse.wheel(0, 400)),
  ];
  await step('a row added at the top', () =>
    page.evaluate(() => {
      // A row like the others, so the table's columns keep their widths.
      const rows = document.getElementById('rows') as HTMLElement;
      rows.prepend(rows.firstElementChild?.cloneNode(true) as Node);
    }),
  );
  for (const r of rows) console.log(`# ${r}`);
  for (const p of five) {
    assert.equal(p.whole, false, 'kept as changes');
    assert.ok(p.bytes.length < whole / 10, `a small share of the whole frame: ${p.bytes.length} of ${whole}`);
  }
});
