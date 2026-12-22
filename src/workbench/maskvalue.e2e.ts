// "Mask this value" on a value in a step: the step uses the value as it is, and the run's record shows
// stars. The colours of a step come from the role sheet, on the canvas and in the Blocks tab alike.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers, runTests } from '../config/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { expect, pb, test } from 'playblocks';

test('sign in', async ({ page }) => {
  await page.setContent('<label>Password <input id="p"></label><label>Name <input id="n"></label>');
  await pb('save "ada-l" as "login"');
  await pb('enter "hunter2-pw" into the "Password" Textbox');
  await pb('enter "{{login}}" into the "Name" Textbox');
  await pb('ensure "{{true}}" is "{{true}}"');
  expect(await page.locator('#p').inputValue()).toBe('hunter2-pw');
  expect(await page.locator('#n').inputValue()).toBe('ada-l');
});
`;

async function open(t: TestContext, spec = SPEC): Promise<{ dir: string; page: Page }> {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'p.spec.ts': spec });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=p.spec.ts`);
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  return { dir, page };
}
/** Right-click a value, as written, and give the menu's masking item, if it has one. */
async function menuOf(page: Page, value: string) {
  const id = await page.evaluate((v) => {
    const ws = (window as any).pbWorkspace;
    const b = ws.getAllBlocks(false).find((x: any) => x.type === 'sb_value' && x.value_() === v);
    ws.centerOnBlock(b.id);
    return b.id as string;
  }, value);
  await page.waitForTimeout(300);
  const at = await page.evaluate((i) => {
    const path = document.querySelector(`g[data-id="${CSS.escape(i)}"] > .blocklyPath`)!;
    const r = path.getBoundingClientRect();
    return { x: r.left + 3, y: r.top + r.height / 2 };
  }, id);
  await page.mouse.click(at.x, at.y, { button: 'right' });
  await page.waitForSelector('.blocklyContextMenu');
  return page.locator('.blocklyContextMenu .blocklyMenuItem').filter({ hasText: /ask(ing)? this value/ });
}
const values = (page: Page) =>
  page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'sb_value')
      .map((b: any) => b.value_()),
  );
const has = (page: Page, value: string) =>
  page.waitForFunction(
    (v) =>
      (window as any).pbWorkspace
        .getAllBlocks(false)
        .some((b: any) => b.type === 'sb_value' && b.value_() === v),
    value,
  );

test('a value is masked from its menu: the file, the run and the record follow, and it is shown again as it was', async (t) => {
  const { dir, page } = await open(t);
  await (await menuOf(page, '"hunter2-pw"')).click();
  await has(page, '{{$mask("hunter2-pw")}}');
  await (await menuOf(page, '"{{login}}"')).click();
  await has(page, '"{{$mask(login)}}"');
  // Masked values are drawn as secrets are.
  assert.equal(
    await page.locator('g.sb-value[data-pb-style="secret"], g.sb-chip[data-pb-style="secret"]').count(),
    4,
  );
  // True and false have nothing to mask.
  assert.equal(await (await menuOf(page, '"{{true}}"')).count(), 0);
  await page.keyboard.press('Escape');
  await page.click('#save');
  await page.waitForFunction(() => /Saved/i.test(document.querySelector('#status')?.textContent ?? ''));
  const text = readFileSync(join(dir, 'p.spec.ts'), 'utf8');
  assert.match(text, /pb\('enter \{\{\$mask\("hunter2-pw"\)\}\} into the "Password" Textbox'\)/);
  assert.match(text, /pb\('enter "\{\{\$mask\(login\)\}\}" into the "Name" Textbox'\)/);
  // The run types the value as it is, and its record holds stars.
  assert.equal((await runTests(dir, {})).passed, 1);
  const results = join(dir, 'playblocks-results');
  const records = readdirSync(results, { recursive: true, encoding: 'utf8' }).filter((f) =>
    f.endsWith('record.json'),
  );
  assert.equal(records.length, 1, records.join());
  const record = readFileSync(join(results, records[0]), 'utf8');
  assert.doesNotMatch(record, /hunter2-pw/);
  assert.match(record, /\*{6}/);
  // Shown again: each value as it was written.
  for (const [masked, shown] of [
    ['{{$mask("hunter2-pw")}}', '"hunter2-pw"'],
    ['"{{$mask(login)}}"', '"{{login}}"'],
  ]) {
    const item = await menuOf(page, masked);
    assert.match((await item.textContent()) ?? '', /Stop masking this value/);
    await item.click();
    await has(page, shown);
  }
  assert.ok(!(await values(page)).some((v: string) => v.includes('$mask')));
});

