// What the reply of a call on a session carries of the page: the glance after input, none where it is
// off, the page's answer that comes a moment later, and the page at a failure.
import assert from 'node:assert/strict';
import { type TestContext, test } from 'node:test';
import { tempDir } from '../../scripts/testkit.ts';
import type { Driver, Gesture } from '../driver/index.ts';
import { invoke, Registry, SURFACES, type Surface } from '../registry/index.ts';
import type { SettingsPatch } from '../settings/index.ts';
import type { SnapshotFile } from '../snapshot/index.ts';
import { ops, SessionManager } from './index.ts';
import { giveSettings } from './sessions.ts';
import { attachAttention } from './attention.ts';

const page = (button: string, message = ''): SnapshotFile => ({
  v: 1,
  kind: 'browser',
  viewport: { width: 800, height: 600 },
  html: `<html data-pb-id="n1" data-pb-box="0,0,800,600"><body data-pb-id="n2" data-pb-box="0,0,800,600">
    <button data-pb-id="n7" data-pb-box="10,10,80,30">${button}</button>
    <p data-pb-id="n8" data-pb-box="10,60,300,20">${message}</p></body></html>`,
  meta: { url: 'http://shop.test/checkout', title: 'Checkout' },
});

/** A session on a page that shows `after`, `wait` ms after a click. */
function session(t: TestContext, after: SnapshotFile, wait = 0) {
  const cwd = tempDir(t, 'pb-stepreply-');
  const first = page('Pay');
  let clicked = Infinity;
  const driver = {
    kind: 'browser',
    snapshot: async () => (Date.now() - clicked >= wait ? after : first),
    act: async (_ref: string, g: Gesture) => {
      clicked = Math.min(clicked, Date.now());
      if ('text' in g) g.noted?.('the page emptied the field');
    },
    close: async () => {},
  } as unknown as Driver;
  const sessions = new SessionManager(cwd);
  const s = sessions.adopt(driver);
  const reg = new Registry().add(...ops);
  const call = async (op: string, input: Record<string, unknown>, surface: Surface = SURFACES.mcp) => {
    const env = await invoke(reg, op, input, { surface, cwd, services: { sessions } });
    attachAttention(env, { sessions }, { cwd }, input);
    return env;
  };
  return { call, s };
}
const CLICK = { sentence: 'click the "Pay" Button', timeout: 1000 };
const DECLINED = '! new n8 text "Card declined" (error) since last step';

test('a step and an act end with the page at a glance; the page may answer a moment later', async (t) => {
  const { call } = session(t, page('Pay', 'Card declined'), 150);
  const step = await call('step', CLICK);
  assert.deepEqual((step.items?.[0] as { done?: string[] } | undefined)?.done, ['click']);
  assert.deepEqual(step.items?.slice(1), [
    'page: Checkout, step 1, acted on n7 [10,10,80,30]',
    DECLINED,
    'n7 button "Pay"',
  ]);
  const act = await call('act', { action: 'click', target: 'n7' });
  assert.equal((act.items?.[0] as { ref?: string } | undefined)?.ref, 'n7');
  const typed = await call('act', { action: 'type', target: 'n7', text: 'hello' });
  assert.deepEqual((typed.items?.[0] as { noted?: string[] } | undefined)?.noted, [
    'the page emptied the field',
  ]);
  assert.equal(act.items?.length, 2);
  assert.match(String(act.items?.[1]), /^page: Checkout, acted on n7 \[10,10,80,30\]/);
});

test('the setting glance turns it off for a call or a session, and the Workbench page has none', async (t) => {
  const items = async (input: object, o: { surface?: Surface; profile?: SettingsPatch } = {}) => {
    const { call, s } = session(t, page('Pay', 'Card declined'));
    if (o.profile) giveSettings(s, o.profile);
    return (await call('step', { ...CLICK, ...input }, o.surface)).items?.length;
  };
  assert.equal(await items({}), 4);
  assert.equal(await items({ profile: { glance: 'off' } }), 1);
  assert.equal(await items({}, { profile: { glance: 'off' } }), 1);
  assert.equal(await items({ profile: { glance: { lines: 20 } } }, { profile: { glance: 'off' } }), 4);
  assert.equal(await items({}, { surface: SURFACES.gui }), 1);
});

test('a check says nothing of a page that stays as it was, and a step that fails says what it saw', async (t) => {
  const { call } = session(t, page('Pay', 'Card declined'), 150);
  assert.equal(
    (await call('step', { sentence: 'ensure the "Pay" Button is visible', timeout: 500 })).items?.length,
    1,
  );
  const failed = await call('step', {
    sentence: 'click the "Pay" Button, then ensure the "Order placed" Text is visible',
    timeout: 600,
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.err?.code, 'E_ASSERT');
  assert.deepEqual(failed.err?.glance?.slice(0, 2), [
    'page: Checkout, step 2, acted on n7 [10,10,80,30]',
    DECLINED,
  ]);
  // Told once: the next glance tells what is new after it.
  const now = await call('glance', {});
  assert.deepEqual(now.items, ['page: Checkout', 'n7 button "Pay"']);
});

test('a reply with a glance tells the rows of the event stream in it, and carries no pointers beside it', async (t) => {
  const { call, s } = session(t, page('Pay', 'Card declined'));
  const boom = { seq: 1, at: '', kind: 'error', text: 'boom' };
  const rows = [boom];
  s.watch = { rows, ownInputStart() {}, ownInputEnd() {} } as never;
  const step = await call('step', CLICK);
  assert.ok(
    step.items?.includes('! new watch:1 the page threw: boom (error) since last step'),
    JSON.stringify(step),
  );
  assert.equal(step.attention, undefined);
  rows.push({ ...boom, seq: 2, text: 'again' });
  const list = await call('session.list', {});
  assert.deepEqual(list.attention, [{ ptr: 'watch:2', reason: 'the page threw' }]);
});
