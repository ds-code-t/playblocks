// A line that sets a setting, on the canvas: the setting picked from a menu of those a line may set, the
// value from the choices it takes, the hint that says until when it holds, and the settings panel of a
// block below, which shows the value in force there with the line that gave it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { refusal } from '../settings/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { pb, test } from 'playblocks';

test('settings', async () => {
  await pb('set the "waitTime" setting to "10 seconds"');
  await pb('if "{{plan}}" is "gold", set the "stepPause" setting to 40');
  await pb("ensure the 'phrasePause' setting is 50");
  await pb('click the "Next" Button');
  for (const plan of ['gold', 'red']) {
    await pb('clear the "waitTime" setting');
  }
  await pb('in the "Orders" Section:', { profile: { waitTime: 7000 } }, async () => {
    await pb('set the "waitTime" setting to 8000');
    await pb('click the "Next" Button');
  });
  await pb('click the "Next" Button');
});
`;

/** Settings held, given by a profile, changed further down a loop, and in one of two branches. */
const PLACES = `import { log, pb, test } from 'playblocks';

test('places', async () => {
  await pb('in the "Orders" Section:', { profile: { waitTime: 7000, pin: 'waitTime' } }, async () => {
    await pb('set the "waitTime" setting to 8000');
    await pb('click the "Next" Button');
  });
  await log('using the "Slow" Profile', async () => {
    await pb('click the "Next" Button');
    await pb('set the "waitTime" setting to 5');
  }, { type: 'container', profile: 'Slow' });
  for (const plan of ['gold', 'red']) {
    await pb('click the "Next" Button');
    await pb('set the "waitTime" setting to 60');
  }
  if (plan) {
    await pb('set the "waitTime" setting to 70');
  } else {
    await pb('click the "Next" Button');
  }
});
`;
/** A line switched off, and one in a container that is. */
const OFF = `import { log, pb, test } from 'playblocks';

