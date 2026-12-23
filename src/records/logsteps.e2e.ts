// Under which step a run's log puts what happened: the step that did it, whatever its title says. A flow's
// steps, a line written twice, steps around steps, two flows at once and what a test's end cuts off.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';
import { ops } from '../record-tools/index.ts';
import type { OpContext } from '../registry/index.ts';
import { type Entry, type RunRecord, readLog } from './index.ts';

/** A page whose button says so in the console, and asks for something that takes a while. */
const shop = (who: string) =>
  who === 'pop'
    ? `<!doctype html><title>pop</title><script>setInterval(() => console.log('pop ticks'), 100)</script>`
    : `<!doctype html><title>${who}</title><h1>${who}</h1><button onclick="console.log('${who} added'); fetch('/${who}/sent')">Add</button>`;

const SPEC = `import { afterTest, entity, expect, flow, pb, step, test } from 'playblocks';

const html = '<title>Shop</title><h1>Shop</h1><button onclick="console.log(\\'added\\'); n.textContent = +n.textContent + 1">Add</button><p id="n">0</p>';
const add = () => pb('click the "Add" Button');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const pay = flow('Pay', async () => {
  await add();
  entity('order', 'A1');
  await pb('ensure the "Shop" Heading is visible');
});
const greet = flow('Greet', { inputs: { who: { kind: 'text' } } }, async ({ who }) => {
  entity('came', String(who));
  await wait(who === 'ann' ? 40 : 10);
  entity('left', String(who));
});
flow('Stops', async () => {
  await add();
  await pb('ensure the "Thanks" Heading is visible', { timeout: 300 });
});

test.beforeEach(async ({ page }) => {
  await page.setContent(html);
  await add();
});

test('flows', async () => {
  await pb('run "Pay"');
  await pb('run "Pay"');
  await pay();
});
test('rounds', async () => {
  await pb('2 times:', async () => {
    await add();
    entity('round', 'x');
  });
});
test('around', async () => {
  await test.step('Pay', pay);
  await test.step('Greet', () => greet({ who: 'zed' }));
  await step('Mine', async () => {
    entity('mine', '1');
    await test.step('Inner', add);
    entity('mine', '2');
  });
  await test.step('click the "Add" Button', add);
});
test('at once', async () => {
  await Promise.all([greet({ who: 'ann' }), greet({ who: 'bob' })]);
});
test('left to its end', async () => {
  afterTest('put back', () => entity('put', 'back'));
});
test('stops in a flow', async () => {
  await pb('click the "Accept" Button', { timeout: 300 }).catch(() => undefined);
  await pb('run "Stops"');
});
test('tried before', async () => {
  const thanks = 'ensure the "Thanks" Heading is visible';
  await pb(thanks, { timeout: 300 }).catch(() => undefined);
  await add();
  await pb('run "Stops"').catch(() => undefined);
  for (let i = 1; ; i++)
    try {
      await pb(thanks, { timeout: 300 });
    } catch (e) {
      if (i === 2) throw e;
    }
});
const at = (who) => process.env.SHOP + who;
flow('Fill', async () => {
  await add();
  await pb('wait for 1 second');
});
test('what the page says', async ({ page }) => {
  await page.goto(at('own'));
  await add();
  await page.evaluate(() => console.log('in no step'));
  await step('Mine', async () => page.evaluate(() => console.log('in Mine')));
  await pb('run "Fill" as "filled"', { reuse: 'run' });
  await pb('ensure the "own" Heading is visible');
  await page.evaluate(() => console.log('after the last'));
});
flow('Own', async () => {
  for (let i = 0; i < 3; i++) await add();
});
flow('Of Alice', async () => {
  for (let i = 0; i < 3; i++) await pb('in the "Alice" Browser, click the "Add" Button');
});
test('two browsers at once', async ({ page }) => {
  await page.goto(at('own'));
  await pb('open a new Browser as "Alice"');
  await pb('navigate to "' + at('alice') + '", then switch to the 1st Browser');
  await Promise.all([pb('run "Own"'), pb('run "Of Alice"')]);
});
test('two tabs of one browser', async ({ page, context }) => {
  await page.goto(at('own'));
  await page.evaluate(() => void setInterval(() => console.log('own ticks'), 60));
  const other = await context.newPage();
  await other.goto(at('alice'));
  await pb('switch to the 2nd Tab');
  for (let i = 0; i < 3; i++) await add();
  await pb('wait for 1 second');
  await pb('switch to the 1st Tab');
  await pb('wait for 1 second');
});
test('a popup', async ({ page }) => {
  await page.goto(at('own'));
  await page.evaluate(() => document.querySelector('button').addEventListener('click', () => open('/pop')));
  await add();
  await pb('wait for 1 second');
  await pb('switch to the 2nd Tab');
  await pb('switch to the 1st Tab');
  await pb('ensure the "own" Heading is visible');
  await pb('wait for 2 seconds');
});
test('fails softly', async () => {
  await pb('verify the "Nope" Heading is visible', { timeout: 300 });
  await add();
  expect(1).toBe(2);
});
test('cut off', async () => {
  test.setTimeout(4000);
  await step('Outer', async () => {
    await add();
    await wait(30_000);
  });
});
`;

