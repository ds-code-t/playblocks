// What no pointer gets to (not drawn, cut away, of no size, off the page), given something in full mode: a
// press is an event of its own on that very thing, whatever is drawn where it stands, and a key or a text goes
// there where it takes the focus and nowhere else. One way in a test, on a live session and for an agent's act.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { chromium, type Page } from '@playwright/test';
import { detectBrowsers } from '../config/index.ts';
import { runInScope, Scope } from '../data/index.ts';
import { BrowserDriver } from '../driver-browser/index.ts';
import { invoke, Registry, SURFACES } from '../registry/index.ts';
import { runSentence } from '../steps/index.ts';
import { ops, SessionManager } from './index.ts';
import { tempDir } from '../../scripts/testkit.ts';

const SHAPES = {
  none: 'display:none',
  unseen: 'visibility:hidden',
  cut: 'position:absolute;clip-path:inset(50%)',
  reader: 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)',
  small: 'transform:scale(0)',
  off: 'position:absolute;left:-900px',
  // A pointer gets to this one where it stands, and to the next one, as see-through, it does not.
  clear: 'opacity:0',
  away: 'position:absolute;left:-900px;opacity:0',
};
/** Those that are not drawn at all, and so never take the focus. */
const UNDRAWN = ['none', 'unseen'];
const says = (on: string, what: string) => `${on}="got.push('${what}')"`;
const shape = ([k, style]: [string, string]) =>
  `<button style="${style}" ${says('onclick', `press ${k}`)} ${says('oncontextmenu', `right ${k}`)} ${says('ondblclick', `double ${k}`)} onkeydown="got.push('key ${k} ' + event.key)">B ${k}</button>
<input type="checkbox" title="C ${k}" aria-label="C ${k}" style="${style}" ${says('onchange', `tick ${k}`)}>
<input title="T ${k}" aria-label="T ${k}" style="${style}" oninput="got.push('typed ${k} ' + this.value)">
<button disabled style="${style}" ${says('onclick', 'off')}>D ${k}</button>`;
// A form whose field has the focus, and a button drawn where the words in a box of no size stand.
const PAGE = `<script>window.got = []</script>
<form onsubmit="got.push('sent'); return false"><label>Name <input autofocus oninput="got.push('name')"></label></form>
${Object.entries(SHAPES).map(shape).join('\n')}
<ul><li draggable="true" style="display:none">Milk</li><li draggable="true">Eggs</li></ul>
<div style="position:relative;height:60px"><div style="width:0;height:0;overflow:hidden"><p ${says('onclick', 'words')}>Order 42</p></div>
<button style="position:absolute;left:0;top:0;width:300px;height:60px" ${says('onclick', 'other')}>Other</button></div>`;

async function both(t: TestContext) {
  const ch = detectBrowsers()[0];
  const browser = await chromium.launch({
    channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined,
  });
  t.after(() => browser.close());
  const page: Page = await browser.newPage();
  const cwd = tempDir(t, 'pb-unreached-');
  const sessions = new SessionManager(cwd);
  sessions.adopt(new BrowserDriver(page), { page });
  const reg = new Registry().add(...ops);
  const call = async (op: string, input: Record<string, unknown>) => {
    const how = { surface: SURFACES.mcp, cwd, services: { sessions }, mode: 'full' as const };
    const env = await invoke(reg, op, input, how);
    if (!env.ok) throw new Error(env.err?.msg);
  };
  const step = (sentence: string) => call('step', { sentence, timeout: 400 });
  const act = (action: string, target: string, more = {}) => call('act', { action, target, ...more });
  const inTest = (sentence: string) =>
    runInScope(new Scope('test', 'a test'), () =>
      runSentence(page, sentence, { timeout: 400, mode: 'full' }),
    );
  /** What the page got of a line, or why it failed; and what the page got then. */
  const gets = async (run: (sentence: string) => Promise<unknown>, line: string) => {
    await page.setContent(PAGE);
    await page.locator('form input').focus();
    const why = await run(line).then(
      () => undefined,
      (e: Error) => e.message.split('\n')[0],
    );
    return { why, got: (await page.evaluate('got.join(", ")')) as string };
  };
  return { ways: { 'in a test': inTest, 'on a session': step }, act, gets };
}

test('full mode presses what no pointer gets to itself, once, and gives a key or a text only where the focus goes', async (t) => {
  const { ways, act, gets } = await both(t);
  for (const [way, run] of Object.entries(ways)) {
    const passes = async (line: string, got: string) =>
      assert.deepEqual(await gets(run, line), { why: undefined, got }, `${way}: ${line}`);
    const fails = async (line: string, why: RegExp) => {
      const r = await gets(run, line);
      assert.match(r.why ?? 'it passed', why, `${way}: ${line}`);
      assert.equal(r.got, '', `${way}: ${line}`);
    };
    await passes('click the "Order 42" Text', 'words');
    for (const k of Object.keys(SHAPES)) {
      await passes(`click the "B ${k}" Button`, `press ${k}`);
      await passes(`click the "C ${k}" Checkbox`, `tick ${k}`);
      await fails(`click the "D ${k}" Button`, /is disabled/);
      if (UNDRAWN.includes(k)) {
        await fails(
          `press "a" on the "B ${k}" Button`,
          /cannot take the focus, so no key or text gets to it \((display none|visibility hidden)\)/,
        );
        await fails(`enter "x" into the "T ${k}" Textbox`, /cannot take the focus/);
      } else {
        await passes(`press "a" on the "B ${k}" Button`, `key ${k} a`);
        await passes(`enter "x" into the "T ${k}" Textbox`, `typed ${k} x`);
      }
    }
    await passes('double-click the "B none" Button', 'press none, press none, double none');
    await passes('right-click the "B off" Button', 'right off');
    await fails('hover over the "B cut" Button', /no pointer gets to it \(clipped to nothing\)/);
    // A drag says so before the button goes down, whichever of the two it is.
    await fails('drag the "Milk" Item to the "Name" Textbox', /no pointer gets to it \(display none\)/);
    await fails('drag the "Eggs" Item to the "B none" Button', /no pointer gets to it \(display none\)/);
  }
  for (const k of ['none', 'off', 'clear']) {
    const target = `the "B ${k}" Button`;
    const click = await gets(() => act('click', target), `act click ${k}`);
    assert.deepEqual(click, { why: undefined, got: `press ${k}` });
  }
  const off = await gets(() => act('click', 'the "D none" Button'), 'act on one switched off');
  assert.deepEqual(off, { why: 'it is disabled', got: '' });
  const key = await gets(() => act('press', 'the "B none" Button', { key: 'Enter' }), 'act press');
  assert.match(key.why ?? 'it passed', /cannot take the focus/);
  assert.equal(key.got, '');
});
