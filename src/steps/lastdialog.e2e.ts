// What the browser's own dialog said (an alert, answered at once) is what `the Dialog` says where the page
// shows none: in a check by every comparing word, with an adverb and without, of one and of how many, in a
// condition, and where its words are read; in a test and on a live session alike. Whether a dialog is there or
// shows is the page's alone, and one on the page comes first. It stands until the next phrase that does
// something: from then on it answers for no other dialog.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import { codeText, type Envelope } from '../registry/index.ts';

const PAGE = `<button onclick="alert('Order KEPT for Ada')">Keep</button>
  <button onclick="document.body.insertAdjacentHTML('beforeend', '<div role=dialog>Shown now</div>')">Show</button>
  <button onclick="setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<div role=dialog>Error 5: not saved</div>'), 300)">Save</button>
  <button onclick="alert('word '.repeat(150) + 'Zebra')">Tell all</button>
  <button onclick="if (!this.told) alert(this.told = 'Only 1 time')">Once</button><label>Name <input></label>`;

const SAID = [
  'the Dialog contains "Order"',
  'the Dialog is "Order KEPT for Ada"',
  'the Dialog starts with "Order"',
  'the Dialog ends with "Ada"',
  'the Dialog is /Order .*/',
  'the Dialog contains "Order" and "Ada"',
  'the Dialog is "x" or "Order KEPT for Ada"',
  'the Dialog contains "Order" and is not "x"',
  'the Dialog loosely contains "order"',
  'the Dialog precisely contains "Order"',
  'any Dialog contains "Order"',
  'every Dialog starts with "Order"',
  'exactly 1 Dialog contains "Order"',
  'a Dialog contains "Order"',
  'the 1st Dialog contains "Order"',
  'the last Dialog ends with "Ada"',
  'the Dialog text contains "KEPT"',
  'the Dialog text is "Order KEPT for Ada"',
];
const NOT_SAID = [
  'the Dialog does not contain "Order"',
  'the Dialog does not start with "Order"',
  'the Dialog ends with "Order"',
  'no Dialog contains "Order"',
  'no Dialog starts with "Order"',
  'no Dialog loosely contains "order"',
  'no Dialog text contains "KEPT"',
  'the 2nd Dialog contains "Order"',
];
const OF_THE_PAGE = ['no Dialog exists', 'the Dialog is not visible', 'no Dialog is visible'];
const NOT_ON_THE_PAGE = ['the Dialog contains "Order" and is visible', 'the Dialog text exists'];

/** Phrases after which what a dialog said still stands, and those after which it is over. */
const STANDS = [
  'save "x" as "y"',
  'wait for 10 milliseconds',
  'set the "waitTime" setting to 4000',
  'ensure the "Keep" Button is visible',
  'if the Dialog contains "Nobody", click the "Show" Button',
];
const OVER = ['hover over the "Tell all" Button', 'try click the "Nobody" Button', 'press "Tab"'];
const HEARD = 'the Dialog contains "Order"';

const SPEC = `import { expect } from '@playwright/test';
import { inBackground, pb, profile, test, waitFor } from 'playblocks';

const { PAGE, SAID, NOT_SAID, OF_THE_PAGE, NOT_ON_THE_PAGE, STANDS, OVER, HEARD } = ${JSON.stringify({
  PAGE,
  SAID,
  NOT_SAID,
  OF_THE_PAGE,
  NOT_ON_THE_PAGE,
  STANDS,
  OVER,
  HEARD,
})};
const holds = async (lines) => {
  const out = [];
  for (const line of lines)
    if (await pb('ensure ' + line, { timeout: 0 }).then(() => true, () => false)) out.push(line);
  return out;
};
const heard = async () => (await holds([HEARD])).length === 1;
test.beforeEach(async ({ page }) => page.setContent(PAGE));

test('what it said', async () => {
  expect(await holds(SAID), 'none was open yet').toEqual([]);
  await pb('click the "Keep" Button');
  expect(await holds([...SAID, ...NOT_SAID, ...OF_THE_PAGE, ...NOT_ON_THE_PAGE])).toEqual([...SAID, ...OF_THE_PAGE]);
  await pb('if a Dialog starts with "Order", save "yes" as "asked"');
  await pb('ensure "{{asked}}" is "yes"');
  await pb('save the Dialog text as "told"');
  await pb('ensure "{{told}}" is "Order KEPT for Ada"');
  await pb('ensure the Dialog text is not empty');
  await expect(pb('ensure no Dialog contains "Order"', { timeout: 0 })).rejects.toThrow('the last dialog said "Order KEPT for Ada"');
  await expect(pb('ensure the Alert contains "Order"', { timeout: 0 })).rejects.toThrow('which said "Order KEPT for Ada", is a Dialog');
  // One that is done several times is one phrase.
  await pb('click the "Once" Button 3 times, then ensure the number in the Dialog is 1');
  // Of a long one that was not to say it, where it does.
  await pb('click the "Tell all" Button');
  for (const line of ['no Dialog contains "Zebra"', 'the Dialog does not contain "Zebra"'])
    await expect(pb('ensure ' + line, { timeout: 0 })).rejects.toThrow(' letters) (it is there from letter 751 on)');
});

test('one on the page comes first', async () => {
  await pb('click the "Show" Button, then click the "Keep" Button');
  expect(await holds(SAID)).toEqual([]);
  await pb('ensure the Dialog starts with "Shown", and ensure no Dialog contains "Order"');
});

test('it stands until something else is done', async ({ page }) => {
  const after = async (lines) => {
    const out = [];
    for (const line of lines) {
      await pb('click the "Keep" Button');
      await pb(line, { timeout: 300 });
      if (await heard()) out.push(line);
    }
    return out;
  };
  const flows = ['run "Hears it"'];
  const does = ['run "Tabs on"', "'(tab by code)'", 'enter the Dialog text into the "Name" Textbox'];
  expect(await after([...STANDS, ...flows, ...OVER, ...does])).toEqual([...STANDS, ...flows]);
  await pb('ensure the "Name" Textbox is "Order KEPT for Ada"');
  // The steps of a project's own code hear it too, and it is over once they are.
  await pb('click the "Keep" Button');
  await pb("'(it is heard)'");
  await expect(pb('ensure ' + HEARD, { timeout: 0 })).rejects.toThrow('which said "Order KEPT for Ada", is over');
});

test('an old one answers for no Dialog that comes later', async () => {
  await pb('click the "Keep" Button');
  await pb('click the "Save" Button');
  await expect(pb('ensure the Dialog does not contain "Error"', { timeout: 2000 })).rejects.toThrow('it shows "Error 5: not saved"');
  await pb('ensure no Dialog contains "Order"');
});

test('what stands beside a line ends nothing for it', async () => {
  await pb('click the "Keep" Button');
  await inBackground('Beside', () => pb('hover over the "Show" Button'));
  await waitFor('Beside');
  expect(await heard(), 'a run in the background').toBe(true);
  await Promise.all([pb('press "Tab"'), 0]);
  expect(await heard(), 'a line at once').toBe(false);
  await pb('whenever a step starts, hover over the "Show" Button');
  await pb('click the "Keep" Button');
  expect(await heard(), 'a hook').toBe(true);
});

test('each browser has its own', async () => {
  await pb('click the "Keep" Button');
  await pb('open a new Browser as "Two"');
  await pb('navigate to "about:blank"');
  const there = ['the Dialog in the 1st Browser contains "Order"', 'the Dialog in the 1st Browser loosely contains "order"', 'the Dialog text in the 1st Browser contains "KEPT"'];
  expect(await holds([HEARD, 'the Dialog loosely contains "order"', 'no Dialog in the 1st Browser contains "Order"', ...there])).toEqual(there);
  await pb('click the "Once" Button in the 1st Browser');
  await pb('ensure 1 is the number in the Dialog in the 1st Browser');
  await pb('switch to the 1st Browser');
  await pb('ensure the Dialog is "Only 1 time"');
});

test('a word means there what the profile says it means for a Dialog', async () => {
  profile('Starts');
  await pb('click the "Keep" Button');
  const all = (word) => ['the Dialog contains', 'any Dialog contains', 'the Dialog tidily contains'].map((x) => x + ' "' + word + '"');
  expect(await holds([...all('Order'), ...all('KEPT')])).toEqual(all('Order'));
});
`;