interface Run {
  record: RunRecord;
  entries: Entry[];
}

/** Each step with its number, the one around it and what the log puts under it; first what is under none. */
function told({ entries }: Run): string[] {
  const steps = entries.filter((e) => e.k === 'step');
  const under = (p: number) =>
    entries
      .filter((e) => e.p === p && ['phrase', 'entity', 'console', 'error'].includes(e.k))
      .map((e) => (e.k === 'entity' ? e.msg : e.k));
  return [entries[0], ...steps].map((e) => {
    const around = steps.find((s) => s.id === e.p)?.st;
    const title = e.k === 'test' ? '-' : `${e.st}${around ? ` in ${around}` : ''} ${e.msg}`;
    return [title, under(e.id).join(', ')].filter(Boolean).join(': ');
  });
}

const ADD = 'click the "Add" Button: console, phrase';

/** What the pages of the shop said and asked for, each with the step it stands under. */
function saidUnder({ entries }: Run): string[] {
  const title = (st?: number) => entries.find((e) => e.k === 'step' && e.st === st)?.msg ?? '-';
  return entries.flatMap((e) => {
    const what = /\b(own|alice) added|in no step|in Mine|after the last/.exec(e.msg)?.[0];
    const sent = /\/(own|alice)\/sent/.exec(e.msg)?.[1];
    if (e.k === 'console' && what) return [`${title(e.st)}: ${what}`];
    if (e.k !== 'net' || !(sent || e.msg === '200')) return [];
    return [`${title(e.st)}: ${sent ? `${sent} asks` : 'answer'}`];
  });
}

