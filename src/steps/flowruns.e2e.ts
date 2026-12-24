// Running a flow: what its run line passes it, the key it has, isolation, and what is told of it. In a
// browser, and with a thing of a desktop app handed over.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { readLog } from '../records/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { data, flow, inBackground, pb, profile, resolve, step, test, waitFor } from 'playblocks';

const HTML = \`<title>Shop</title><p id="total">$12.50</p><table>\${['Ada', 'Bo']
  .map((x) => \`<tr><td>\${x}</td><td><button onclick="this.textContent = 'Edited'">Edit</button></td></tr>\`)
  .join('')}</table><label>Password <input type="password"></label>\`;
const is = (ref, want) => expect(resolve('{{' + ref + '}}'), ref).toEqual(want);
/** What a line fails with, its cause too. */
const fails = (line, opts = {}) =>
  pb(line, { timeout: 500, ...opts }).then(() => 'it passed', (e) =>
    (e.message + ' ' + (e.possibleCause ?? '')).replaceAll('\\n', ' '));

flow('Checkout', { inputs: { size: { kind: 'text', default: 'Small' }, count: { kind: 'number', default: 1 } } }, async ({ size, count }) => {
  await pb('save "{{size}} x {{count}}" as "order"');
  await pb('run "Pay" as "pay"');
  return [size, count];
});
flow('Pay', async () => pb('save "paid {{order}}" as "id"'));
flow('Edit', { inputs: { buyer: { kind: 'Row' } } }, async () => {
  await pb('click the "Edit" Button in {{buyer}}');
  return pb('return "{{buyer.type}}: {{buyer.text}}"');
});
flow('Take', { inputs: { what: { kind: 'data' }, note: { kind: 'text', default: 'none' } } }, async ({ what }) => {
  await pb('log "{{note}}"');
  return typeof what === 'object' ? resolve('{{what.type}}') : what;
});
flow('Bill', { inputs: { price: { kind: 'money', default: null } } }, async () => resolve('{{price.amount}}'));
flow('See', async () => ({ test: data.has('mine'), run: data.has('ofRun'), group: data.has('near') }));
const logIn = flow('Log in', { inputs: { user: { kind: 'text' }, password: { kind: 'text' } } }, async () => {
  await pb('enter "{{password}}" into the "Password" Textbox');
});
flow('Order', {
  inputs: {
    count: { kind: 'number', default: '{{many}}' },
    buyer: { kind: 'Row', default: '{{row}}' },
    note: { kind: 'text', default: null },
    line: { kind: 'text', default: '{{count}} for {{buyer.text}}' },
  },
  sets: { usual: {}, few: { count: '{{some}}', note: '{{nobody}}' } },
}, async () => pb('return "{{line}}, {{note}}"'));
flow('Slow', async () => {
  await new Promise((r) => setTimeout(r, 300));
  await pb('save "slow" as "came"');
  return 'done';
});

test('a key keeps the values of a run apart, with those of the runs inside it', async () => {
  await pb('run "Checkout" passing "size" set to "Large" and "count" set to "2" number as "first"');
  await pb('run "Checkout" passing "size" set to "Medium" as "second"');
  is('first.order', 'Large x 2');
  is('first.pay.id', 'paid Large x 2');
  is('second.pay.id', 'paid Medium x 1');
  is('first', ['Large', 2]);
  is('order', null);
  await pb('run "Checkout" as "first"');
  is('$all(first.order)', ['Large x 2', 'Small x 1']);
  is('first.$runs', 2);
  // Without one they are the test's, and a question about the run is asked by its name.
  await pb('run "Checkout", then ensure "{{order}}" is "Small x 1"');
  is('pay.id', 'paid Small x 1');
  await pb('ensure the "Checkout" Step is passed');
  await pb('ensure the "first" Step is passed');
  expect(await fails('enter "{{Checkout.order}}" into the "Password" Textbox', { profile: { unresolved: 'error' } })).toMatch(
    /"Checkout" ran with no key, so what it saves is read as any other value \\({{order}}\\): run "Checkout" as "checkout"/,
  );
});

test('a line that runs something takes its key in its words', async () => {
  for (const line of ['run "Checkout"', 'if "1" is "1" then run "Pay"', 'call the "x" Service'])
    expect(await fails(line, { name: 'k' }), line).toMatch(/takes its key in its words.*as "k"/);
  await pb('save "1" as "taken"');
  expect(await fails('run "Pay" as "taken"')).toMatch(/"taken" is a value saved in/);
  await pb('run "Pay" as "p"');
  expect(await fails('save "2" as "p"')).toMatch(/"p" is the name of a step/);
});

test('what is passed: by name, a whole map, a value of the page, each as the kind the flow says', async ({ page }) => {
  await page.setContent(HTML);
  const took = (what) => pb('run "Take" passing "what" set to ' + what);
  expect(await took('"Large"')).toBe('Large');
  expect(await took('"5" number')).toBe(5);
  expect([await took('5'), await took('007'), await took('1 plus 2')]).toEqual([5, '007', 3]);
  expect(await pb('get "3 of 4", then run "Take" passing "what" set to (the first number in it)')).toBe(3);
  expect(await took('the "Ada Edit" Row')).toBe('Row');
  expect(await took('every Row')).toHaveLength(2);
  await pb('save {{({"what": 1, "nite": 2, "colour": 3})}} as "map"');
  expect(await pb('run "Take" passing "{{map}}"')).toBe(1);
  expect(await pb('run "Take" passing "{{map}}" passing "what" set to "over"')).toBe('over');
  expect(await fails('run "Take" passing "{{map}}" passing "{{map}}"')).toMatch(/one whole map/);
  expect(await fails('run "Take" passing "what" set to 1 and "what" set to 2')).toMatch(/"what" is set twice/);
  expect(await fails('run "Take" passing "waht" set to 1')).toMatch(/takes no input "waht".*may be misspelt/);
  expect(await fails('run "Take"')).toMatch(/needs its input "what" \\(data\\)/);
  // What names nothing says so, whatever it is passed.
  expect(await fails('run "Tkae" passing "what" set to 1')).toMatch(/nothing to run called "Tkae"/);
  // An input that may be left out is nothing then, also by a name that nothing has, and a bare number is a value of the kind.
  expect(await pb('run "Bill" passing "price" set to "{{ordr.price}}"')).toBe(null);
  expect([await pb('run "Bill"'), await pb('run "Bill" passing "price" set to 5')]).toEqual([null, 5]);
  expect(await fails('run "Take" passing "what" set to "{{nobody}}"')).toMatch(/the what of "Take" is .*this is nothing/);
  expect(await fails('run "Checkout" passing "count" set to "many"')).toMatch(/the count of "Checkout" is a number, and this is "many"/);
  is('order', null);
});

test('a row passed is the row: the flow finds it again, kept before or found by the line', async ({ page }) => {
  await page.setContent(HTML);
  expect(await pb('run "Edit" passing "buyer" set to the "Bo Edit" Row')).toBe('Row: Bo Edit');
  await expect(page.locator('button').nth(1)).toHaveText('Edited');
  await pb('save the 1st Row as "row"');
  expect(await pb('run "Edit" passing "buyer" set to "{{row}}"')).toBe('Row: Ada Edit');
  await expect(page.locator('button').first()).toHaveText('Edited');
  // A slot says what it is to be: the row kept, one of that name, and nothing else.
  await page.setContent(HTML);
  expect(await pb(\`run "Edit" passing "buyer" set to 'Row: {{row}}'\`)).toBe('Row: Ada Edit');
  await pb('save "Bo Edit" as "word", then save the Table as "table"');
  expect(await pb(\`run "Edit" passing "buyer" set to 'Row: {{word}}'\`)).toBe('Row: Bo Edit');
  expect(await fails(\`run "Edit" passing "buyer" set to 'Row: {{table}}'\`)).toMatch(/takes a Row, and {{table}} holds a Table/);
  await page.setContent(HTML);
  await pb('save the 2nd Row as "buyer"');
  await pb('run "Edit" passing {{({"buyer": buyer})}}');
  await expect(page.locator('button').nth(1)).toHaveText('Edited');
  expect(await fails('run "Edit" passing "buyer" set to the 1st Button')).toMatch(/the buyer of "Edit" is a Row, and this is the 1st Button/);
  expect(await fails('run "Edit" passing "buyer" set to the "Cy" Row')).toMatch(/no Row is called "Cy"/);
  expect(await fails('run "Edit" passing "buyer" set to "Bo"')).toMatch(
    /the buyer of "Edit" is a Row, and this is the text "Bo".*the "Bo" Row/,
  );
  // In a place the line led to, the flow looks there too.
  await page.setContent(HTML);
  await pb('in the Table, run "Edit" passing "buyer" set to the "Ada Edit" Row');
  await expect(page.locator('button').first()).toHaveText('Edited');
  // Where the flow asks for a value, a thing is what it holds.
  await pb('run "Checkout" passing "size" set to the "Ada Edited" Row as "text"');
  is('text', ['Ada Edited', 1]);
});

test('a default and a value of a set that name a reference', async ({ page }) => {
  await page.setContent(HTML);
  await pb('save "3" as "many", then save "2" as "some", then save the 1st Row as "row"');
  expect(await pb('run "Order"')).toBe('3 for Ada Edit, ');
  expect(await pb('run "Order" using the "few" Profile')).toBe('2 for Ada Edit, ');
  expect(await pb('run "Order" passing "count" set to 7 and "buyer" set to the 2nd Row')).toBe('7 for Bo Edit, ');
  expect(await fails('run "Order" in isolation')).toMatch(/the count of "Order" is a number, and this is nothing/);
  // As where the line passes it: a number is no text.
  await pb('save 5 as "five"');
  expect(await fails('run "Order" passing "line" set to "{{five}}"')).toMatch(/the line of "Order" is a text, and this is the number 5/);
});

test('a row of an app, passed', async () => {
  await pb('open the "Orders" App');
  expect(await pb('run "Take" passing "what" set to the 2nd Row')).toBe('Row');
  await pb('open a new Browser');
  expect(await pb('in the "Orders" App, run "Take" passing "what" set to the 1st Row')).toBe('Row');
});

test('isolation: on the line, on a block, pinned', async () => {
  await pb('save "1" as "mine"');
  await pb('save "1" to the run as "ofRun"');
  const seen = (words = '') => pb('run "See"' + words);
  await step('a group', async () => {
    await pb('save "1" to the parent as "near"');
    expect(await seen()).toEqual({ test: true, run: true, group: false });
    expect(await seen(' in isolation')).toEqual({ test: false, run: true, group: false });
    expect(await seen(' passing the current context')).toEqual({ test: true, run: true, group: true });
    profile({ isolated: true });
    expect(await seen()).toEqual({ test: false, run: true, group: false });
    await pb('run "Checkout"');
    is('order', null);
    await pb('run "Checkout" as "kept"');
    is('kept.order', 'Small x 1');
  });
  await step('pinned', async () => {
    profile({ pin: ['isolated'] });
    expect(await seen(' in isolation')).toEqual({ test: true, run: true, group: false });
  });
  await pb('ensure the "Pay" Step does not exist');
});

test('in the background: told of by its key, else by the name of what runs', async () => {
  await pb('run "Slow" in the background as "one"');
  await pb('run "Slow" in the background');
  is('one.$status', 'running');
  expect(await fails('run "Slow" in the background')).toMatch(/"Slow" is already running in the background[^]*as "second"/);
  await pb('wait for the "one" Step, then wait for the "Slow" Step');
  is('one', 'done');
  is('one.came', 'slow');
  is('came', 'slow');
  inBackground('code', async () => 5);
  expect(await waitFor('code')).toBe(5);
  is('code.$RETURN', 5);
});

test('a secret passed', async ({ page }) => {
  await page.setContent(HTML);
  await pb('run "Log in" passing "user" set to "ada" and "password" set to "' + ['hunt', 'er2'].join('') + '"');
  await logIn({ user: 'ada', password: ['hunt', 'er3'].join('') });
});
`;

