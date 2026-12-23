// The profile editor in the window (the Profile tab): a defs: pointer shows its profile, kind and
// entry; a double-click opens an entry as everywhere else; adding writes the file of its kind.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { defineIn, freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';
import { openChild, openKind } from './e2ereveal.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('the first wb.explorer --reveal of a defs: pointer shows that profile and kind', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  await agent('profile.new', 'Pega');
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  const r = await agent('wb.explorer', '--reveal', 'defs:project/Pega/type');
  assert.equal(r.mode, 'definitions');
  assert.equal(r.profile, 'project/Pega');
  await page.locator('.pf-crumb.on[data-profile="project/Pega"]').waitFor();
  await page.locator('[data-branch="kind:type"][aria-expanded="true"]').waitFor();
});

// The profile editor: a profile in the strip, a kind, its entries with where each is set; a
// double-click opens an entry in Blockly, the jump opens its file, ＋ adds one to its file.
test('the profile editor: entries with where they are set; a double-click opens one in Blockly; ＋ writes its file', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  defineIn(dir, 'element type', 'Picker', { css: '.pick' });
  await agent('profile.new', 'Pega');
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  const entry = (pointer: string) =>
    page.locator(`.pf-entry[data-path='${JSON.stringify(pointer.split('/'))}']`).first();
  // The project's element types: Picker is its own, bright with a dot, and names its file.
  await page.click('.pf-crumb[data-profile="project"]');
  await openKind(page, 'type');
  await entry('project/type/Picker').waitFor();
  assert.equal(await entry('project/type/Picker').getAttribute('data-mark'), 'own');
  assert.equal((await entry('project/type/Picker').locator('.pf-dot').textContent())?.trim(), '●');
  // A click selects it (a block of the Blocks tab: no details pane); a double-click opens it in its editor.
  await entry('project/type/Picker').click();
  assert.equal(await entry('project/type/Picker').getAttribute('aria-selected'), 'true');
  await entry('project/type/Picker').dblclick();
  await page.waitForSelector('#def-editor.on');
  // Its right-click menu names its file; the jump shows the file in the Files tree and opens it in
  // its own code tab.
  await entry('project/type/Picker').click({ button: 'right' });
  await page.locator('.pf-menu button', { hasText: 'Open profiles/default/element-types/picker.ts' }).click();
  await page.waitForSelector('.code-doc.on .cm-content');
  assert.match(await page.inputValue('.code-doc.on textarea'), /Picker/);
  // Any other entry opens as its definition block: a built-in verb, read only.
  await page.click('.pf-crumb[data-profile="PlayBlocks"]');
  await openKind(page, 'verb');
  await entry('PlayBlocks/verb/click').dblclick();
  await page.waitForSelector('#def-editor.on');
  assert.match(String(await page.textContent('#def-title')), /verb click/);
  assert.equal(((await agent('wb.state')).definition as { entry?: string })?.entry, 'click');
  // ＋ New state in Pega writes it a file in Pega's folder, and it shows as its own.
  // From PlayBlocks, the project is the profile inside it, and Pega the one inside the project.
  await openChild(page, 'project');
  await openChild(page, 'project/Pega');
  await openKind(page, 'state');
  await page.click('[data-branch="kind:state"] .pf-newrow button');
  // The form is the kind's own parts: the ones it asks first, then one field for the rest.
  await page.waitForSelector('#defs-inspector input[name=key]');
  assert.deepEqual(
    await page
      .locator('#defs-inspector form input')
      .evaluateAll((is) => is.map((i) => (i as HTMLInputElement).name)),
    ['key', 'about', 'example', 'otherParts'],
  );
  await page.fill('#defs-inspector input[name=key]', 'archived');
  await page.fill('#defs-inspector input[name=about]', 'Moved to the archive.');
  await page.fill('#defs-inspector input[name=example]', 'ensure the "Case" Row is archived');
  await page.locator('#defs-inspector form button[type=submit]').click();
  await entry('project/Pega/state/archived').waitFor();
  assert.equal(await entry('project/Pega/state/archived').getAttribute('data-mark'), 'own');
  assert.match(
    readFileSync(join(dir, 'profiles', 'Pega', 'states', 'archived.ts'), 'utf8'),
    /define\('state', 'archived', \{/,
  );
  // wb.open on a pointer opens the entry as a double-click does.
  await agent('wb.open', 'defs:project/type/picker');
  await page.waitForSelector('#def-editor.on');
  assert.equal(((await agent('wb.state')).definition as { type?: string })?.type?.toLowerCase(), 'picker');
});
