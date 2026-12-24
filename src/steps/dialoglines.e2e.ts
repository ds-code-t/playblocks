// Whose answer a Dialog has, on Chrome, where more than one line is at work: a flow and the line that runs it, two
// lines at once, a line that was stopped, a tab that asks as it loads, and the test's own code.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { type TestContext, test } from 'node:test';
import { freshProject, tempDir } from '../../scripts/testkit.ts';
import { main } from '../cli/index.ts';
import { runTests } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';

const PAGE = `<!doctype html><button onclick="did('A')">A</button><button onclick="did('ask', confirm('Sure?'))">Ask</button>
  <button onclick="setTimeout(() => did('late', confirm('Late?')), 300)">Late</button>
  <button onclick="did('one', confirm('One?')); did('name', prompt('Name?', 'Bo'))">Two</button>
  <button onclick="did('delete', confirm('Delete all?'))">Delete</button>
  <button onclick="window.open('/tab')">Tab</button>
  ${['Ada', 'Bo'].map((who) => `<button onclick="did('${who}', confirm('${who}?'))">Delete ${who}</button>`).join(' ')}
  ${['Ada', 'Bo'].map((who, i) => `<button onclick="setTimeout(() => did('${who}', confirm('${who}?')), ${300 - 200 * i})">Late ${who}</button>`).join(' ')}
  ${['Ada', 'Bo'].map((who) => `<button onclick="did('${who}', prompt('${who}?'))">Name ${who}</button>`).join(' ')}
  <script>window.all = []; var did = (...x) => all.push(...x.map(String));</script>`;

const TAB = `<title>New</title><script>opener.did('tab', confirm('In?'))</script>`;