/** Two workers: the first runs the flow and keeps what its key holds, the other has it back. */
const KEPT = (n: number) => `import { expect } from '@playwright/test';
import { flow, pb, resolve, test } from 'playblocks';
flow('Log on', async () => pb('save "T-1" as "token", then save "T-2" as "token"'));
test('kept for the run ${n}', async () => {
  await pb('run "Log on" as "session"', { reuse: 'run' });
  expect(resolve('{{$all(session.token)}}')).toEqual(['T-1', 'T-2']);
  expect(resolve('{{session.$status}}')).toBe('passed');
  expect(resolve('{{session.$runs}}')).toBe(1);
  expect(resolve('{{token}}')).toBeNull();
  await new Promise((r) => setTimeout(r, 1500));
});
`;

test('a flow, run: its inputs, its key, isolation, and what is told of it', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2 });\n",
    'flowruns.spec.ts': SPEC,
    'kept1.spec.ts': KEPT(1),
    'kept2.spec.ts': KEPT(2),
  });
  // The app is a recorded window (a tree of UI Automation), so this runs on every machine.
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window });
  assert.deepEqual([s.passed, s.failed, s.flaky], [11, 0, 0], JSON.stringify(s.failures, null, 1));
  const results = join(dir, 'playblocks-results');
  const files = readdirSync(results, { recursive: true, encoding: 'utf8' });
  const rows = files
    .filter((f) => f.endsWith('log.jsonl'))
    .flatMap((f) => readLog(join(results, dirname(f))));
  // A map that is passed whole may hold more than the flow takes: said, and louder where a name looks misspelt.
  const said = (text: string) => rows.find((e) => e.k === 'log' && String(e.msg).includes(text))?.lvl;
  assert.equal(said('"Take" takes no input "colour" of the map it is passed'), 'debug');
  assert.equal(said('"Take" takes no input "nite" of the map it is passed (did you mean "note"'), 'warn');
  assert.equal(said('the price of "Bill" is nothing: {{ordr.price}} found nothing'), 'warn');
  assert.equal(said('the note of "Order" is nothing: {{nobody}} found nothing'), 'warn');
  assert.equal(said('"See" runs without isolation: the setting "isolated" is pinned around it'), 'warn');
  // What the line, the input and the field were given is in no file.
  const all = files
    .filter((f) => /\.(jsonl?|md)$/.test(f))
    .map((f) => readFileSync(join(results, f), 'utf8'));
  assert.ok(all.length > 9 && !all.some((x) => /hunter[23]/.test(x)));
});

