// The steps nested under a line that ends with a colon run where the line ends: in the place its
// openers have led to, once in each pass of its loops, only where its condition holds, and covered by
// its mode word, whose name tells how they went. And the tab and the browser a line names by their
// place, what a soft failure is told of, a test passed anyway.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';
import { freshProject, REPO } from '../../scripts/testkit.ts';
import { runTests } from '../config/index.ts';

const SPEC = `import { expect } from '@playwright/test';
import { flow, pb, resolve, test, verify, works } from 'playblocks';

flow('Broken', () => pb('ensure "a" is "b"'));
flow('Export', async () => {
  await pb('wait for 1 second');
  await pb('save "42 rows" as "made"');
});
flow('Checks', () => pb('verify "c" is "d"'));
flow('Leaves one', async () => {
  await pb('run "Checks" in the background');
  await pb('wait for 300 milliseconds');
});

test('where nested steps run', async ({ page }) => {
  await page.setContent(\`<table><tr><td>Ada</td><td>x</td></tr><tr><td>Bo</td><td>y</td></tr></table>\`);
  for (const [line, seen] of [
    ['for every Row:', 'Ada Bo'],
    ['in the 2nd Row:', 'Bo'],
    ['in every Row:', 'Ada Bo'],
    ['in the 2nd Row, 2 times:', 'Bo Bo'],
    ['2 times, in the 2nd Row:', 'Bo Bo'],
    ['for every Row, if the 1st Cell is "Bo":', 'Bo'],
    ['if the 1st Cell is "Ada", in the 2nd Row:', 'Bo'],
    ['if the 1st Cell is "Bo", in the 2nd Row:', ''],
    ['if the 1st Cell is "Ada":', 'Ada'],
    ['in the 2nd Row, try:', 'Bo'],
    ['try: in the 2nd Row:', 'Bo'],
    ['for every Row, try:', 'Ada Bo'],
    ['try: for every Row:', 'Ada Bo'],
  ]) {
    const found: string[] = [];
    await pb(line, async () => {
      await pb('save the 1st Cell as "cell"');
      found.push(resolve('{{cell}}') as string);
    });
    expect(found.join(' '), line).toBe(seen);
  }
  let passes = 0;
  await pb('for every Row, for every Cell in it:', async () => {
    passes++;
  });
  expect(passes).toBe(4);
});

test('the same in a window of a desktop app, the browser in focus', async ({ page }) => {
  await page.setContent('<table><tr><td>Web</td></tr></table>');
  await pb('open the "Orders" App, then switch to the 1st Browser');
  for (const [line, seen] of [
    ['in the "Orders" App:', 'Bread'],
    ['in the "Orders" App, in the 2nd Row, 2 times:', 'Milk Milk'],
    ['try: in the "Orders" App, in the 2nd Row:', 'Milk'],
    ['in the "Orders" App, for every Row, if the 1st Cell is "Milk":', 'Milk'],
    ['2 times:', 'Web Web'],
  ]) {
    const found: string[] = [];
    await pb(line, async () => {
      await pb('save the 1st Cell as "cell"');
      found.push(resolve('{{cell}}') as string);
    });
    expect(found.join(' '), line).toBe(seen);
  }
});

test('an else on a line of its own, and a condition asked once', async ({ page }) => {
  const ran: string[] = [];
  const lines = async (...all: string[]) => {
    ran.length = 0;
    for (const line of all) await pb(line, async () => void ran.push(line));
    return ran;
  };
  expect(await lines('if "1" is "1":', 'else if "1" is "1":', 'else:')).toEqual(['if "1" is "1":']);
  expect(await lines('if "1" is "2":', 'else if "1" is "1":', 'else:')).toEqual(['else if "1" is "1":']);
  expect(await lines('if "1" is "2":', 'else if "1" is "3":', 'else:')).toEqual(['else:']);
  await pb('if "1" is "1":', async () => {});
  await pb('else fail the test');
  await page.setContent('<button onclick="this.textContent = Number(this.textContent) + 1">0</button>');
  await pb('if click the Button:', async () => {});
  await pb('ensure the Button is "1"');
});

test('a mode word covers the steps under it, and its name tells how they went', async () => {
  const after: string[] = [];
  const failing = async () => {
    await pb('ensure "a" is "b"');
    after.push('never');
  };
  await pb('try as "login":', failing);
  expect(resolve('{{login}}')).toBe(false);
  expect(resolve('{{login.$error.message}}')).toMatch(/^expected "a" to be "b"/);
  await pb('ensure the "login" Step is failed');
  await pb('try as "login":', async () => void after.push('now'));
  expect(resolve('{{login}}')).toBe(true);
  expect(resolve('{{login.$error}}')).toBeFalsy();
  await pb('try as "line": ensure "a" is "b", then save "x" to the test as "x"');
  expect(resolve('{{line}}')).toBe(false);
  await expect(pb('ensure as "sure":', failing)).rejects.toThrow(/expected "a" to be "b"/);
  expect(resolve('{{sure}}')).toBe(false);
  expect(after).toEqual(['now']);
});

test('a tab by its place', async ({ page, context }) => {
  const title = (t: string) => pb(\`ensure the title is "\${t}"\`);
  const open = async (t: string) => {
    const p = await context.newPage();
    await p.goto(\`data:text/html,<title>\${t}</title>\`);
  };
  await page.goto('data:text/html,<title>One</title><a href="data:,x" target="_blank">x</a>');
  await expect(pb('switch to the other Tab', { timeout: 300 })).rejects.toThrow(/there is no other Tab/);
  // One that opens a moment later is waited for.
  setTimeout(() => void open('Two'), 300);
  await pb('switch to the other Tab');
  await title('Two');
  await pb('switch to the other Tab');
  await title('One');
  await open('Three');
  await open('Two again');
  await expect(pb('switch to the other Tab')).rejects.toThrow(/could be any of 3/);
  await pb('switch to the last Tab');
  await title('Two again');
  await pb('switch to the 2nd from last Tab');
  await title('Three');
  await pb('switch to the 2nd "Two" Tab');
  await title('Two again');
  await pb('switch to the previous "Two" Tab');
  await title('Two');
  // Closed by its place, from another tab that stays.
  await pb('close the last Tab, then close the 1st Tab');
  await title('Two');
  await pb('switch to the other Tab');
  await title('Three');
  expect(context.pages()).toHaveLength(2);
});

test('a browser closed by its name or its place is that one', async ({ page }) => {
  await page.goto('data:text/html,<title>Mine</title>');
  await pb('open a new Browser as "Admin", then navigate to "data:text/html,<title>Admin page</title>"');
  await pb('open a new Browser as "Guest", then navigate to "data:text/html,<title>Guest page</title>"');
  await pb('close the "Admin" Browser, then ensure the title is "Guest page"');
  await pb('switch to the other Browser, then ensure the title is "Mine"');
  await pb('close the other Browser, then ensure the title is "Mine"');
  await expect(pb('switch to the other Browser')).rejects.toThrow(/there is no other Browser/);
});

test('inside a verify, a nearer word hears of a failed check, and its name says why', async ({ page }) => {
  await page.setContent('<button onclick="document.title += 1">Go</button>');
  let after = 0;
  // Nothing here is a soft failure: each nearer word answers for the check that failed.
  await pb('verify as "clean":', async () => {
    await pb('try:', async () => {
      await pb('ensure "a" is "b"');
      after++;
    });
    expect(await pb('try "a" is "b"')).toBe(false);
    await pb('try as "tried": 3 times:', async () => {
      after++;
      await pb('ensure "a" is "b"');
    });
    await pb('ensure "a" is "b" or click the "Go" Button');
    await pb('if able to run "Broken" then ensure "able" is "to"');
    expect(await works(() => pb('ensure "a" is "b"'))).toBe(false);
  });
  expect(after).toBe(1);
  expect(await page.title()).toBe('1');
  expect(resolve('{{clean}}')).toBe(true);
  expect(resolve('{{tried.$error.message}}')).toContain('expected "a" to be "b"');
  await pb('verify: try: ensure "a" is "b"');
  expect(test.info().errors).toHaveLength(0);
  // What is only verified goes on, and its name says why, the first of several.
  await pb('verify as "check":', async () => {
    await pb('ensure "a" is "b"');
    await pb('ensure "c" is "d"');
    after++;
  });
  expect(after).toBe(2);
  expect(resolve('{{check}}')).toBe(false);
  expect(resolve('{{check.$error.message}}')).toMatch(/^expected "a" to be "b"[^]* \\(and 1 more soft failure\\)$/);
  expect(resolve('{{check.$error.soft}}')).toBe(true);
  await pb('verify "a" is "b"', { name: 'named' });
  expect(resolve('{{named.$error.message}}')).toContain('expected "a" to be "b"');
  // Passed the next time, it says nothing of the time before.
  await pb('ensure "a" is "a"', { name: 'named' });
  expect(resolve('{{named.$error}}')).toBeFalsy();
  expect(test.info().errors).toHaveLength(3);
  await pb('pass the test anyway');
});

test('a soft failure is told of what it is in, and of nothing that goes on beside it', async () => {
  const told = (name) => [resolve('{{' + name + '.$status}}'), resolve('{{' + name + '.$error.message}}')?.split('\\n')[0]];
  await pb('run "Export" in the background');
  await pb('run "Export" in the background as "second"');
  await pb('verify "a" is "b"');
  await pb('ensure the "Export" Step is running');
  await pb('wait for the "Export" Step');
  await pb('wait for the "second" Step, then ensure the "Export" Step is passed');
  expect(told('second')).toEqual(['passed', undefined]);
  await pb('run "Checks" as "checks"');
  expect(told('checks')).toEqual(['soft-failed', 'expected "c" to be "d"']);
  // One in the background answers for itself.
  await pb('run "Leaves one" as "leaves"');
  expect(told('leaves')).toEqual(['passed', undefined]);
  await expect(pb('wait for the "Checks" Step')).rejects.toThrow(/"Checks" failed in the background: expected "c" to be "d"/);
  // A step kept for the run too.
  await pb('log "x", then verify "e" is "f"', { name: 'kept', reuse: 'run' });
  expect(told('kept')).toEqual(['soft-failed', 'expected "e" to be "f"']);
  expect(test.info().errors).toHaveLength(4);
  await pb('pass the test anyway');
});

test('passed anyway, its soft failure before it kept', async () => {
  await verify('Nice to have', () => pb('ensure "a" is "b"'));
  await pb('pass the test anyway');
});
`;

test('a line leads its nested steps to where it ends', async (t) => {
  const dir = freshProject(t, {
    'playwright.config.ts':
      "import { defineConfig } from 'playblocks';\nexport default defineConfig({ workers: 1 });\n",
    'tests/lineend.spec.ts': SPEC,
  });
  // The app is a recorded window (a tree of UI Automation), so this runs on every machine.
  const window = join(REPO, 'src', 'driver-windows', 'fixtures', 'orders.uia.json');
  const s = await runTests(dir, {}, { ...process.env, PLAYBLOCKS_UIA_FIXTURE: window });
  assert.deepEqual([s.passed, s.failed, s.flaky], [9, 0, 0], JSON.stringify(s.failures, null, 1));
});