const SPEC = `import { expect } from '@playwright/test';
import { flow, pb, test, waitFor } from 'playblocks';

const NONE = /no dialog opened to accept/;
const quick = { timeout: 1000 };
flow('Its own', async () => pb('click the "Ask" Button, then dismiss the Dialog', quick));
flow('Two of its own', async () => {
  await pb('click the "Two" Button, then accept the Dialog', quick);
});
flow('Keeps Bo', () => pb('click the "Late Bo" Button, then dismiss the Dialog'));
flow('Twice', async () => pb('click the "Ask" Button 2 times, then dismiss the Dialog', quick));

test.beforeEach(async ({ page }) => {
  await page.context().route('http://shop.test/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: r.request().url().endsWith('/tab') ? ${JSON.stringify(TAB)} : ${JSON.stringify(PAGE)} }),
  );
  await page.goto('http://shop.test/');
});
const told = (page) => page.evaluate('all.splice(0).join(" ")');
/** No answer is left: one that opens now is dismissed, as any that no line speaks of. */
const noneLeft = async (page) => {
  await pb('click the "Delete" Button', quick);
  expect(await told(page)).toBe('delete false');
};

test('a flow gives its own, and the line that runs it has none of them for its own', async ({ page }) => {
  await expect(pb('run "Its own", then accept the Dialog', quick)).rejects.toThrow(NONE);
  expect(await told(page)).toBe('ask false');
  await pb('run "Two of its own", then accept the Dialog', quick);
  expect(await told(page)).toBe('one true name Bo');
  await expect(pb('run "Twice", then accept the Dialog', quick)).rejects.toThrow(NONE);
  expect(await told(page)).toBe('ask false ask false');
  await noneLeft(page);
});

test('of two lines at once the one with no Dialog says so', async ({ page }) => {
  const none = pb('click the "A" Button, then accept the Dialog', quick).then(() => 'it passed', (e) => e.message);
  await expect.poll(() => page.evaluate('all.length')).toBe(1);
  await pb('click the "Late" Button, then dismiss the Dialog', quick);
  expect(await none).toMatch(NONE);
  expect(await told(page)).toBe('A late false');
  await noneLeft(page);
});

test('each of two lines at once has the Dialog it opened', async ({ page }) => {
  const both = async (a, b) => {
    await Promise.all([a, b]);
    // A page goes on a moment after its Dialog has its answer.
    await expect.poll(() => page.evaluate('all.length')).toBe(4);
    const [who, did, other, too] = await page.evaluate('all.splice(0)');
    return [who + ' ' + did, other + ' ' + too].sort().join();
  };
  for (const what of ['Delete', 'Late']) {
    const lines = ['Ada" Button, then accept the Dialog', 'Bo" Button, then dismiss the Dialog'].map((x) => 'click the "' + what + ' ' + x);
    for (const [a, b] of [[0, 1], [1, 0]]) expect(await both(pb(lines[a]), pb(lines[b]))).toBe('Ada true,Bo false');
  }
  expect(await both(
    pb('click the "Name Ada" Button, then answer "one" to the Dialog'),
    pb('click the "Name Bo" Button, then answer "two" to the Dialog'),
  )).toBe('Ada one,Bo two');
  await pb('run "Keeps Bo" in the background');
  expect(await both(pb('click the "Late Ada" Button, then accept the Dialog'), waitFor('Keeps Bo'))).toBe('Ada true,Bo false');
  // One that opens for no line that speaks of it takes nobody's answer: that line has not pressed anything yet.
  await page.evaluate("[...document.querySelectorAll('button')].find((b) => b.textContent === 'Delete Ada').disabled = true");
  const later = pb('click the "Delete Ada" Button, then accept the Dialog');
  await pb('click the "Delete Bo" Button, then wait for 200 milliseconds');
  await page.evaluate("[...document.querySelectorAll('button')].forEach((b) => (b.disabled = false))");
  expect(await both(later)).toBe('Ada true,Bo false');
});

test('a Dialog that another line brings has the answer of the one that waits for it', async ({ page }) => {
  await Promise.all([pb('click the "A" Button, then accept the Dialog'), pb('wait for 300 milliseconds, then click the "Ask" Button')]);
  expect(await told(page)).toBe('A ask true');
});

test('a tab that asks as it loads is heard', async ({ page }) => {
  test.setTimeout(90_000);
  for (let i = 0; i < 20; i++) {
    await pb('click the "Tab" Button, then accept the Dialog', quick);
    await expect.poll(() => page.evaluate('all.join(" ")')).toBe('tab true');
    await told(page);
    await pb('switch to the 1st Tab');
  }
});

test('one that no line speaks of is left to the listener of the test', async ({ page }) => {
  const heard = [];
  page.on('dialog', (d) => (heard.push(d.message()), d.accept()));
  await pb('click the "Ask" Button', quick);
  await pb('click the "Two" Button', quick);
  expect([heard, await told(page)]).toEqual([['Sure?', 'One?', 'Name?'], 'ask true one true name ']);
});
`;

test('in a test each Dialog has the answer of the line that speaks of it', {
  timeout: 180_000,
}, async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 2 });\n",
    'lines.spec.ts': SPEC,
  });
  const run = await runTests(dir, {});
  assert.deepEqual([run.passed, run.failed], [6, 0], JSON.stringify(run.failures, null, 1));
});

/** A live session on the page, as an agent has one. */
async function live(t: TestContext) {
  const cwd = tempDir(t, 'pb-dialoglines-');
  const cli = (...argv: string[]): Promise<Envelope> => main(argv, { out: () => {}, cwd, env: {} });
  const server = createServer((q, r) => {
    r.writeHead(200, { 'content-type': 'text/html' });
    r.end(q.url === '/tab' ? TAB : PAGE);
  });
  await new Promise<void>((res) => server.listen(0, '127.0.0.1', res));
  t.after(() => server.close());
  t.after(async () => {
    await cli('session', 'stop', '--all').catch(() => {});
    await cli('host', 'stop').catch(() => {});
  });
  const { port } = server.address() as { port: number };
  const started = await cli('session', 'start', `http://127.0.0.1:${port}/`);
  assert.ok(started.ok, JSON.stringify(started.err));
  const first = (r: Envelope) => (r.items?.[0] ?? {}) as Record<string, unknown>;
  return {
    step: (line: string) => cli('step', line, '--timeout', '1500'),
    blocked: async (line: string) => {
      const r = await cli('step', line, '--timeout', '1500');
      return /\[blocking\]/.test(String(first(r).blocked)) ? 'blocked' : JSON.stringify(r);
    },
    dialog: (...how: string[]) => cli('dialog', ...how),
    told: async () => first(await cli('eval', '() => all.splice(0).join(" ")', '--mode', 'full')).value,
  };
}