test('the menu waits for the grammar: an offer it refuses is greyed the first time too', async (t) => {
  const { page } = await open(t);
  // The grammar answers late, so the click that selects a value is over long before.
  let late = 500;
  await page.route('**/invoke', async (route) => {
    if (route.request().postData()?.includes('"sentence.read"'))
      await new Promise((r) => setTimeout(r, late));
    await route.continue();
  });
  // A name is no place for a function, a value is.
  const name = await menuOf(page, '"login"');
  assert.equal(await name.count(), 1);
  assert.match((await name.getAttribute('class')) ?? '', /blocklyMenuItemDisabled/);
  await page.keyboard.press('Escape');
  const value = await menuOf(page, '"ada-l"');
  assert.doesNotMatch((await value.getAttribute('class')) ?? '', /blocklyMenuItemDisabled/);
  await page.keyboard.press('Escape');
  // A verb's menu too: the click that selects the phrase opens it, with what does not fit apart.
  await page.locator('g.sb-verb', { hasText: 'enter' }).first().click();
  const items = page.locator('.blocklyDropDownDiv .blocklyMenuItem');
  await items.first().waitFor();
  const labels = (await items.allTextContents()).map((x) => x.trim());
  const apart = labels.findIndex((x) => /not here/.test(x));
  assert.ok(apart > 0, labels.join());
  assert.ok(
    labels.slice(apart + 1).some((x) => /^⊘ click/.test(x)),
    labels.join(),
  );
  await page.keyboard.press('Escape');
  // Later than a menu waits: no other verb is shown as if it fitted, and the answer comes into the open menu.
  late = 3500;
  await page.locator('g.sb-verb', { hasText: 'save' }).first().click();
  await items.first().waitFor();
  const early = (await items.allTextContents()).map((x) => x.trim());
  assert.match(early[1] ?? '', /still being read/, early.slice(0, 4).join());
  assert.ok(
    early.slice(2).every((x) => x.startsWith('…')),
    early.join(),
  );
  await items.filter({ hasText: /not here/ }).waitFor({ timeout: 8000 });
  assert.ok((await items.allTextContents()).some((x) => /^⊘ /.test(x.trim())));
});

test('a text with a reference, a quote or a backslash in it is masked and shown again as it was', async (t) => {
  const texts = ['"A {{memo}} b"', '"{{env:TOKEN}}"', '"{{run,test:pw}}"', '"pa\\"ss"', '"C:\\temp"'];
  const { dir, page } = await open(
    t,
    `import { pb, test } from 'playblocks';\n\ntest('texts', async () => {\n${texts
      .map((x, i) => `  await pb(${JSON.stringify(`save ${x} as "v${i}"`)});\n`)
      .join('')}});\n`,
  );
  for (const x of texts) {
    await (await menuOf(page, x)).click();
    await page.waitForFunction(
      (v) =>
        !(window as any).pbWorkspace
          .getAllBlocks(false)
          .some((b: any) => b.type === 'sb_value' && b.value_() === v),
      x,
    );
  }
  const masked = (await values(page)).filter((v: string) => v.includes('$mask'));
  assert.equal(masked.length, texts.length, masked.join());
  assert.ok(masked.includes('{{$mask("pa\\"ss")}}'), masked.join());
  // Each is one chip, drawn as a secret, whatever its text holds.
  await page.waitForFunction(
    (n) => document.querySelectorAll('g.sb-chip[data-pb-style="secret"]').length === n,
    texts.length,
  );
  await page.click('#save');
  await page.waitForFunction(() => /Saved/i.test(document.querySelector('#status')?.textContent ?? ''));
  assert.equal(readFileSync(join(dir, 'p.spec.ts'), 'utf8').match(/\$mask\(/g)?.length, texts.length);
  for (const [i, v] of masked.entries()) {
    const item = await menuOf(page, v);
    assert.match((await item.textContent()) ?? '', /Stop masking this value/, v);
    await item.click();
    await has(page, texts[i]);
  }
  assert.deepEqual(
    (await values(page)).filter((v: string) => !/^"v\d"$/.test(v)),
    texts,
  );
});

test("a step's blocks and the Blocks tab take one colour from the role sheet", async (t) => {
  const { page } = await open(t);
  // A verb of the Blocks tab, the action block and the paint of an action on the canvas.
  await page.fill('#pf-find', 'click');
  const leaf = page.locator(`#profile-editor li.pf-leaf.block[data-path$='"verb","click"]']`);
  await leaf.waitFor();
  const colours = await page.evaluate(() => {
    const at = (sel: string) => getComputedStyle(document.querySelector(sel)!).getPropertyValue('--c').trim();
    const block = (type: string) =>
      (window as any).pbWorkspace
        .getAllBlocks(false)
        .find((b: any) => b.type === type)
        .getColour();
    const role = (window as any).pbRole;
    return {
      action: [role('action'), at('g.sb-do:not(.sb-r-rest)'), block('sb_do')],
      check: [role('check'), at('g.sb-check'), block('sb_check')],
      line: [role('step-line'), at('g.sb-line'), block('pb_line')],
      value: [role('value'), at('g.sb-value:not(.sb-v-ref)'), block('sb_value')],
    };
  });
  for (const [name, [role, ...drawn]] of Object.entries(colours)) {
    assert.match(role, /^#[0-9a-f]{6}$/, name);
    for (const c of drawn) assert.equal(c, role, `${name}: ${JSON.stringify(colours)}`);
  }
  assert.match((await leaf.getAttribute('style')) ?? '', new RegExp(`--leaf:\\s*${colours.action[0]}`));
});