test('off', async () => {
  await pb('set the "waitTime" setting to 8', { skip: true });
  await pb('click the "Next" Button');
  await log('Part', async () => {
    await pb('set the "stepPause" setting to 5');
  }, { type: 'container', skip: true });
  await pb('click the "Next" Button');
  await pb('set the "stepPause" setting to 6');
});
`;
const SLOW = "import { profile } from 'playblocks';\n\nexport default profile({ waitTime: 1900 });\n";

async function open(t: TestContext, spec = SPEC): Promise<{ dir: string; page: Page }> {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': spec,
    'profiles/Slow/profile.ts': SLOW,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message));
  await page.goto(`${wb.url}&file=p.spec.ts`);
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  return { dir, page };
}

const lines = (page: Page) =>
  page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_line')
      .map((b: any) => b.sentence_()),
  );
const says = (page: Page, line: string) =>
  page.waitForFunction(
    (x) =>
      (window as any).pbWorkspace
        .getAllBlocks(false)
        .some((b: any) => b.type === 'pb_line' && b.sentence_() === x),
    line,
  );
/** Open the menu of a field of a line's block, the last of its kind there, and give what it offers. */
async function menu(page: Page, line: number, type: string, name: string): Promise<string[]> {
  // What the last pick draws anew is drawn a moment after it: a press before that is lost with the old field.
  await page.evaluate(() => new Promise((done) => setTimeout(done, 50)));
  const at = await page.evaluate(
    ([k, kind, field]) => {
      const line = (window as any).pbWorkspace.getAllBlocks(true).filter((b: any) => b.type === 'pb_line')[
        k!
      ];
      const lineOf = (b: any): any => (!b || b.type === 'pb_line' ? b : lineOf(b.getParent()));
      const f = line
        .getDescendants(true)
        .filter((b: any) => b.type === kind && lineOf(b) === line)
        .map((b: any) => b.getField(field))
        .filter(Boolean)
        .at(-1);
      const r = f.getSvgRoot().getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    },
    [line, type, name] as const,
  );
  await page.mouse.click(at.x, at.y);
  await page.locator('.blocklyDropDownDiv .blocklyMenuItem').first().waitFor();
  // A menu open before the grammar has answered says so, and takes the answer when it comes.
  await page.waitForFunction(
    () => !/still being read/.test(document.querySelector('.blocklyDropDownDiv')?.textContent ?? ''),
  );
  return page.locator('.blocklyDropDownDiv .blocklyMenuItem').allTextContents();
}
const pick = (page: Page, text: RegExp) =>
  page.locator('.blocklyDropDownDiv .blocklyMenuItem').filter({ hasText: text }).first().click();
const keyOf = (offered: string) => offered.trim().replace(/:.*/s, '');

test('a setting is picked from a menu of those a line may set, and its value from what it takes', async (t) => {
  const { dir, page } = await open(t);
  const offered = (await menu(page, 0, 'sb_query', 'SETTING')).filter((x) => !x.includes('──')).map(keyOf);
  assert.ok(
    offered.length > 40 && offered.includes('waitTime') && offered.includes('level'),
    offered.join(' '),
  );
  assert.deepEqual(
    offered.filter((k) => refusal(k, 'line')),
    [],
    'no setting is offered that a line cannot set',
  );
  // Each says what it is, in the settings panel's words.
  const about = page.locator('.blocklyDropDownDiv [title]').filter({ hasText: 'waitTime' }).first();
  assert.match((await about.getAttribute('title')) ?? '', /wait/i);
  await pick(page, /^\s*level:/);
  await says(page, 'set the "level" setting to "10 seconds"');
  // The value is one of the setting's own now.
  const levels = (await menu(page, 0, 'sb_value', 'T0')).map((x) => x.trim());
  assert.deepEqual(levels.sort(), ['10 seconds', 'anything', 'isolated', 'outside', 'page']);
  await pick(page, /^\s*page\s*$/);
  await says(page, 'set the "level" setting to "page"');
  // A number stands without quotes, and a choice picked in its place has them.
  await menu(page, 1, 'sb_query', 'SETTING');
  await pick(page, /^\s*canvasText:/);
  await says(page, 'if "{{plan}}" is "gold", set the "canvasText" setting to 40');
  assert.deepEqual(
    (await menu(page, 1, 'sb_value', 'T0')).map((x) => x.trim()),
    ['40', 'true', 'false'],
  );
  await pick(page, /^\s*true\s*$/);
  await says(page, 'if "{{plan}}" is "gold", set the "canvasText" setting to "true"');
  // Where a line only reads a setting, one that no line may set is offered as well.
  const read = (await menu(page, 2, 'sb_query', 'SETTING')).map(keyOf);
  assert.ok(read.includes('priority') && !offered.includes('priority'));
  await page.keyboard.press('Escape');
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')?.textContent ?? ''));
  assert.match(readFileSync(join(dir, 'p.spec.ts'), 'utf8'), /pb\('set the "level" setting to "page"'\);/);
  // A name in single quotes keeps them.
  assert.ok(
    readFileSync(join(dir, 'p.spec.ts'), 'utf8').includes(`pb("ensure the 'phrasePause' setting is 50");`),
  );
  assert.equal((await lines(page))[2], "ensure the 'phrasePause' setting is 50");
});

/** The hints on the lines that set a setting, line by line. */
const hints = (page: Page): Promise<string[][]> =>
  page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_line')
      .map((b: any) =>
        (b.hints_ ?? []).filter((h: any) => h.id === 'setting-from-here').map((h: any) => h.message),
      ),
  );
/** What the panel of a line's block shows of two settings while the block sets neither. */
async function panel(page: Page, line: number): Promise<(string | null)[]> {
  await page.evaluate((k) => {
    const all = (window as any).pbWorkspace.getAllBlocks(true).filter((b: any) => b.type === 'pb_line');
    (window as any).pbEditSettings(all[k]);
  }, line);
  await page.waitForSelector('#settings-dialog[open]');
  const row = (k: string) => page.getAttribute(`#settings-dialog [data-setting="${k}"]`, 'placeholder');
  return [await row('waitTime'), await row('stepPause')];
}
async function close(page: Page): Promise<void> {
  await page.click('#settings-dialog button[value="cancel"]');
  await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
}

