// The conditions a whenever line can wait for that the other tests do not, a mode word over a whole
// line, every way a test, a flow or a named step can end, the page's clock, and pictures.
import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { afterTest, data, flow, log, pb, profile, resolve, test, trackedValues, verify } from 'playblocks';

test('whenever every so long, and whenever a signal shows on the page', async ({ page }) => {
  await page.setContent('<button onclick="out.textContent = \'Sold out\'">Buy</button><p id="out">In stock</p>');
  const t0 = Date.now();
  await pb('whenever every 300 milliseconds, track "{{$uuid()}}" under "beat"', async () => {
    for (let i = 0; i < 5; i++) await pb('wait for 200 milliseconds');
  });
  // More than one beat, and never more than one each 300 milliseconds.
  expect(trackedValues('beat').length).toBeGreaterThan(1);
  expect(trackedValues('beat').length).toBeLessThanOrEqual((Date.now() - t0) / 300 + 1);
  // What the signal looks for is defined in the project's profile (profiles/default/profile.ts).
  await pb('whenever the "sold-out" signal shows, save "ran out" to the test as "shelf" once', async () => {
    await pb('ensure the "In stock" Text is visible');
    expect(data.has('shelf')).toBe(false);
    await pb('click the "Buy" Button');
  });
  expect(data.get('shelf')).toBe('ran out');
});

test('a mode word with a colon holds for the rest of the line', async ({ page }) => {
  await page.setContent('<button onclick="out.textContent = \'saved\'">Save</button><p id="out"></p>');
  profile({ waitTime: 500 });
  await pb('try as "saving": click the "Missing" Button, then click the "Save" Button');
  // The first step failed, so the rest of the line was given up, and the test goes on.
  await expect(pb('ensure the "saved" Text is visible', { timeout: 300 })).rejects.toThrow();
  await pb('try as "saving": click the "Save" Button, then ensure the "saved" Text is visible');
  await pb('ensure the "saved" Text is visible');
});

const reserve = flow('Reserve a seat', { inputs: { left: { kind: 'text' } } }, async () => {
  await pb('if "{{left}}" is "0" then fail this flow with "no seat left"');
  return 'reserved';
});

test('fail this flow: the flow ends there, failed, and says why', async () => {
  expect(await reserve({ left: '2' })).toBe('reserved');
  await expect(reserve({ left: '0' })).rejects.toThrow(/no seat left/);
});

const browse = flow('Look round', async () => {
  await pb('soft-fail this flow with "nothing to see"');
  await pb('save "went on" to the test as "after"');
});

test.describe.serial('soft endings: the test goes on and ends failed', () => {
  // What each test noted: one that is expected to fail cannot check it itself.
  const noted: string[] = [];

  test.fail('soft-fail this flow, and a named step', async () => {
    await browse({});
    noted.push(data.has('after') ? 'the flow went on' : 'the flow ended');
    await log(
      'Compare',
      async () => {
        await pb('soft-fail the "Compare" Step because "one price is off"');
        noted.push('the step went on');
      },
      { type: 'container' },
    );
    noted.push('the test went on');
  });

  test.fail('soft-fail the test: no step after it runs', async () => {
    await pb('soft-fail the test with "stock data missing"');
    await pb('track "a step" under "after the end"');
  });

  test('what ran after each', () => {
    expect(noted).toEqual(['the flow ended', 'the test went on']);
    expect(trackedValues('after the end')).toEqual([]);
  });
});

test.describe.serial('the end of a test and its cleanup', () => {
  const cleaned: string[] = [];

  test.fail('a test that fails cleans up', async () => {
    afterTest('put it back', () => {
      cleaned.push('with');
    });
    await pb('fail the test with "stopped"');
  });

  test.fail('a test that fails without cleanup leaves things as they are', async () => {
    afterTest('put it back', () => {
      cleaned.push('without');
    });
    await pb('fail the test without cleanup');
  });

  test('only the first was cleaned up', () => {
    expect(cleaned).toEqual(['with']);
  });
});