test('what a run logs stands under the step that did it, and the run failed at the step it says', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'steps.spec.ts': SPEC,
  });
  const server = createServer((q, a) => {
    const [, who, sent] = (q.url ?? '').split('/');
    a.setHeader('content-type', 'text/html');
    // Answered as the step after the one that asked runs.
    setTimeout(() => a.end(sent ? 'ok' : shop(who)), sent ? 150 : 0);
  }).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await once(server, 'listening');
  const SHOP = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
  await runTests(dir, {}, { ...process.env, SHOP }).catch(() => undefined);
  const results = join(dir, 'playblocks-results');
  const runs = new Map<string, Run>();
  for (const launch of readdirSync(results).filter((d) => existsSync(join(results, d, 'launch.json'))))
    for (const d of readdirSync(join(results, launch))) {
      const file = join(results, launch, d, 'record.json');
      if (!existsSync(file)) continue;
      const record = JSON.parse(readFileSync(file, 'utf8')) as RunRecord;
      runs.set(record.test.title, { record, entries: readLog(join(results, launch, d)) });
    }
  const run = (title: string) => runs.get(title) ?? assert.fail(`no run of "${title}"`);

  const flow = (st: number, around?: number) => [
    `${st}${around ? ` in ${around}` : ''} Pay: order=A1`,
    `${st + 1} in ${st} ${ADD}`,
    `${st + 2} in ${st} ensure the "Shop" Heading is visible: phrase`,
  ];
  assert.deepEqual(told(run('flows')), [
    '-',
    `1 ${ADD}`,
    '2 run "Pay": phrase',
    ...flow(3, 2),
    '6 run "Pay": phrase',
    ...flow(7, 6),
    ...flow(10),
  ]);
  assert.deepEqual(told(run('rounds')), [
    '-',
    `1 ${ADD}`,
    '2 2 times:: round=x, round=x',
    `3 in 2 ${ADD}`,
    `4 in 2 ${ADD}`,
  ]);
  // A step of Playwright's own around them, one of the same title and place among them; a flow as its body.
  assert.deepEqual(told(run('around')), [
    '-',
    `1 ${ADD}`,
    '2 Pay',
    ...flow(3, 2),
    '6 Greet',
    '7 in 6 Greet: came=zed, left=zed',
    '8 Mine: mine=1, mine=2',
    '9 in 8 Inner',
    `10 in 9 ${ADD}`,
    '11 click the "Add" Button',
    `12 in 11 ${ADD}`,
  ]);
  assert.deepEqual(told(run('at once')), [
    '-',
    `1 ${ADD}`,
    '2 Greet: came=ann, left=ann',
    '3 Greet: came=bob, left=bob',
  ]);
  assert.deepEqual(told(run('left to its end')), ['-', `1 ${ADD}`, '2 after the test: put back: put=back']);

  assert.deepEqual(told(run('stops in a flow')), [
    '-',
    `1 ${ADD}`,
    '2 click the "Accept" Button: phrase',
    '3 run "Stops": phrase',
    '4 in 3 Stops',
    `5 in 4 ${ADD}`,
    '6 in 4 ensure the "Thanks" Heading is visible: phrase, error',
  ]);
  // The same words tried before, by the test's own code and in a flow: the run failed at the one that ended it.
  const tried = run('tried before');
  assert.deepEqual(told(tried), [
    '-',
    `1 ${ADD}`,
    '2 ensure the "Thanks" Heading is visible: phrase',
    `3 ${ADD}`,
    '4 run "Stops": phrase',
    '5 in 4 Stops',
    `6 in 5 ${ADD}`,
    '7 in 5 ensure the "Thanks" Heading is visible: phrase',
    '8 ensure the "Thanks" Heading is visible: phrase',
    '9 ensure the "Thanks" Heading is visible: phrase, error',
  ]);
  // What a page says and asks for is of the step that runs there: a line of a login, a step of the test's own
  // or none, and what a request brings is of the step that asked, though it comes in the next.
  const click = 'click the "Add" Button';
  const asked = (who: string, line = click) => [
    `${line}: ${who} added`,
    `${line}: ${who} asks`,
    `${line}: answer`,
  ];
  assert.deepEqual(
    saidUnder(run('what the page says')).sort(),
    [
      '-: answer',
      '-: in no step',
      'Mine: in Mine',
      '-: after the last',
      ...asked('own'),
      ...asked('own'),
    ].sort(),
  );
  const both = saidUnder(run('two browsers at once')).filter((l) => /added|asks|answer/.test(l));
  const alice = `in the "Alice" Browser, ${click}`;
  for (const [who, line] of [
    ['own', click],
    ['alice', alice],
  ])
    assert.deepEqual(
      both.filter((l) => l.startsWith(`${line}: `)).sort(),
      [1, 2, 3].flatMap(() => asked(who, line)).sort(),
    );
  assert.equal(both.length, 2 + 2 * 9, both.join('\n'));
  // Another tab of the browser is not the step's page; one that its page opened is, until a step has gone to it.
  const ticksUnder = (of: string, who: string) => {
    const { entries } = run(of);
    const title = (st?: number) => entries.find((e) => e.k === 'step' && e.st === st)?.msg ?? '-';
    return [
      ...new Set(
        entries.flatMap((e) => (e.k === 'console' && e.msg.includes(`${who} ticks`) ? title(e.st) : [])),
      ),
    ];
  };
  const tabs = ticksUnder('two tabs of one browser', 'own');
  assert.deepEqual(
    tabs.filter((l) => !/^(-|switch to the (1st|2nd) Tab|wait for 1 second)$/.test(l)),
    [],
  );
  assert.ok(tabs.includes('-') && tabs.includes('wait for 1 second'), tabs.join('\n'));
  const waited = run('two tabs of one browser').entries.filter((e) => e.k === 'step' && /^wait/.test(e.msg));
  assert.ok(
    !run('two tabs of one browser').entries.some((e) => /own ticks/.test(e.msg) && e.st === waited[0]?.st),
  );
  const popup = ticksUnder('a popup', 'pop');
  assert.ok(popup.includes('wait for 1 second'), popup.join('\n'));
  assert.ok(popup.includes('-') && !popup.includes('wait for 2 seconds'), popup.join('\n'));
  // Each error of a step's says where the test calls it, in Playwright's own reports too.
  const calls = (words: string) =>
    SPEC.split('\n').flatMap((l, i) => (l.includes(words) ? [`steps.spec.ts:${i + 1}`] : []));
  assert.deepEqual(
    tried.record.errors.map((e) => e.loc),
    calls('  await pb(thanks, { timeout: 300 });'),
  );
  assert.deepEqual(
    run('stops in a flow').record.errors.map((e) => e.loc),
    calls('  await pb(\'run "Stops"\');'),
  );
  assert.deepEqual(told(run('fails softly')), [
    '-',
    `1 ${ADD}`,
    '2 verify the "Nope" Heading is visible: phrase, error',
    `3 ${ADD}`,
    '4 Expect "toBe": error',
  ]);
  // The step the test's time ended in is there, with the page kept then, though it never ended itself.
  const cut = run('cut off');
  assert.deepEqual(told(cut), ['-', `1 ${ADD}`, '2 Outer: error', `3 in 2 ${ADD}`]);
  assert.equal(cut.entries.find((e) => e.msg === 'the page at the failure')?.st, 2);

  // The record names each step as its own list has it.
  for (const { record } of runs.values())
    for (const e of [...record.events, ...record.entities, ...record.logs] as { step: string; st?: number }[])
      assert.equal(e.step, e.st ? record.steps[e.st - 1].path : '', JSON.stringify(e));

  // And the tools say the step the test failed at, not one it let fail, nor the line around it.
  const cause = ops.find((o) => o.name === 'runs.cause')!;
  const failing = async (title: string) => {
    const said = await cause.run({ run: run(title).record.id, tok: 400 }, { cwd: dir } as OpContext);
    return (said as string[]).find((l) => l.startsWith('failing: '));
  };
  assert.equal(await failing('stops in a flow'), 'failing: step 6 ensure the "Thanks" Heading is visible');
  assert.equal(await failing('tried before'), 'failing: step 9 ensure the "Thanks" Heading is visible');
  assert.equal(await failing('fails softly'), 'failing: step 2 verify the "Nope" Heading is visible');
  assert.equal(await failing('cut off'), 'failing: step 2 Outer');
  const line = (title: string) => String(run(title).record.summary?.line);
  assert.match(line('stops in a flow'), /^FAIL at step 6\/6 .*"Thanks"/);
  assert.match(line('fails softly'), /^FAIL at step 2\/4 .*; 1 more after it, the last at step 4$/);
});