test('the panel and the hint know a pin, a named profile, the pass before and the other branch', async (t) => {
  const { page } = await open(t, PLACES);
  await page.waitForFunction(() =>
    (window as any).pbWorkspace.getAllBlocks(false).some((b: any) => b.hints_?.length),
  );
  const said = await hints(page);
  assert.deepEqual(said[1], ['waitTime stays as it is: the block "in the "Orders" Section:" pins it.']);
  assert.match(said[4]![0]!, /^From here on waitTime is 5, to the end of the block around it\./);
  const shown: (string | null)[] = [];
  for (const line of [2, 3, 5, 8]) {
    shown.push((await panel(page, line))[0]!);
    await close(page);
  }
  assert.deepEqual(shown, [
    '7000 (the block "in the "Orders" Section:")',
    '1900 (the profile "Slow")',
    'unset; may be set to 60 by the line "set the "waitTime" setting to 60"',
    'unset; may be set to 60 by the line "set the "waitTime" setting to 60"',
  ]);
});

test('a line switched off, or in a block that is, sets nothing: neither the panel nor the hint counts it', async (t) => {
  const { page } = await open(t, OFF);
  await page.waitForFunction(() =>
    (window as any).pbWorkspace.getAllBlocks(false).some((b: any) => b.hints_?.length),
  );
  assert.deepEqual(
    (await hints(page)).map((x) => x.length),
    [0, 0, 0, 0, 1],
  );
  for (const line of [1, 3]) {
    assert.deepEqual(await panel(page, line), ['unset', '0 (default)']);
    await close(page);
  }
});

test('a line that sets a setting says until when, and the panel of a step below shows its value', async (t) => {
  const { dir, page } = await open(t);
  await page.waitForFunction(() =>
    (window as any).pbWorkspace.getAllBlocks(false).some((b: any) => b.hints_?.length),
  );
  const said = await hints(page);
  assert.deepEqual(
    said.map((x) => x.length),
    [1, 1, 0, 0, 0, 0, 1, 0, 0],
  );
  assert.match(said[6]![0]!, /to the end of the block "in the "Orders" Section:"/);
  assert.match(said[0]?.[0], /^From here on waitTime is 10 seconds, to the end of the test\./);
  // After the loop its line may have run. A line inside a block that sets the setting itself counts there alone.
  for (const after of [5, 8]) {
    assert.equal(
      (await panel(page, after))[0],
      '10 seconds (the line "set the "waitTime" setting to "10 seconds""); may be cleared by the line "clear the "waitTime" setting"',
    );
    await close(page);
  }
  assert.equal((await panel(page, 7))[0], '8000 (the line "set the "waitTime" setting to 8000")');
  await close(page);
  assert.deepEqual(await panel(page, 3), [
    '10 seconds (the line "set the "waitTime" setting to "10 seconds"")',
    '0 (default); may be set to 40 by the line "if "{{plan}}" is "gold", set the "stepPause" setting to 40"',
  ]);
  // A setting is given by a reference with the picker a step's value has, inside the panel.
  await page.click('[data-reference-switch="waitTime"]');
  await page.click('[data-pick-reference="waitTime"]');
  const picker = page.locator('#pill-magnifier');
  await picker.locator('#pill-value').fill('shop.wait');
  await picker.locator('#pill-def').fill('5000');
  const field = page.locator('[data-setting="waitTime"]');
  await page.waitForFunction(() =>
    /5000/.test(document.querySelector<HTMLInputElement>('[data-setting="waitTime"]')!.value),
  );
  const written = await field.inputValue();
  assert.equal(written, '{{$default(shop.wait, "5000")}}');
  // Esc closes the picker, not the panel.
  await page.keyboard.press('Escape');
  await picker.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#settings-dialog[open]').count(), 1);
  await page.click('#settings-ok');
  await page.waitForFunction(() => !document.querySelector('#settings-dialog')!.hasAttribute('open'));
  await page.click('#save');
  await page.waitForFunction(() => /^Saved/.test(document.querySelector('#status')?.textContent ?? ''));
  const file = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.ok(file.includes(`{ profile: { waitTime: '${written}' } }`), file);
});
