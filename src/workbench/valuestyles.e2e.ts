// The value-style dictionary on value blocks: a reference chip shows where its value comes from and
// whether it can change. External references (into another file) are dashed with ↗; properties fixed
// when a browser opens are dotted, and setting one later is flagged on its step. The value picker opens
// on a chip.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { shot } from '../driver-browser/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const SPEC = `import { test, pb } from 'playblocks';

test('p', async ({ page }) => {
  await pb('open a new Browser having "Device" set to "iPhone 13" and "Time zone" set to "Asia/Tokyo" as "Tokyo"');
  await pb('set the Browser\\'s "Time zone" setting to "Europe/Paris"');
  await pb('set the Browser\\'s "Screen size" setting to "375x812"');
  await pb('save "qa" kept constant as "env"');
  await pb('ensure "{{env}}" is "qa"');
  await pb('ensure "{{users.ada.email}}" is "{{$INITIATOR.user}}"');
  await pb('ensure "{{$BROWSER.tab.title}}" is "x"');
});
`;

test('pills are styled by where their value comes from', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': SPEC,
    'data/users.yaml': 'ada:\n  email: ada@example.com\n',
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await page.click('[data-file="p.spec.ts"]');
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('g.sb-chip[data-pb-style="external"]')].some((g) =>
      /↗/.test(g.textContent ?? ''),
    ),
  );
  const styles = (await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(false)
      .filter((b: any) => b.type === 'sb_value')
      .flatMap((b: any) => {
        const chips = b.inputList
          .flatMap((i: any) => i.fieldRow)
          .filter((f: any) => /^R\d+$/.test(f.name ?? '') && f.style_ && f.style_ !== 'normal')
          .map((f: any) => `${f.style_}: ${f.getSvgRoot()?.textContent?.replace(/\u00a0/g, ' ')}`);
        return b.fixed_ ? [`fixed: ${b.text_}`, ...chips] : chips;
      }),
  )) as string[];
  for (const want of [
    /^fixed: Device$/,
    /^fixed: iPhone 13$/,
    /^fixed: Time zone$/,
    /^constant: ◇ env$/,
    /^external: ↗ users\.ada\.email$/,
    /^run-constant: ◆ \$INITIATOR\.user$/,
    /^live: ∿ \$BROWSER\.tab\.title$/,
  ])
    assert.ok(
      styles.some((s) => want.test(s)),
      `${want} in ${JSON.stringify(styles)}`,
    );
  // Screen size can change on an open browser: not fixed.
  assert.ok(!styles.some((s) => /Screen size/.test(s)));
  // Setting a fixed property later is flagged on its step.
  const warned = await page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(false)
      .filter((b: any) => b.type === 'pb_line')
      .map((b: any) => {
        const B = (window as any).Blockly;
        return String(b.getIcon?.(B.icons?.IconType?.WARNING)?.getText?.() ?? '');
      })
      .filter((x: string) => /fixed when a browser opens/.test(x)),
  );
  assert.deepEqual(warned.length, 1);
  assert.match(warned[0], /"Time zone"/);
  assert.equal(await page.locator('#value-styles-list li').count(), 7);
  // The value picker opens on a chip, and what it writes goes into the value.
  await page.evaluate(() => {
    const v = (window as any).pbWorkspace
      .getAllBlocks(false)
      .find((b: any) => b.type === 'sb_value' && /users\.ada\.email/.test(b.value_()));
    v.pickRef_(v.cut_.segs.findIndex((x: any) => x.t === 'ref'));
  });
  await page.waitForSelector('#pill-magnifier:not([hidden]) #pill-def');
  await page.fill('#pill-def', 'nobody@example.com');
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(false)
      .some((b: any) => b.type === 'sb_value' && /\$default\(users\.ada\.email/.test(b.value_())),
  );
  await shot(page, { path: process.env.PB_SHOT ?? '/tmp/valuestyles.png' });
});

test('a reference that cannot be read is marked where it stands, with what is wrong, until it reads', async (t) => {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'p.spec.ts': `import { test, pb } from 'playblocks';

test('p', async () => {
  await pb('save "Ada" as "who"');
  await pb('save "{{who | upper}} {{who}}" as "a"');
  await pb('save {{env:HOME | upper}} as "b"');
});
`,
  });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  t.after(() => page.close());
  await page.goto(`${wb.url}&file=p.spec.ts`);
  await page.waitForSelector('body[data-opened="p.spec.ts"]');
  const marked = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('g.sb-chip[data-pb-unread]')].map((g) =>
        (g.textContent ?? '').replace(/\u00a0/g, ' '),
      ),
    );
  await page.waitForFunction(() => document.querySelectorAll('g.sb-chip[data-pb-unread]').length === 2);
  assert.deepEqual((await marked()).sort(), ['env:HOME | upper', 'who | upper']);
  // The chip and the line say why, and what to write.
  const says = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const value = ws.getAllBlocks(false).find((b: any) => b.type === 'sb_value' && /env/.test(b.value_()));
    const line = ws.getAllBlocks(false).find((b: any) => b.hints_?.some((h: any) => /env/.test(h.message)));
    return { chip: value.getField('R0').getTooltip(), line: line.hints_.find((h: any) => h.refs).message };
  });
  assert.match(says.chip, /as in \{\{env:\$uppercase\(HOME\)\}\}/);
  assert.equal(says.line, says.chip);
  await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const value = ws.getAllBlocks(false).find((b: any) => b.type === 'sb_value' && /env/.test(b.value_()));
    value.setValue_('{{env:$uppercase(HOME)}}');
  });
  await page.waitForFunction(() => document.querySelectorAll('g.sb-chip[data-pb-unread]').length === 1);
  assert.deepEqual(await marked(), ['who | upper']);
});
