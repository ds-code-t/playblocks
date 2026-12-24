// A definition that changes while the Workbench is open, whoever changes it: an agent's call, a file saved by
// hand, the panel itself. The lines of the canvas that say it, the panel's list and the menus' words follow
// without an edit or a reload, and what a person is in the middle of stays.
import assert from 'node:assert/strict';
import { after, before, type TestContext, test } from 'node:test';
import { type Browser, chromium, type Page } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import { codeText } from '../registry/index.ts';
import { openKind } from './e2ereveal.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

const ADA = 'ensure the "Ada" Row is archived';
const BO = 'ensure the "Bo" Row is archived';
const TIDY = `'(tidy (the "Ada" Row))'`;
const SPEC = `import { pb, profile, test } from 'playblocks';

test('one', async () => {
  await pb('${ADA}');
  await pb(\`${TIDY}\`);
  await pb('run "Pay"');
  await pb('click the "Save" Button');
});

test('two', async () => {
  await pb('${BO}');
  await pb('click the "Back" Button');
  await pb('click the "Next" Button');
  profile('Shop');
  await pb('${BO}, then log "in the shop"');
});
`;
const ARCHIVED = { about: 'Moved to the archive.', meaning: { shows: '.archived' } };

async function open(t: TestContext) {
  const dir = freshProject(t, {
    'package.json': '{ "type": "module" }\n',
    'a.spec.ts': SPEC,
    'flows/pay.ts': `import { flow } from 'playblocks';\nexport const pay = flow('Pay', async () => {});\n`,
  });
  const archived = (parts: object | 'off', profile?: string) =>
    defineIn(dir, 'state', 'archived', parts as never, profile);
  archived(ARCHIVED);
  defineIn(dir, 'state', 'dear', { about: 'It costs more.', meaning: { shows: '.dear' } }, 'Shop');
  defineIn(dir, 'custom step', 'tidy (order: Row)', { about: 'Tidies', run: codeText('async () => {}') });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry(), host: false });
  t.after(() => wb.stop());
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  t.after(() => page.close());
  page.on('pageerror', (e) => assert.fail(e.message));
  await page.goto(`${wb.url}&file=a.spec.ts`);
  await page.waitForSelector('body[data-opened="a.spec.ts"]');
  /** A change from outside the window, as an agent makes it. */
  const change = async (at: string, action: string) => {
    const r = await main(['defs.change', at, '--action', action], { out: () => {}, cwd: dir, env: {} });
    assert.ok(r.ok, JSON.stringify(r.err));
  };
  return { dir, page, archived, change };
}
/** Each line of the open test that says it does not read, and why; what warns on any other. */
const told = (page: Page) =>
  page.evaluate(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .filter((b: any) => b.type === 'pb_line' || b.type === 'pb_run')
      .map((b: any) => ({
        line: b.sentence_(),
        unread: b.getSvgRoot().classList.contains('sb-unread'),
        why: b.getIcon('warning')?.getText?.() ?? '',
      })),
  ) as Promise<{ line: string; unread: boolean; why: string }[]>;
/** Wait until those lines, and no others, say that they do not read, each with its reason. */
async function saysUnread(page: Page, lines: string[], why = /"archived" is not a known word/) {
  const end = Date.now() + 6000;
  const unread = async () => (await told(page)).filter((x) => x.unread).map((x) => x.line);
  while (JSON.stringify(await unread()) !== JSON.stringify(lines) && Date.now() < end)
    await page.waitForTimeout(50);
  assert.deepEqual(await unread(), lines);
  for (const x of await told(page))
    if (x.unread) assert.match(x.why, why, x.line);
    else assert.equal(x.why, '', x.line);
}
/** Until what follows an edit or a test shown has been asked and answered. */
const settled = (page: Page) => page.waitForTimeout(1000);
const entry = (page: Page, kind: string, key: string) =>
  page.locator(`.pf-entry[data-path='${JSON.stringify(['project', kind, key])}']`);
/** Wait until the panel lists the state as the project's own and the menus offer it, or neither does. */
const listed = (page: Page, there: boolean) =>
  page.waitForFunction(
    (want) =>
      want ===
        !!document.querySelector(`.pf-entry[data-path='["project","state","archived"]'][data-mark="own"]`) &&
      want === (window as any).pbSchema.grammar.state.includes('archived'),
    there,
  );

