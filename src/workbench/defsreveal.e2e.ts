// The Definitions explorer in the window: the first reveal waits for its rows, and a click on an
// entry opens it as everywhere else.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { type Browser, chromium } from '@playwright/test';
import { freshProject } from '../../scripts/testkit.ts';
import { loadRegistry, main } from '../cli/index.ts';
import { detectBrowsers } from '../config/index.ts';
import type { Envelope } from '../registry/index.ts';
import { startWorkbench } from './index.ts';

let browser: Browser;
before(async () => {
  const ch = detectBrowsers()[0];
  browser = await chromium.launch({ channel: ch && ch.channel !== 'chromium' ? ch.channel : undefined });
});
after(async () => {
  await browser?.close();
});

test('the first wb.explorer --reveal into Definitions finds its row', async (t) => {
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
  // The very first call into the mode: no earlier reveal or click has drawn it.
  const r = await agent('wb.explorer', '--reveal', 'defs:project/Pega/type');
  assert.equal(r.mode, 'definitions');
  await page.locator('#explorer-defs [role=treeitem][title^="defs:project/Pega/type"]').waitFor();
});

// The explorer: profile > kind > entry. A click opens a profile or a kind, and opens an entry in
// Blockly; the entry names its file, and the jump opens that file beside it; adding writes the file.
test('the Definitions explorer: profiles, kinds, entries with their files; a click opens an entry in Blockly; adding writes its file', async (t) => {
  const dir = freshProject(t, { 'package.json': '{ "type": "module" }\n' });
  const wb = await startWorkbench({ cwd: dir, registry: await loadRegistry() });
  t.after(() => wb.stop());
  const agent = async (...argv: string[]) => {
    const e: Envelope = await main(argv, { out: () => {}, cwd: dir, env: {} });
    assert.ok(e.ok, JSON.stringify(e.err));
    return e.items?.[0] as Record<string, unknown>;
  };
  await agent('categories.set', 'Picker', 'css=.pick');
  await agent('profile.new', 'Pega');
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(wb.url);
  await page.waitForSelector('body[data-ready]');
  await agent('wb.layout', '--tab', 'defs');
  const row = (pointer: string) =>
    page.locator(`#explorer-defs [role=treeitem][title^="defs:${pointer}"]`).first();
  // A click on the project opens it: its kinds, then its profiles.
  await row('project').click();
  await row('project/type').waitFor();
  await row('project/Pega').waitFor();
  assert.equal(await row('project').getAttribute('aria-expanded'), 'true', 'a click expands it');
  // A click on a kind lists the project's own entries, each with the file that defines it.
  await row('project/type').click();
  const picker = row('project/type/Picker');
  await picker.waitFor();
  assert.match(String(await picker.textContent()), /categories\.selectors\.yaml/);
  // A click on the entry opens it in Blockly (an element type in its editor) and names its file.
  await picker.click();
  await page.waitForSelector('#def-editor:not([hidden])');
  await page.locator('#defs-inspector', { hasText: 'Defined in categories.selectors.yaml' }).waitFor();
  // The jump shows the file in the Files tree and opens it in its own code tab.
  await page.locator('#defs-inspector button', { hasText: 'Open categories.selectors.yaml' }).click();
  await page.waitForSelector('.code-doc.on .cm-content');
  assert.match(await page.inputValue('.code-doc.on textarea'), /Picker/);
  // Any other entry opens as its definition block: a built-in verb, read only.
  await agent('wb.layout', '--tab', 'defs');
  await row('PlayBlocks').click();
  await row('PlayBlocks/verb').click();
  await row('PlayBlocks/verb/click').click();
  await page.waitForSelector('#def-editor:not([hidden])');
  assert.match(String(await page.textContent('#def-title')), /verb click/);
  assert.equal(((await agent('wb.state')).definition as { entry?: string })?.entry, 'click');
  // Adding a state to the profile writes it to the profile's grammar file, and it shows as its own.
  await row('project/Pega').click();
  await row('project/Pega/state').click();
  await page.locator('#defs-inspector button', { hasText: 'Add a state' }).click();
  await page.fill('#defs-inspector input[name=key]', 'archived');
  await page.fill(
    '#defs-inspector [name=value]',
    '{"about":"Moved to the archive.","example":"ensure the \\"Case\\" Row is archived"}',
  );
  await page.locator('#defs-inspector form button[type=submit]').click();
  await agent('wb.explorer', '--reveal', 'defs:project/Pega/state/archived');
  await row('project/Pega/state/archived').waitFor();
  assert.match(readFileSync(join(dir, 'profiles', 'Pega', 'grammar.json'), 'utf8'), /"archived"/);
  // wb.open on a pointer opens the entry as a click does.
  await agent('wb.open', 'defs:project/type/picker');
  await page.waitForSelector('#def-editor:not([hidden])');
  assert.equal(((await agent('wb.state')).definition as { type?: string })?.type?.toLowerCase(), 'picker');
});
