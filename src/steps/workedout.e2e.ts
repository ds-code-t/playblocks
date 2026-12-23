// What code works out without a line waiting for it (a user's values, a value of the project's own) is there
// wherever something reads it: in a phrase, in a condition, in what a loop goes through, among the words of the
// line, in the name of who acts, in the answer to a dialog, in a service's own file, in a lock and a repeat.
// The same lines read a plain value and one of code alike, one that a plain function hands on from an async one too.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { codeText } from '../registry/index.ts';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { cache, call, data, defineValue, lock, pb, registerAdapter, repeat, resolve, test } from 'playblocks';

const html = \`<title>Main</title><label>Name <input></label><output></output>
  <button onclick="document.querySelector('output').textContent += 'x'">Save</button>
  <button onclick="document.querySelector('output').textContent = prompt('Who?')">Ask</button>
  <table><tr><th>Item</th></tr><tr><td>Bread</td></tr><tr><td>Milk</td></tr></table>\`;
const open = (page: Page) => page.goto('data:text/html,' + encodeURIComponent(html));
const shown = (page: Page) => page.locator('output').textContent();

registerAdapter({ protocol: 'echo', effect: () => 'read', send: async (r) => ({ status: 200, body: r.body }) } as never);

const values = { name: 'Ada', email: 'ada@x.com', flag: true, off: false, role: 'admin', num: 2, wait: 20, orders: [{ id: 'o1' }, { id: 'o2' }], login: { token: 'tok' } };
const slow = async () => { await new Promise((r) => setTimeout(r, 5)); return values; };
defineValue('plain', () => values);
defineValue('co', slow);
defineValue('kept', cache.oncePerTest(slow));

// Made anew for each test, so the first line of each is the first that asks them: nothing of a plain function says that it waits.
test.beforeEach(() => {
  defineValue('handed', () => slow());
  defineValue('handedOnce', cache.oncePerTest(() => slow()));
});

/** What the lines below read of: a user by who acts, by name, and values of the project's own. */
const FROM = { Plain: '$USER', Coded: '$USER', 'a user by name': '$USERS.Coded', plain: 'plain', co: 'co', kept: 'kept', handed: 'handed', 'handed on, once': 'handedOnce' };
/** Each kind of line, in a test of its own, so nothing is worked out before it; what it leaves to look at. */
const LINES: Record<string, (v: string, page: Page) => Promise<unknown>> = {
  'a phrase': async (v) => { await pb(\`save "{{\${v}.email}}" as "x"\`); return data.get('x') === 'ada@x.com'; },
  'a value given in front of a line': async (v) => {
    await pb(\`given "who" is "{{\${v}.email}}"\`);
    await pb('if "{{who}}" is "ada@x.com" then save "{{who}}" as "x"');
    return data.get('x') === 'ada@x.com';
  },
  'a gesture': async (v, page) => {
    await pb(\`click the "Name" Textbox -> enter "{{\${v}.email}}"\`);
    return (await page.getByLabel('Name').inputValue()) === 'ada@x.com';
  },
  'a condition': async (v, page) => {
    await pb(\`if {{\${v}.flag}} then click the "Save" Button\`);
    await pb(\`if "{{\${v}.off}}" then click the "Save" Button, else set the "Name" Textbox to "no"\`);
    return (await shown(page)) === 'x' && (await page.getByLabel('Name').inputValue()) === 'no';
  },
  'a condition that checks': async (v, page) => { await pb(\`if "{{\${v}.role}}" is "admin" then click the "Save" Button\`); return (await shown(page)) === 'x'; },
  'a loop': async (v) => {
    const seen: unknown[] = [];
    await pb(\`for every Data Row in {{\${v}.orders}}:\`, async () => { seen.push(resolve('{{$current.id}}')); });
    return seen.join() === 'o1,o2';
  },
  'a loop in code': async (v) => {
    const seen: unknown[] = [];
    await repeat({ forEvery: \`{{\${v}.orders}}\` }, async () => { seen.push(resolve('{{$current.id}}')); });
    await repeat({ forEveryRow: \`{{\${v}.orders}}\` }, async ({ pass }) => { seen.push(pass); });
    await repeat({ times: \`{{\${v}.num}}\` }, async ({ pass }) => { seen.push(pass); });
    await repeat({ while: \`{{\${v}.off}}\` }, async () => { seen.push('no'); });
    return seen.join() === 'o1,o2,1,2,1,2';
  },
  'a service, in a line': async (v) => { data.set('token', \`{{\${v}.login.token}}\`); await pb('call the "echo" Service'); return resolve('{{echo.body.token}}') === 'tok'; },
  'a service, in code': async (v) => { data.set('token', \`{{\${v}.login.token}}\`); return ((await call('echo')) as { body: { token: string } }).body.token === 'tok'; },
  'the name of who acts': async (v) => { await pb(\`User "{{\${v}.name}}" saves "{{$USER.role}}" as "x"\`); return data.get('x') === 'reader'; },
  'the answer to a dialog': async (v, page) => { await pb(\`click the "Ask" Button, then answer "{{\${v}.email}}" to the Dialog\`); return (await shown(page)) === 'ada@x.com'; },
  'a lock': async (v) => { let ran = false; await lock({ key: \`k {{\${v}.email}}\` }, async () => { ran = true; }); return ran; },
  'how often': async (v, page) => {
    await pb(\`{{\${v}.num}} times: click the "Save" Button\`);
    await pb(\`click the "Save" Button {{\${v}.num}} times\`);
    return (await shown(page)) === 'xxxx';
  },
  'how many': async (v) => { await pb(\`ensure exactly {{\${v}.num}} Cells are visible\`); return true; },
  'how long': async (v) => { await pb(\`wait for {{\${v}.wait}} milliseconds\`); return true; },
};

for (const [who, v] of Object.entries(FROM))
  for (const [what, line] of Object.entries(LINES))
    test(\`\${who}: \${what}\`, async ({ page }) => {
      await open(page);
      if (v === '$USER') await pb(\`set the "user" setting to "\${who}"\`);
      expect(await line(v, page)).toBe(true);
    });

test('a value that is made anew each time it is read is so beside one of a user', async () => {
  let n = 0;
  defineValue('next', () => ++n);
  await pb('User "Coded" saves "{{($USER.email & next)}} {{next}}" as "x"');
  const [, first, second] = /^ada@x\\.com(\\d+) (\\d+)$/.exec(String(data.get('x')))!;
  expect(Number(second)).toBe(Number(first) + 1);
});

test('code that was never asked is asked where a line reads it, once, in turn', async () => {
  let made = 0;
  let asked = 0;
  defineValue('order', () => { made++; return slow(); });
  defineValue('next', () => ++asked);
  defineValue('never', () => { throw new Error('nothing reads it'); });
  // Two that a line reads are one value of an async function, and two of one that is there at once.
  await pb('save "{{order.name}} {{(false ? never : next)}} {{next}} {{order.email}}" as "x"');
  expect(data.get('x')).toBe('Ada 1 2 ada@x.com');
  expect(made).toBe(1);
  await pb('save "{{next}}" as "x"');
  expect(data.get('x')).toBe(3);
  defineValue('stamp', () => ++asked);
  // What the line did not come to is made for the line that does.
  await pb('if "a" is "b" then save "{{stamp}}" as "x"');
  await pb('save "{{stamp}} {{next}}" as "x"');
  expect(data.get('x')).toBe('4 5');
  defineValue('mine', cache.oncePerStep(() => ++asked));
  await pb('save "{{mine}} {{mine}}" as "x"');
  expect(data.get('x')).toBe('6 6');
  defineValue('lost', () => Promise.reject(new Error('the service is down')));
  await expect(pb('save "{{lost}}" as "x"')).rejects.toThrow('the service is down');
});

test('lines at once each have a value to their end, and one of their own where it is made anew', async ({ page }) => {
  await open(page);
  await page.evaluate(() => void setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<button>Late</button>'), 700));
  let n = 0;
  const tick = (ms: number) => new Promise((r) => setTimeout(r, ms));
  defineValue('late', async () => { await tick(5); return { name: 'Late' }; });
  defineValue('turn', async () => { const mine = ++n; await tick(5); return mine; });
  let made = 0;
  defineValue('once', cache.oncePerTest(async () => { await tick(20); return ++made; }));
  const saves = async (what: string, as: string) => { for (let i = 0; i < 6; i++) await pb(\`save "{{\${what}}}" as "\${as}\${i}"\`); };
  await Promise.all([
    pb('wait for the "{{late.name}}" Button, then click the "{{late.name}}" Button'),
    saves('late.name', 'l'),
    saves('turn', 'a'),
    saves('turn', 'b'),
    saves('once', 'c'),
    saves('once', 'd'),
  ]);
  const all = (as: string) => Array.from({ length: 6 }, (_, i) => String(data.get(as + i)));
  expect(all('l')).toEqual(Array(6).fill('Late'));
  expect(new Set([...all('a'), ...all('b')]).size).toBe(12);
  expect(new Set([...all('c'), ...all('d')])).toEqual(new Set(['1']));
});

test('lines at once that wait keep the value each began to wait with', async ({ page }) => {
  await open(page);
  // They come after a while, so every line still waits with its number when the others have theirs.
  await page.evaluate(() => void setTimeout(() => {
    for (const n of [1, 2, 3]) document.body.insertAdjacentHTML('beforeend', '<button>N' + n + '</button>');
  }, 900));
  let n = 0;
  defineValue('next', async () => ++n);
  await Promise.all([1, 2, 3].map((i) => pb('save the "N{{next}}" Button text as "read' + i + '"')));
  expect([1, 2, 3].map((i) => data.get('read' + i)).sort()).toEqual(['N1', 'N2', 'N3']);
});

test('a value of code may have any name', async () => {
  for (const name of ['my order', 'größe', 'order-no']) {
    defineValue(name, async () => ({ id: 'o1' }));
    const ref = name === 'größe' ? name : '\`' + name + '\`';
    await pb('save "{{' + ref + '.id}}" as "x"');
    expect(data.get('x')).toBe('o1');
  }
});

test('the phrases of a gesture read one value', async ({ page }) => {
  await open(page);
  let n = 0;
  defineValue('turn', async () => ({ box: 'Name', n: ++n }));
  await pb('click the "{{turn.box}}" Textbox -> enter "{{turn.n}}"');
  expect([await page.getByLabel('Name').inputValue(), n]).toEqual(['1', 1]);
});

test('a step kept for the run reads a number that code works out, and so does the check of it', async ({ page }) => {
  await open(page);
  for (let i = 0; i < 2; i++)
    await pb('click the "Save" Button {{co.num}} times', { name: 'twice', reuse: 'run', check: 'ensure exactly {{co.num}} Cells are visible' });
  expect(await shown(page)).toBe('xx');
});

test('a desktop app may be named by what code works out', async () => {
  for (const line of ['open the "Tool" App', 'switch to the "Tool" App']) {
    const said = await pb(\`User "Coded" waits for 1 millisecond, then \${line}\`).then(() => '', (e: Error) => e.message);
    // Nothing is there to open: whatever this machine says of that, what the app is called was known.
    expect(said).not.toBe('');
    expect(said).not.toMatch(/async definition/);
  }
});

test('a number among the words of a line is that of the user the line names', async ({ page }) => {
  await open(page);
  await pb('User "Coded" clicks the "Save" Button');
  await pb('User "Three" clicks the "Save" Button {{$USER.num}} times');
  expect(await shown(page)).toBe('xxxx');
  await expect(pb('click the "Save" Button, then User "Coded" clicks it {{$USER.num}} times')).rejects.toThrow('Three and Coded act');
  expect(await shown(page)).toBe('xxxx');
});
`;

test('what code works out is there for every kind of line that reads it', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'data/apps/tool.yaml': "program: '{{$USER.tool}}'\nwindow: '{{$USER.tool}}'\n",
    'data/calls/echo.yaml': "protocol: echo\nbody: { token: '{{token}}' }\n",
    'tests/workedout.spec.ts': SPEC,
  });
  const values = `{ name: 'Ada', email: 'ada@x.com', flag: true, off: false, role: 'admin', num: 2, wait: 20, orders: [{ id: 'o1' }, { id: 'o2' }], login: { token: 'tok' }, tool: '/nowhere/tool' }`;
  defineIn(dir, 'user', 'Plain', { values: codeText(values) });
  defineIn(dir, 'user', 'Coded', {
    values: codeText(`async () => { await new Promise((r) => setTimeout(r, 5)); return ${values}; }`),
  });
  defineIn(dir, 'user', 'Ada', { values: { role: 'reader' } });
  defineIn(dir, 'user', 'Three', { values: { num: 3 } });
  const { failures, passed } = await runTests(dir, {});
  assert.deepEqual({ failures, passed }, { failures: [], passed: 129 });
});