test('one an agent switches off is marked in the lines, the list and the menus, and comes back by hand', async (t) => {
  const { page, archived, change } = await open(t);
  await openKind(page, 'state');
  await listed(page, true);
  await saysUnread(page, []);
  await settled(page);

  await change('project/state/archived', 'off');
  await saysUnread(page, [ADA]);
  await listed(page, false);
  // Its hint is asked for too, though nobody touched the line.
  await page.waitForFunction(() =>
    (window as any).pbWorkspace
      .getAllBlocks(true)
      .some((b: any) => b.hints_?.some((h: any) => h.id === 'does-not-read')),
  );
  // Its text is the one the file has, which counts as read no longer: another word and back asks again.
  const say = (text: string) =>
    page.evaluate((x) => {
      const w = window as any;
      const line = w.pbWorkspace
        .getAllBlocks(true)
        .find((b: any) => /"(Ada|Eve)" Row is/.test(b.sentence_?.()));
      const name = line.getDescendants(false).find((b: any) => b.type === 'sb_query');
      name.setFieldValue(x, 'NAME');
    }, text);
  await say('"Eve"');
  await saysUnread(page, [ADA.replace('Ada', 'Eve')]);
  await say('"Ada"');
  await settled(page);
  await saysUnread(page, [ADA]);
  // The file's other test says it too, and the one gone back to still does.
  const at = (name: string) => page.evaluate((n) => (window as any).pbSwitchTest(n), name);
  let asked = 0;
  page.on('request', (r) => {
    if (r.postData()?.includes('"sentence.read"')) asked++;
  });
  await at('two');
  await saysUnread(page, [BO, `${BO}, then log "in the shop"`]);
  await settled(page);
  assert.equal(asked, 2, 'its lines are read in one call for each profile they are under');
  await at('one');
  await saysUnread(page, [ADA]);

  archived(ARCHIVED);
  await saysUnread(page, []);
  await listed(page, true);
  // Off in one profile, it goes from the lines under that profile alone.
  await at('two');
  await settled(page);
  archived('off', 'Shop');
  await saysUnread(page, [`${BO}, then log "in the shop"`]);
});

test('the panel does the same with what it takes back itself, and a step of code goes as a word does', async (t) => {
  const { dir, page } = await open(t);
  await openKind(page, 'state');
  await entry(page, 'state', 'archived').click({ button: 'right' });
  await page.locator('.pf-menu button', { hasText: 'Reset here' }).click();
  await saysUnread(page, [ADA]);
  assert.equal(await page.textContent('#status'), 'archived: Project takes it from above again');
  defineIn(dir, 'custom step', 'tidy (order: Row)', 'off');
  await saysUnread(page, [ADA, TIDY], /is not a known word|custom step/);
});

test('the entry shown, a question and a form half filled in stay as definitions change around them', async (t) => {
  const { dir, page } = await open(t);
  const shortcut = (key: string, about: string) =>
    defineIn(dir, 'shortcut', key, { otherwise: 'Control+Alt+S', about });
  shortcut('Save all', 'Saves every order.');
  await openKind(page, 'shortcut');
  const details = page.locator('#defs-inspector');
  await entry(page, 'shortcut', 'Save all').click();
  await details.getByText('Saves every order.').waitFor();
  shortcut('Save all', 'Saves the lot.');
  await details.getByText('Saves the lot.').waitFor();
  assert.equal(await details.locator('h3').textContent(), 'Save all');

  await entry(page, 'shortcut', 'Copy').click({ button: 'right' });
  await page.locator('.pf-menu button', { hasText: 'Switch off here' }).click();
  await details.getByText('Switch off "Copy" in Project?').waitFor();
  shortcut('Send all', 'Sends every order.');
  await entry(page, 'shortcut', 'Send all').waitFor();
  await details.getByRole('button', { name: 'Cancel' }).click({ timeout: 2000 });

  await entry(page, 'shortcut', 'Save all').click({ button: 'right' });
  await page.locator('.pf-menu button', { hasText: /^＋ New/ }).click();
  await details.locator('input[name="key"]').fill('half-typed');
  shortcut('Print all', 'Prints every order.');
  await entry(page, 'shortcut', 'Print all').waitFor();
  assert.equal(await details.locator('input[name="key"]').inputValue(), 'half-typed');
});

test('definitions that do not load are said on every line, until they do', async (t) => {
  const { dir, page } = await open(t);
  const all = [ADA, TIDY, 'run "Pay"', 'click the "Save" Button'];
  defineIn(dir, 'state', 'late', { meening: 'x' });
  await saysUnread(page, all, /late\.ts: not a state: "meening" is no part of a state/);
  defineIn(dir, 'state', 'late', { about: 'x', meaning: { shows: '.late' } });
  await saysUnread(page, []);
});