test('on a live session a line that was stopped at a Dialog does nothing more', {
  timeout: 120_000,
}, async (t) => {
  const s = await live(t);
  for (const [line, does] of [
    ['if able to click the "Ask" Button, accept the Dialog', 'ask false'],
    ['click the "Ask" Button or save "late" as "x"', 'ask false'],
    ['click the "Ask" Button, then save "late" as "x"', 'ask false'],
    ['try: click the "Ask" Button as "x"', 'ask false'],
    ['try as "tried": click the "Ask" Button', 'ask false'],
    ['for 2 of {{[1, 2]}} as "x": click the "Ask" Button', 'ask false'],
  ] as const) {
    assert.ok((await s.step('save "early" as "x"')).ok);
    assert.equal(await s.blocked(line), 'blocked', line);
    await s.dialog('dismiss');
    assert.equal(await s.told(), does, line);
    // Nobody speaks of this one: it waits for an answer.
    assert.equal(await s.blocked('click the "Delete" Button'), 'blocked', `after ${line}`);
    await s.dialog('dismiss');
    assert.equal(await s.told(), 'delete false', `after ${line}`);
    const x = await s.step('ensure {{x}} is "early"');
    assert.ok(x.ok || line.startsWith('for '), `${line}: ${JSON.stringify(x.err)}`);
  }
  // How a tried line went is told of none that was stopped.
  assert.match(JSON.stringify((await s.step('get {{tried}}')).items), /"get: "/);
});

test('on a live session answers that follow each other are ready together, and a prompt keeps its text', {
  timeout: 120_000,
}, async (t) => {
  const s = await live(t);
  for (const [line, does] of [
    ['click the "Two" Button, then accept the Dialog, then accept the Dialog', 'one true name Bo'],
    [
      'click the "Two" Button, then dismiss the Dialog, then answer "Ava" to the Dialog',
      'one false name Ava',
    ],
    ['click the "Ask" Button and the "Delete" Button, then accept the Dialog', 'ask true delete true'],
    ['click the "Ask" Button 2 times, then accept the Dialog', 'ask false ask true'],
    ...Array.from(
      { length: 12 },
      () => ['click the "Tab" Button, then accept the Dialog', 'tab true'] as const,
    ),
  ] as const) {
    const r = await s.step(line);
    assert.ok(r.ok, `${line}: ${JSON.stringify(r.err)}`);
    assert.equal(await s.told(), does, line);
  }
});

test('on a live session each of two lines at once has the Dialog it opened, and tells of it alone', {
  timeout: 120_000,
}, async (t) => {
  const s = await live(t);
  for (const what of ['Delete', 'Late', 'Delete', 'Late']) {
    const lines = [
      ['Ada', 'accept', 'accepted'],
      ['Bo', 'dismiss', 'dismissed'],
    ];
    if (what === 'Late') lines.reverse();
    await Promise.all(
      lines.map(async ([who, does, did]) => {
        const r = await s.step(`click the "${what} ${who}" Button, then ${does} the Dialog`);
        assert.deepEqual(
          (r.items?.[0] as { dialogs?: string[] })?.dialogs,
          [`${did} confirm "${who}?"`],
          JSON.stringify(r),
        );
      }),
    );
    let told = '';
    // A page goes on a moment after its Dialog has its answer.
    for (let i = 0; i < 20 && told.split(' ').length < 5; i++) told += `${await s.told()} `;
    const [who, did, other, too] = told.split(' ').filter(Boolean);
    assert.deepEqual([`${who} ${did}`, `${other} ${too}`].sort(), ['Ada true', 'Bo false'], what);
  }
});
