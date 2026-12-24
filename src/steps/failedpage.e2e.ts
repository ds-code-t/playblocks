// A failed test keeps the page its failure was on: the browser and the tab the failing step was in,
// also where the line that led there has gone back since, and in a test that opened its own browser, as
// it was then, whatever `afterEach` did to it since. A failure that was tried and passed over names no
// page; one outside every step is on the page in focus. A page a step is given is where it goes: closed, no
// other is taken for it.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

/** Each test's title says the heading of the page that must be kept. */
const SPEC = `import { expect } from '@playwright/test';
import { flow, inBackground, pb, profile, test } from 'playblocks';

// The page kept is asked for alone, without the recording beside it.
test.beforeEach(() => profile({ timeline: { diagnosis: 'off' } }));

flow('Look', () => pb('click the "Nope" Button', { timeout: 300 }));
flow('Look there', () => pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 }));

const at = (t: string) => \`navigate to "\${process.env.PAGES}/\${t}"\`;
const three = async () => {
  await pb(at('Own'));
  await pb('open a new Browser as "Alice"');
  await pb(at('First'));
  await pb('click the "Second" Link, then switch to the new Tab');
  await pb('switch to the 1st Browser');
};
test('Second: a step in another browser, the line back where it was', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
});
test('Own: a step given a page that is closed', async ({ page, context }) => {
  await page.goto(\`\${process.env.PAGES}/Own\`);
  const other = await context.newPage();
  await other.close();
  const closed = { page: other, timeout: 300 };
  await expect(pb('click the "Go" Button', closed)).rejects.toThrow('the page this step was given is closed');
  await expect(pb.test('the "Go" Button is visible', closed)).rejects.toThrow('the page this step was given is closed');
  // One that closes while a step looks at it says that, and nothing of how it was looked at.
  const soon = await context.newPage();
  await soon.goto(\`\${process.env.PAGES}/First\`);
  setTimeout(() => void soon.close(), 700);
  await expect(pb('wait for the "Never" Button', { page: soon, timeout: 3000 })).rejects.toThrow('the tab is closed');
  // Between two phrases, in a tab and in a browser of its own: the ones after it press nowhere.
  const apart = await context.browser()!.newContext();
  for (const other of [await context.newPage(), await apart.newPage()]) {
    setTimeout(() => void other.close(), 400);
    const line = 'wait for 1 second, then click the "Go" Button';
    await expect(pb(line, { page: other, timeout: 300 })).rejects.toThrow('the page this step was given is closed');
  }
  await expect(page.locator('#went')).toHaveText('0');
  // Closed by the line's own words, it leaves the tab before it.
  await pb('close the Tab, then click the "Go" Button', { page: await context.newPage() });
  await expect(page.locator('#went')).toHaveText('1');
  await pb('click the "Nope" Button', { timeout: 300 });
});
test('First: a tab the line led to', async ({ page }) => {
  void page;
  await three();
  await pb('switch to the "Alice" Browser, then in the "First" Tab, ensure the "Nope" Button is visible', { timeout: 300 });
});
test('Second: a phrase with a browser of its own', async ({ page }) => {
  void page;
  await three();
  await pb('click the "Go" Button, then click the "Nope" Button in the "Alice" Browser', { timeout: 300 });
});
test('Second: the browser in focus, a failure outside every step', async ({ page }) => {
  void page;
  await three();
  await pb('switch to the "Alice" Browser');
  expect(1).toBe(2);
});
test('Own: a failure passed over names no page', async ({ page }) => {
  void page;
  await three();
  await pb('try: in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
  await pb('click the "Nope" Button', { timeout: 300 });
});
test('Own: nor does one before a failure outside every step', async ({ page }) => {
  void page;
  await three();
  await pb('try: in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
  expect(1).toBe(2);
});
test('Second: a step under a colon', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser:', async () => {
    await pb('click the "Nope" Button', { timeout: 300 });
  });
});
test('Second: a step on a page handed to it', async ({ page, context }) => {
  void page;
  const other = await context.newPage();
  await other.goto(\`\${process.env.PAGES}/Second\`);
  await pb('click the "Nope" Button', { page: other, timeout: 300 });
});
test('Second: nothing there to go through', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser, for every Row, click it', { timeout: 300 });
});
test('Second: a flow run there', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser, run "Look"');
});
test('Second: a flow that goes there itself', async ({ page }) => {
  void page;
  await three();
  await pb('run "Look there"');
});
test('Own: a soft failure first, and the one that stopped the test', async ({ page }) => {
  void page;
  await three();
  await pb('verify the "Nope" Button is visible', { timeout: 300 });
  await pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
});
test.describe('a clean-up that goes elsewhere', () => {
  test.afterEach(async () => void (await pb('switch to the 1st Browser')));
  test('Second: the failure was before it', async ({ page }) => {
    void page;
    await three();
    await pb('switch to the "Alice" Browser, then click the "Nope" Button', { timeout: 300 });
  });
});
test('Gone: the tab it failed in, closed since', async ({ page, context }) => {
  await page.goto(\`\${process.env.PAGES}/Own\`);
  const other = await context.newPage();
  await other.goto(\`\${process.env.PAGES}/Gone\`);
  await pb('click the "Nope" Button', { page: other, timeout: 300 }).finally(() => other.close());
});
test('Own: a failure caught in code names no page', async ({ page }) => {
  await page.goto(\`\${process.env.PAGES}/First\`);
  await pb('click the "Nope" Button', { timeout: 300 }).catch(() => {});
  await page.goto(\`\${process.env.PAGES}/Own\`);
  await pb('ensure the "Never" Button is visible', { timeout: 300 });
});
test.describe('a clean-up in plain code that goes on', () => {
  test.afterEach(async ({ page }) => void (await page.goto(\`\${process.env.PAGES}/Gone\`)));
  test('Own: the page as it failed', async ({ page }) => {
    await page.goto(\`\${process.env.PAGES}/Own\`);
    await pb('ensure the "Nope" Button is visible', { timeout: 300 });
  });
  test('Own: the page as it failed softly', async ({ page }) => {
    await page.goto(\`\${process.env.PAGES}/Own\`);
    await pb('verify the "Nope" Button is visible', { timeout: 300 });
    await pb(at('Second'));
  });
});
test.describe('a clean-up in steps that goes on', () => {
  test.afterEach(async () => void (await pb(at('Gone'))));
  test('Own: the page as it failed, before a step', async ({ page }) => {
    await page.goto(\`\${process.env.PAGES}/Own\`);
    await pb('ensure the "Nope" Button is visible', { timeout: 300 });
  });
});
test.describe('a clean-up that fails in the same words', () => {
  const save = () => pb('click the "Nope" Button', { timeout: 300 });
  test.afterEach(async ({ page }, info) => {
    await page.goto(\`\${process.env.PAGES}/Gone\`);
    await (info.title.includes('caught') ? save().catch(() => {}) : save());
  });
  test('Own: the page as the test failed, the one of the clean-up caught', async ({ page }) => {
    await page.goto(\`\${process.env.PAGES}/Own\`);
    await save();
  });
  test('Own: the page as the test failed, then the clean-up', async ({ page }) => {
    await page.goto(\`\${process.env.PAGES}/Own\`);
    await save();
  });
});
test('First: a test that opens its own browser', async () => {
  await pb(at('First'));
  await pb('click the "Nope" Button', { timeout: 300 });
});
test('Second: the last browser of a test that opens its own', async () => {
  await pb(at('First'));
  await pb('open a new Browser as "Alice"');
  await pb(at('Second'));
  await pb('switch to the 1st Browser');
  await pb('in the "Alice" Browser, click the "Nope" Button', { timeout: 300 });
});
test('Second: a check that failed softly there', async ({ page }) => {
  void page;
  await three();
  await pb('in the "Alice" Browser, verify the "Nope" Button is visible', { timeout: 300 });
});
test('First: a run that failed softly, beside a check that holds on another page', async ({ page }) => {
  await page.goto(\`\${process.env.PAGES}/First\`);
  inBackground('Look softly', () => pb('verify the "Nope" Button is visible', { timeout: 300 }));
  setTimeout(() => void page.goto(\`\${process.env.PAGES}/Own\`), 1500);
  await pb('ensure the "Own" Heading is visible', { timeout: 5000 });
});
`;