test("the page's clock: a minute, a day, paused and running again", async ({ page }) => {
  // The page's clock is a script in the page's own world: this test says it may go that far.
  profile({ level: 'page' });
  await page.setContent(
    '<button onclick="out.textContent = new Date().toISOString().slice(0, 16)">Now</button><p id="out"></p>',
  );
  await pb('set the Clock to "2026-01-01T09:00:00Z", then advance the Clock by 1 minute');
  await pb('click the "Now" Button, then ensure the "2026-01-01T09:01" Text is visible');
  await pb('advance the Clock by 1 day');
  await pb('click the "Now" Button, then ensure the "2026-01-02T09:01" Text is visible');
  const time = () => page.evaluate(() => Date.now());
  await pb('pause the Clock at "2026-01-02T10:00:00Z"');
  const stopped = await time();
  await page.waitForTimeout(300);
  expect(await time()).toBe(stopped);
  await pb('resume the Clock');
  await page.waitForTimeout(300);
  expect(await time()).toBeGreaterThan(stopped);
});

test('a picture with room around it, and a page like the one kept', async ({ page }, info) => {
  await page.setContent('<div style="height: 60px"></div><section aria-label="Total" style="width: 200px; height: 80px"><h2>Total $5</h2></section>');
  const size = () => {
    const png = info.attachments.filter((a) => a.contentType === 'image/png').at(-1)!;
    const bytes = png.body ?? readFileSync(png.path!);
    return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
  };
  await pb('take a screenshot of the "Total" Section');
  const [w, h] = size();
  await pb('take a screenshot of the "Total" Section reaching 10 pixels around it');
  const [wide, high] = size();
  // Room on the right and below; the left edge of the page leaves less than 10 pixels there.
  expect(wide! - w!).toBeGreaterThanOrEqual(10);
  expect(high! - h!).toBe(20);
  // The first check of a Frozen Page keeps it; the next compares.
  await pb('ensure the "Total 68" Frozen Page is alike');
  await pb('ensure the "Total 68" Frozen Page is alike');
  // What a page means is its controls and its key text: a heading that says another price is another page.
  await page.locator('h2').evaluate((e) => (e.textContent = 'Total $6'));
  await expect(pb('ensure the "Total 68" Frozen Page is alike')).rejects.toThrow(/heading "Total \$6"/);
  await page.setContent('<h1>Error</h1>');
  await expect(pb('ensure the "Total 68" Frozen Page is alike')).rejects.toThrow();
});

const count = flow('Slow count', async () => {
  await new Promise((r) => setTimeout(r, 500));
});
test('a named step is running, then passed', async ({ page }) => {
  void page;
  void count;
  await pb('run "Slow count" in the background');
  await pb('ensure the "Slow count" Step is running', { timeout: 200 });
  await pb('wait for the "Slow count" Step that is finished');
  await pb('ensure the "Slow count" Step is passed', { timeout: 1000 });
});

test('pass the test anyway: passed, though a check failed softly before', async () => {
  await verify('Nice to have', () => pb('ensure "a" is "b"'));
  await pb('pass the test anyway');
});

test('the other tab: from the first of two to the second', async ({ page, context }) => {
  await page.goto('data:text/html,<title>First</title><p>one</p>');
  const second = await context.newPage();
  await second.goto('data:text/html,<title>Second</title><p>two</p>');
  await pb('switch to the 1st Tab, then switch to the other Tab');
  await pb('ensure the title is "Second"');
  // It is closed from the first tab, which stays.
  await pb('switch to the 1st Tab, then close the other Tab, then ensure the title is "First"');
  expect(context.pages()).toHaveLength(1);
});

test('the name after a mode word tells how the line went, and how the steps under it went', async () => {
  await pb('try as "trying": ensure "a" is "b"');
  expect(resolve('{{trying}}')).toBe(false);
  await pb('try as "trying":', async () => {
    await pb('ensure "a" is "a"');
  });
  expect(resolve('{{trying}}')).toBe(true);
});
