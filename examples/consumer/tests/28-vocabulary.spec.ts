// The built-in step vocabulary, in human mode and in full mode (moved from PlayBlocks' own
// steps.e2e.ts, Dan 2026-12-03): every test runs once per mode, on the demo site's vocabulary page.
import { expect } from '@playwright/test';
import { data, defineStep, locateQuery, pb, registerCategory, settings, test } from 'playblocks';

registerCategory('Row Action', { query: 'the "Orders" Table >> role=button AND NOT text=Delete' });

defineStep(/greet "(.+)"/, async ({ page }, who) => {
  await page.evaluate((w) => {
    document.getElementById('out')!.textContent = `hello ${w}`;
  }, who);
});

for (const mode of ['human', 'full'] as const) {
  test.describe(`${mode} mode`, () => {
    test.use({ playblocksMode: mode });

    test.beforeEach(async ({ page }) => {
      void page;
      await pb('navigate to the "Vocabulary" Page');
    });

    test('navigation and page checks', async () => {
      await pb('ensure the title is "PB Test Site"');
      await pb('ensure the title contains "Test"');
      await pb('ensure the url contains "vocab.html"');
      await pb('ensure the "Shop" Heading is visible');
      await pb('verify the "Tooltip shown" Text is hidden');
    });

    test('typing: enter, overwrite, clear, values, keys', async () => {
      await pb('enter "Ava" into the "Name" Textbox');
      await pb('enter " Lee" into the "Name" Textbox');
      await pb('ensure the "Name" Textbox is "Ava Lee"');
      await pb('set the "Name" Textbox to "Bo"');
      await pb('ensure the "Name" Textbox is "Bo"');
      await pb('clear the "Name" Textbox');
      await pb('ensure the "Name" Textbox is ""');
      await pb('enter "a@b.c" into the "Email address" Textbox');
      await pb('ensure the "Email address" Textbox is "a@b.c"');
      await pb('enter "pens" into the "Search" Textbox');
      await pb('press "Enter" on the "Search" Textbox');
      await pb('ensure the "searched: pens" Text is visible');
      await pb('click the "Name" Textbox');
      await pb('ensure the "Name" Textbox is focused');
      await pb('press "Tab"');
      await pb('ensure the "Email address" Textbox is focused');
    });

    test('select, check, uncheck', async () => {
      await pb('select "Blue" from the "Color" Dropdown');
      await pb('ensure the "Color" Dropdown is "Blue"');
      await pb('click the "Terms" Checkbox');
      await pb('click the "News" Checkbox');
      await pb('ensure the "Terms" Checkbox is checked');
      await pb('ensure the "News" Checkbox is unchecked');
      await pb('ensure the checked "Terms" Checkbox is visible');
    });

    test('ordinals, context, and states', async () => {
      await pb('click the 2nd "View" Button');
      await pb('ensure the "view B2" Text is visible');
      await pb('click the "View" Button near the "A1" Element');
      await pb('ensure the "view A1" Text is visible');
      await pb('click the "View" Button after the "B2" Element');
      await pb('ensure the "view B2" Text is visible');
      await pb('click the last "View" Button in the "Orders" Table');
      await pb('click the "Save" Button in the "Profile" Form');
      await pb('ensure the "saved" Text is visible');
      await pb('ensure the "Locked" Button is disabled');
      await pb('ensure the "Save" Button is enabled');
      await pb('click the Button containing "Sav"');
    });

    test('queries: AND, OR, NOT, >>, colour, query categories', async ({ page }) => {
      await expect(locateQuery('role=button[name="View"] AND NOT the "Orders" Table >> role=button')).toHaveCount(0);
      await expect(locateQuery('the "Orders" Table >> role=button[name="View"]')).toHaveCount(2);
      await expect(locateQuery('role=button[name="Save"] OR role=button[name="Locked"]')).toHaveCount(2);
      await expect(locateQuery('role=button AND NOT css=[disabled] AND text=Locked')).toHaveCount(0);
      await expect(locateQuery('css=p >> css=span AND fg~#c62828<5')).toHaveCount(1);
      await expect(locateQuery('css=#total AND fg~blue<5')).toHaveCount(0);
      await pb('click the 2nd "View" Row Action');
      await pb('ensure the "view B2" Text is visible');
      void page;
    });

    test('mouse: double click, right click, hover', async () => {
      await pb('double-click the "Twice" Button');
      await pb('ensure the "twice done" Text is visible');
      await pb('right-click the "Context" Button');
      await pb('ensure the "context menu" Text is visible');
      await pb('hover over the "Hover me" Button');
      await pb('ensure the "Tooltip shown" Text is visible');
    });

    test('collapsed content: a step does not open it on its own, unless the setting allows it', async () => {
      // Opening a section is the test's to say (Dan, 2026-12-05 22:14): the step names what opens it.
      await expect(pb('click the "Hidden gem" Button', { timeout: 2000 })).rejects.toThrow(
        /closed section: a person would first click the "More" Text/,
      );
      await pb('click the "More" Text, then click the "Hidden gem" Button');
      await pb('ensure the "gem found" Text is visible');
      // Allowed for a block: steps open what is needed on their own, as before.
      settings({ reveal: { expand: true } });
      await pb('click the "Panel action" Button');
      await pb('ensure the "panel done" Text is visible');
    });

    test('scrolling', async ({ page }) => {
      await pb('scroll to the "Bottom" Button');
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(500);
      await pb('click the "Bottom" Button');
      await pb('scroll up by 5000');
      await pb('scroll down by 200');
      await pb('ensure the "bottom reached" Text is visible');
    });

    test('attach and wait', async () => {
      await pb('attach a new "note.txt" File containing "hello" to the "Upload" Button');
      await pb('ensure the "file: note.txt" Text is visible');
      await pb('click the "Finish" Button');
      await pb('until the "Done" Text is not displayed then wait for 1 second');
      await pb('wait for 100 milliseconds');
      await pb('wait for the "Shop" Heading');
    });

    test('save, templates, chains, it, and custom steps', async () => {
      const total = await pb('save the "$12.50" Text as "total"');
      expect(total).toBe('$12.50');
      expect(data.get('total')).toBe('$12.50');
      await pb('enter "{{total}}" into the "Name" Textbox');
      await pb('ensure the "Name" Textbox is "$12.50"');
      await pb('save "Ada" as "who"');
      await pb('click the "Name" Textbox, then clear it and enter "{{who}}" into it');
      await pb('ensure the "Name" Textbox is "Ada"');
      await pb('greet "{{who}}"');
      await pb('ensure the "hello Ada" Text is visible');
    });
  });
}