const FLOWS = `import { flow, pb } from 'playblocks';

export const hearsIt = flow('Hears it', () => pb('ensure ${HEARD}', { timeout: 0 }));
export const tabsOn = flow('Tabs on', () => pb('press "Tab"'));
`;

test("a check of what a Dialog says is asked of the browser's own where the page shows none", async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'flows/told.ts': FLOWS,
    'tests/dialog.spec.ts': SPEC,
  });
  const meaning = { like: 'starts with', type: 'Dialog' };
  defineIn(dir, 'comparing word', 'contains', { above: true, meaning }, 'Starts');
  const steps = {
    'tab by code': `async (_none, { page }) => { await page.keyboard.press('Tab'); }`,
    'it is heard': `() => pb('ensure ${HEARD}', { timeout: 0 })`,
  };
  for (const [name, run] of Object.entries(steps)) defineIn(dir, 'custom step', name, { run: codeText(run) });
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 7 });
});

test('on a live session it is heard, and is over, as in a test', { timeout: 120_000 }, async (t) => {
  const cwd = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const server = createServer((_q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(PAGE);
  });
  await new Promise<void>((res) => server.listen(0, '127.0.0.1', res));
  t.after(() => server.close());
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
  });
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;
  const does = async (...argv: string[]) => {
    const r = await cli(...argv);
    assert.ok(r.ok, `${argv.join(' ')}: ${JSON.stringify(r.err)}`);
    return r.items?.[0] as { saved?: Record<string, string> };
  };
  const keep = () => does('step', 'click the "Keep" Button, then accept the Dialog');
  const holds = async (lines: string[]): Promise<string[]> => {
    const out: string[] = [];
    for (const line of lines) if ((await cli('step', `ensure ${line}`, '--timeout', '0')).ok) out.push(line);
    return out;
  };
  await does('session', 'start', url);
  assert.deepEqual(await holds(['no Dialog contains "Order"', HEARD]), ['no Dialog contains "Order"']);
  await keep();
  assert.deepEqual(await holds([...SAID, ...NOT_SAID, ...OF_THE_PAGE, ...NOT_ON_THE_PAGE]), [
    ...SAID,
    ...OF_THE_PAGE,
  ]);
  const { saved } = await does('step', 'save the Dialog text as "told"');
  assert.deepEqual(saved, { told: 'Order KEPT for Ada' });
  const stood: string[] = [];
  for (const line of [...STANDS, ...OVER]) {
    await keep();
    await does('step', line, '--timeout', '300');
    if ((await holds([HEARD])).length) stood.push(line);
  }
  assert.deepEqual(stood, STANDS);
  // What an agent does itself ends it as a phrase does, and one stopped at the dialog hears it once that is answered.
  await does('step', 'click the "Keep" Button');
  await does('dialog', 'accept');
  assert.deepEqual(await holds([HEARD]), [HEARD]);
  await does('act', 'press', 'page', '--key', 'Tab');
  assert.deepEqual(await holds([HEARD]), []);
  await keep();
  await does('open', url);
  assert.deepEqual(await holds([HEARD]), []);
});