test('a failed test keeps the page its failure was on', async (t) => {
  const pages = createServer((req, res) => {
    const name = (req.url ?? '').slice(1);
    res.setHeader('content-type', 'text/html');
    res.end(
      `<!doctype html><title>${name}</title><h1>${name}</h1><button onclick="went.textContent++">Go</button><i id="went">0</i><a href="/Second" target="_blank">Second</a>`,
    );
  });
  await new Promise<void>((done) => pages.listen(0, '127.0.0.1', done));
  t.after(() => pages.close());
  const { port } = pages.address() as AddressInfo;
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    't.spec.ts': SPEC,
  });
  await assert.rejects(runTests(dir, {}, { ...process.env, PAGES: `http://127.0.0.1:${port}` }));
  const res = join(dir, 'playblocks-results');
  const launch = readdirSync(res).find((x) => existsSync(join(res, x, 'launch.json')))!;
  const wrong: string[] = [];
  let seen = 0;
  for (const d of readdirSync(join(res, launch))) {
    const file = join(res, launch, d, 'record.json');
    if (!existsSync(file)) continue;
    seen++;
    const record = JSON.parse(readFileSync(file, 'utf8'));
    const title = record.test.title as string;
    const snap = join(res, launch, d, 'diagnosis', 'snapshot.json');
    const kept = existsSync(snap)
      ? /"(Own|First|Second|Gone)"/.exec(readFileSync(snap, 'utf8'))?.[1]
      : 'no page';
    if (kept !== title.split(':')[0]) wrong.push(`${title}: kept ${kept}`);
    // The page and its picture stand in the log at the failing step, a hook's steps or none after it.
    const log = readFileSync(join(res, launch, d, 'log.jsonl'), 'utf8')
      .trim()
      .split('\n');
    // Where a check failed softly first, the page the test was stopped on is kept too.
    const stopped = log.filter((l) => l.includes('the page the test was stopped on'));
    if (stopped.length !== (/stopped the test/.test(title) ? 1 : 0))
      wrong.push(`${title}: ${stopped.length} pages it was stopped on`);
    const rows = log.map(
      (l) => JSON.parse(l) as { k: string; msg: string; st?: number; d?: { failed?: number } },
    );
    const { failed } = rows[0]!.d ?? {};
    if (stopped.some((l) => !l.includes('/Second'))) wrong.push(`${title}: ${stopped}`);
    for (const at of rows.filter((r) => /the page at the failure$/.test(r.msg)))
      if (at.st !== failed) wrong.push(`${title}: its ${at.k} is of step ${at.st}, it failed at ${failed}`);
  }
  assert.equal(seen, SPEC.match(/^ *test\('/gm)!.length);
  assert.deepEqual(wrong, []);
});