// Read through the public run output (playblocks-results/), as any project can: the report shows
// the sentence as the step title, steps carry stable keys, and a project step names the
// definition that ran it. The tests above ran first in this file (tests in a file run in order).
test('run records keep each sentence, its plan, and stable keys', async () => {
  const { existsSync, readdirSync, readFileSync } = await import('node:fs');
  const { join } = await import('node:path');
  type St = { title: string; id?: string; def?: string };
  type Rec = { steps: St[]; events: { type: string; sentence?: string }[] };
  const find = (): Rec | undefined => {
    const root = 'playblocks-results';
    if (!existsSync(root)) return undefined;
    // This run's own launch only (R14-4, R15-1): an older run's records prove nothing, and with
    // records off there is no launch of this run to read.
    const own = process.env.PLAYBLOCKS_LAUNCH_ID;
    const launches = own ? [own].filter((d) => existsSync(join(root, d))) : [];
    for (const l of launches.slice(0, 1))
      for (const d of readdirSync(join(root, l))) {
        const f = join(root, l, d, 'record.json');
        if (!existsSync(f)) continue;
        const r = JSON.parse(readFileSync(f, 'utf8')) as Rec;
        if (r.steps?.some((s) => s.title === 'greet "{{who}}"')) return r;
      }
    return undefined;
  };
  let r: Rec | undefined;
  for (let i = 0; i < 50 && !r && process.env.PLAYBLOCKS_LAUNCH_ID; i++) {
    r = find();
    if (!r) await new Promise((ok) => setTimeout(ok, 200));
  }
  expect(
    r,
    existsSync('playblocks-results') && process.env.PLAYBLOCKS_LAUNCH_ID
      ? 'a record of the "save, templates" test'
      : 'no playblocks-results folder: PlayBlocks records are off (a --reporter on the command line replaces the config\'s; add playblocks/reporter)',
  ).toBeTruthy();
  expect(r!.steps.some((s) => s.title === 'save the "$12.50" Text as "total"')).toBe(true);
  const greet = r!.steps.find((s) => s.title === 'greet "{{who}}"')!;
  expect(greet.id).toMatch(/^tests\/28-vocabulary\.spec\.ts:\d+:[0-9a-f]{12}$/);
  expect(greet.def).toMatch(/^[0-9a-f]{12}$/);
  expect(r!.steps.every((s) => s.title === 'greet "{{who}}"' || !s.def)).toBe(true);
  expect(
    r!.events.some((e) => e.type === 'plan' && e.sentence?.startsWith('click the "Name" Textbox, then')),
  ).toBe(true);
});
