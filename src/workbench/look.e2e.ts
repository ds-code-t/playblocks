// The look of the step blocks: Blocks and Reading views, the step being edited in full, colour by role,
// the region of an if washed behind the phrases it guards and barred beside the steps under its colon,
// references as chips without braces or quotes (typed in, they split), names without their quotes, and
// a run's marks over the phrases. Real mouse clicks and keys.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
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

test('t', async () => {
  await pb('if the "Extra" Text is visible then save "b" as "picked":', async () => {
    await pb('wait for 1 second, then wait for 3 seconds');
  });
  await pb('enter "Hi {{user.name}}" into the "Name" Textbox');
  await pb('save it as "x"');
});
`;

const on = (page: Page, js: string) =>
  page.evaluate((src) => new Function('ws', `return ${src}`)((window as any).pbWorkspace), js);
const lines = (page: Page) =>
  on(page, `ws.getAllBlocks(true).filter((b) => b.type === 'pb_line').map((b) => b.sentence_())`);

test('Blocks and Reading, roles and regions, reference chips, run marks', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n', 'tests/a.spec.ts': SPEC });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${wb.url}&file=tests/a.spec.ts`);
  await page.waitForSelector('body[data-opened="tests/a.spec.ts"]');
  await page.waitForTimeout(500);

  // Blocks is the view a test opens in; Reading fades the blocks; the choice is the person's.
  const view = () =>
    page.evaluate(() => {
      const div = (window as any).pbWorkspace.getInjectionDiv();
      return {
        reading: div.classList.contains('pb-view-reading'),
        pressed: document.querySelector('#look-reading')!.getAttribute('aria-selected'),
      };
    });
  assert.deepEqual(await view(), { reading: false, pressed: 'false' });
  await page.click('#look-reading');
  assert.deepEqual(await view(), { reading: true, pressed: 'true' });

  // The step being edited shows in full: a click on one of its phrases lights its own blocks only.
  const grip = await on(
    page,
    `(() => { const r = ws.getAllBlocks(true).find((b) => b.type === 'pb_line' && /^enter/.test(b.sentence_())).getField('GRIP').getSvgRoot().getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
  );
  await page.mouse.click(grip.x, grip.y);
  await page.waitForTimeout(300);
  const full = await on(
    page,
    `ws.getAllBlocks(true).filter((b) => b.getSvgRoot()?.classList.contains('sb-full')).map((b) => b.type).sort()`,
  );
  assert.deepEqual(full, ['pb_line', 'sb_do', 'sb_query', 'sb_value']);

  // Colour by role: a thing takes its phrase's role (CSS keys on the phrase it sits in); a quiet
  // action (save, wait) is marked so; the guarded phrase and the steps under the colon carry the if.
  const roles = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const save = ws.getAllBlocks(true).find((b: any) => b.type === 'sb_do' && /^save/.test(b.toString()));
    const q = ws.getAllBlocks(true).find((b: any) => b.type === 'sb_query' && b.getParent().type === 'sb_if');
    const colour = getComputedStyle(q.getSvgRoot()).getPropertyValue('--c').trim();
    return {
      quiet: save.getSvgRoot().classList.contains('sb-r-rest'),
      conditionThing: colour,
      washes: [...document.querySelectorAll('.sb-wash')].map((r) => r.getAttribute('class')),
      bars: [...document.querySelectorAll('.sb-bracket')].map((r) => r.getAttribute('fill')),
      band: document.querySelectorAll('.sb-band').length,
    };
  });
  assert.equal(roles.quiet, true);
  assert.equal(roles.conditionThing, '#7c3aed');
  assert.ok(roles.washes.includes('sb-wash sb-wash-if'), JSON.stringify(roles.washes));
  assert.deepEqual(roles.bars, ['#8b5cf6']);
  assert.ok(roles.band >= 2);

  // A reference is a chip: its name without braces; the words around it without quotes.
  const chip = await on(
    page,
    `(() => { const v = ws.getAllBlocks(true).find((b) => b.type === 'sb_value' && /Hi/.test(b.value_())); return [v.getFieldValue('T0'), v.getFieldValue('R1'), v.getField('R1').getSvgRoot().classList.contains('sb-chip')]; })()`,
  );
  assert.deepEqual(chip, ['Hi ', 'user.name', true]);
  // A thing's name shows without its quotes; the line keeps them.
  assert.equal(
    await on(
      page,
      `ws.getAllBlocks(true).find((b) => b.type === 'sb_query' && b.getField('NAME')?.getValue() === '"Name"').getField('NAME').getText()`,
    ),
    'Name',
  );
  // Words typed with {{…}} in them split into a chip when the edit ends.
  const words = await on(
    page,
    `(() => { const r = ws.getAllBlocks(true).find((b) => b.type === 'sb_value' && /Hi/.test(b.value_())).getField('T0').getSvgRoot().getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`,
  );
  await page.mouse.click(words.x, words.y);
  await page.waitForTimeout(300);
  await page.keyboard.press('Control+a');
  await page.keyboard.type('Dear {{title}} ');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(500);
  assert.ok(
    (await lines(page)).includes('enter "Dear {{title}} {{user.name}}" into the "Name" Textbox'),
    JSON.stringify(await lines(page)),
  );
  assert.equal(
    await on(
      page,
      `ws.getAllBlocks(true).filter((b) => b.type === 'sb_value' && /Dear/.test(b.value_())).flatMap((b) => b.inputList[0].fieldRow).filter((f) => f.getSvgRoot().classList.contains('sb-chip')).length`,
    ),
    2,
  );

  // A run's marks: the run's own words for each phrase ("wait 1 second") find their phrase; a slow
  // one is warm with its time; an if that did not hold fades what it guards and says so.
  const marks = await page.evaluate(() => {
    const ws = (window as any).pbWorkspace;
    const look = (window as any).pbLook;
    const lineOf = (re: RegExp) =>
      ws.getAllBlocks(true).find((b: any) => b.type === 'pb_line' && re.test(b.sentence_()));
    const waits = lineOf(/^wait/);
    look.markRun(waits, {
      ms: 4100,
      phrases: [
        { phrase: 'wait 1 second', status: 'passed', ms: 1000, warn: [] },
        { phrase: 'wait 3 seconds', status: 'passed', ms: 3050, warn: ['slow'] },
      ],
    });
    const iff = lineOf(/^if/);
    look.markRun(iff, {
      ms: 20,
      phrases: [{ phrase: 'if the "Extra" Text is visible', branch: 'if', held: false, ms: 20 }],
    });
    const phrases = (l: any) => [0, 1].map((k) => l.getInputTargetBlock(`P${k}`).runMark_);
    return { waits: phrases(waits), iff: phrases(iff) };
  });
  assert.deepEqual(
    marks.waits.map((m: any) => [m.count, m.ms, m.warn.length]),
    [
      [1, 1000, 0],
      [1, 3050, 1],
    ],
  );
  assert.equal(marks.iff[0].held, 0);
  assert.equal(marks.iff[1].status, 'skipped');
  await page.waitForTimeout(300);
  const drawn = await page.evaluate(() => ({
    warm: document.querySelectorAll('.sb-mark .sb-warm-2').length,
    hatch: document.querySelectorAll('.sb-mark .sb-warn').length,
    badges: [...document.querySelectorAll('.sb-badge text')].map((x) => x.textContent),
    faded: document.querySelectorAll('g.sb-ph-skipped').length,
  }));
  assert.equal(drawn.warm, 1);
  assert.equal(drawn.hatch, 1);
  assert.ok(
    drawn.badges.includes('not held') && drawn.badges.includes('3.0 s'),
    JSON.stringify(drawn.badges),
  );
  assert.equal(drawn.faded, 1);

  // Save: only the edited line changes in the file.
  await page.click('#save');
  await page.waitForTimeout(600);
  const text = readFileSync(join(dir, 'tests/a.spec.ts'), 'utf8');
  assert.match(text, /await pb\('enter "Dear \{\{title\}\} \{\{user\.name\}\}" into the "Name" Textbox'\);/);
  assert.match(text, /await pb\('if the "Extra" Text is visible then save "b" as "picked":'/);
  assert.deepEqual(errors, []);
});