test('a flow file that does not load takes no other along, whichever line asks first', async (t) => {
  const named = (name: string, options = '') =>
    `import { flow } from 'playblocks';\nflow('${name}', ${options}async () => '${name}');\n`;
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'flows/AA.ts': named('Bad', "{ inputs: { 'a.b': { kind: 'text' } } }, "),
    'flows/B.ts': named('Flow B'),
    'flows/C.ts': named('Flow C'),
    'tests/loads.spec.ts': `import { expect } from '@playwright/test';
import { pb, test } from 'playblocks';
const why = (line) => pb(line).then(() => 'it passed', (e) => e.message.replaceAll('\\n', ' '));
test('three at once, as the first of a worker', async () => {
  const ran = await Promise.all(['C', 'B', 'C'].map((x) => pb('run "Flow ' + x + '"')));
  expect(ran).toEqual(['Flow C', 'Flow B', 'Flow C']);
});
test('the one in it, and one that is nowhere', async () => {
  const no = 'flows/AA.ts, which defines "Bad", does not load: flow "Bad": "a.b" is no name of an input';
  expect(await why('run "Bad"')).toBe('nothing to run called "Bad" Possible cause: this may be because ' + no);
  expect(await why('run flow "Bad"')).toBe('no flow called "Bad" Possible cause: this may be because ' + no);
  expect(await why('run "Nowhere"')).toMatch(/^nothing to run called "Nowhere" Possible cause: this may be because no flow .*; flows[/]AA.ts does not load: flow "Bad"/);
  expect(await pb('run "Flow B"')).toBe('Flow B');
});
`,
  });
  const s = await runTests(dir, {}, { ...process.env });
  assert.deepEqual([s.passed, s.failed], [2, 0], JSON.stringify(s.failures, null, 1));
  const results = join(dir, 'playblocks-results');
  const rows = readdirSync(results, { recursive: true, encoding: 'utf8' })
    .filter((f) => f.endsWith('log.jsonl'))
    .flatMap((f) => readLog(join(results, dirname(f))));
  const warned = rows.filter((e) => e.k === 'log' && String(e.msg).startsWith('flows/AA.ts does not load: '));
  assert.deepEqual(
    warned.map((e) => e.lvl),
    ['warn'],
    'said once, by the test that loads them',
  );
});
